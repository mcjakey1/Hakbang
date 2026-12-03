import { useEffect, useRef, useState } from 'react'
import type { ClipboardEvent } from 'react'
import {
  ArrowRight,
  FileText,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react'
import type { Language, Plan, PlanAttachment } from '../types'
import { AttachmentError, estimateDataUrlBytes, extractAttachments } from '../lib/attachments'
import { buildPlan } from '../lib/planner'
import { MAX_ATTACHMENTS, fetchAvailableModels, generatePlanWithLLM } from '../lib/llmPlanner'
import { recordImpactEvent } from '../lib/impact'
import { getSamples } from '../lib/samples'
import { LanguageToggle } from './LanguageToggle'

const IMAGE_FALLBACK_NOTE =
  'Image reading needs a vision-capable model and API key. We made a draft plan from your text — paste the key details from the image or edit the steps below.'

interface InputScreenProps {
  language: Language
  onLanguageChange: (language: Language) => void
  onPlanReady: (
    plan: Plan,
    meta: { fallback: boolean; provider?: string; model?: string },
  ) => void
}

function withImageNote(plan: Plan): Plan {
  if (plan.notes.includes(IMAGE_FALLBACK_NOTE)) return plan
  return { ...plan, notes: [...plan.notes, IMAGE_FALLBACK_NOTE] }
}

function attachmentSize(attachment: PlanAttachment): string {
  if (attachment.kind === 'image') return `${Math.max(1, Math.round(estimateDataUrlBytes(attachment.content) / 1024))} KB`
  return `${attachment.content.length.toLocaleString()} chars`
}

export function InputScreen({ language, onLanguageChange, onPlanReady }: InputScreenProps) {
  const [text, setText] = useState('')
  const [activeSample, setActiveSample] = useState<string | null>(null)
  const [attachments, setAttachments] = useState<PlanAttachment[]>([])
  const [warnings, setWarnings] = useState<string[]>([])
  const [models, setModels] = useState<Array<{ id: string }>>([])
  const [model, setModel] = useState('')
  const [modelProvider, setModelProvider] = useState('')
  const [modelConfigured, setModelConfigured] = useState(false)
  const [busy, setBusy] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const samples = getSamples()
  const canBuild = (text.trim().length >= 24 || attachments.length > 0) && !busy && !extracting

  useEffect(() => {
    let cancelled = false
    void fetchAvailableModels().then((result) => {
      if (cancelled) return
      setModels(result.models)
      setModelProvider(result.provider)
      setModelConfigured(result.configured)
      let saved = ''
      try {
        saved = localStorage.getItem('hakbang.model') ?? ''
      } catch {
        saved = ''
      }
      const next = result.models.some((item) => item.id === saved)
        ? saved
        : result.defaultModel || result.models[0]?.id || ''
      setModel(next)
      if (next) {
        try {
          localStorage.setItem('hakbang.model', next)
        } catch {
          // A model preference is a convenience.
        }
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  function applyPastedText(value: string) {
    setText(value)
    setActiveSample(null)
  }

  function selectModel(next: string) {
    setModel(next)
    try {
      if (next) localStorage.setItem('hakbang.model', next)
      else localStorage.removeItem('hakbang.model')
    } catch {
      // Ignore storage errors in private windows.
    }
  }

  function applySample(id: string) {
    const sample = samples.find((item) => item.id === id)
    if (!sample) return
    setText(sample.text)
    setActiveSample(id)
    textareaRef.current?.focus()
  }

  async function handleFiles(files: FileList | File[]) {
    const list = Array.from(files)
    if (list.length === 0) return
    if (attachments.length + list.length > MAX_ATTACHMENTS) {
      setError(`Attach at most ${MAX_ATTACHMENTS} files.`)
      return
    }
    setExtracting(true)
    setError('')
    try {
      const result = await extractAttachments(list)
      setAttachments((current) => [...current, ...result.attachments])
      setWarnings(result.warnings)
    } catch (caught) {
      setError(caught instanceof AttachmentError ? caught.message : 'Those files could not be read. Try another format.')
    } finally {
      setExtracting(false)
    }
  }

  function removeAttachment(index: number) {
    setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index))
    setWarnings([])
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = event.clipboardData.files
    if (files.length === 0) return
    event.preventDefault()
    void handleFiles(files)
  }

  async function handleBuild() {
    if (!canBuild) return
    setBusy(true)
    setError('')
    const hasImage = attachments.some((attachment) => attachment.kind === 'image')
    const textAttachments = attachments.filter((attachment) => attachment.kind === 'text').map((attachment) => attachment.content)
    const composedText = [text.trim(), ...textAttachments].filter(Boolean).join('\n\n')

    try {
      const result = await generatePlanWithLLM(text, language, new Date(), {
        attachments,
        model: model || undefined,
      })
      let nextPlan =
        result.fallback && textAttachments.length > 0 && !text.trim()
          ? buildPlan(composedText, language)
          : result.plan
      if (result.fallback && hasImage) nextPlan = withImageNote(nextPlan)
      recordImpactEvent('plan_created', { language, fallback: result.fallback })
      onPlanReady(nextPlan, {
        fallback: result.fallback,
        provider: result.provider,
        model: result.model,
      })
    } catch (caught) {
      if (caught instanceof RangeError) {
        setError(caught.message)
        setBusy(false)
        return
      }
      const fallback = buildPlan(composedText, language)
      recordImpactEvent('plan_created', { language, fallback: true })
      onPlanReady(hasImage ? withImageNote(fallback) : fallback, { fallback: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="input-screen momentum-input">
      <section className="input-intro" aria-labelledby="input-title">
        <p className="eyebrow">
          <span className="eyebrow__dot" />
          Hakbang · clarity first
        </p>
        <h1 id="input-title">
          What are we <em>making sense of?</em>
        </h1>
        <p>
          Paste the messy brief, drop a screenshot, or upload the syllabus. Hakbang separates the confirmed
          requirements from the questions worth asking, then gives you one small place to start.
        </p>
      </section>

      <section
        className={`prompt-card${dragging ? ' is-dragging' : ''}`}
        aria-labelledby="prompt-title"
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          void handleFiles(event.dataTransfer.files)
        }}
      >
        <div className="prompt-card__head">
          <div>
            <p className="card-kicker">One instruction, one calm place</p>
            <h2 id="prompt-title">Drop the brief here</h2>
          </div>
          <span className="prompt-card__icon" aria-hidden="true">
            <FileText size={20} />
          </span>
        </div>

        <div className={`upload-zone${dragging ? ' is-dragging' : ''}`}>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="sr-only"
            accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.md,image/png,image/jpeg,image/webp,application/pdf,text/plain,text/markdown"
            onChange={(event) => {
              if (event.target.files) void handleFiles(event.target.files)
              event.target.value = ''
            }}
          />
          <button type="button" className="upload-trigger" onClick={() => fileInputRef.current?.click()}>
            {extracting ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <UploadCloud size={17} aria-hidden="true" />}
            {extracting ? 'Reading files…' : 'Add image, PDF, TXT, or MD'}
          </button>
          <span>Drag and drop here, or paste a screenshot into the box below.</span>
          <small>Up to {MAX_ATTACHMENTS} files · images are resized in this browser</small>
        </div>

        {attachments.length > 0 ? (
          <ul className="attachment-list" aria-label="Attached files">
            {attachments.map((attachment, index) => (
              <li className="attachment-chip" key={`${attachment.name}-${index}`}>
                {attachment.kind === 'image' ? (
                  <ImageIcon size={14} aria-hidden="true" />
                ) : (
                  <FileText size={14} aria-hidden="true" />
                )}
                <span className="attachment-chip__name">{attachment.name}</span>
                <small>{attachmentSize(attachment)}</small>
                <button
                  type="button"
                  className="attachment-chip__remove"
                  aria-label={`Remove ${attachment.name}`}
                  onClick={() => removeAttachment(index)}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {warnings.length > 0 ? (
          <ul className="attachment-warnings" role="status">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}

        <label className="sr-only" htmlFor="brief">
          Paste your assignment, syllabus, or group-chat instruction
        </label>
        <textarea
          id="brief"
          ref={textareaRef}
          value={text}
          onChange={(event) => applyPastedText(event.target.value)}
          onPaste={handlePaste}
          placeholder={`For example:\n\nResearch paper on commuting\nDue: December 17 at 11:59 PM\n1,500 words, 5 sources, APA 7…`}
          spellCheck
          aria-describedby="brief-note"
        />

        <div className="sample-row">
          <span className="sample-row__label">
            <Sparkles size={14} aria-hidden="true" />
            Try a sample
          </span>
          <div className="sample-chips">
            {samples.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="sample-chip"
                aria-pressed={activeSample === sample.id}
                onClick={() => applySample(sample.id)}
                title={sample.blurb}
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        <div className="prompt-options">
          <label className="model-picker">
            <span>AI model</span>
            <select aria-label="AI model" value={model} onChange={(event) => selectModel(event.target.value)}>
              {models.length === 0 ? <option value="">Server default</option> : null}
              {models.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id}
                </option>
              ))}
            </select>
            <small>
              {modelConfigured
                ? `Live list from ${modelProvider || 'the server'}`
                : 'Offline draft mode. Add a server key for live AI.'}
            </small>
          </label>

          <div className="prompt-language">
            <span id="plan-language-label">Plan language</span>
            <LanguageToggle value={language} onChange={onLanguageChange} compact />
          </div>
        </div>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <button type="button" className="build-button" disabled={!canBuild} onClick={() => void handleBuild()}>
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Reading the brief and files…
            </>
          ) : (
            <>
              Build my plan
              <ArrowRight size={19} aria-hidden="true" />
            </>
          )}
        </button>

        <p className="prompt-card__note" id="brief-note">
          <ShieldCheck size={13} aria-hidden="true" />
          No account, no diagnosis. Files are read in this tab; they are sent only when you build a plan.
        </p>
      </section>

      <div className="input-beliefs" aria-label="What Hakbang does">
        <p>
          <strong>Facts first.</strong> Confirmed requirements stay separate from guesses.
        </p>
        <p>
          <strong>One small step.</strong> The first task is under ten minutes.
        </p>
        <p>
          <strong>You stay the author.</strong> Edit every task, estimate, and message.
        </p>
      </div>

      <footer className="input-footer">
        <p>Estimates are guesses. The plan is yours. The deadline is still the teacher’s.</p>
        <p>Built for the NeuroBuild AI Challenge · Mapúa University</p>
      </footer>
    </main>
  )
}
