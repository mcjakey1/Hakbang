import { useEffect, useRef, useState } from 'react'
import type { ClipboardEvent, KeyboardEvent } from 'react'
import {
  ArrowRight,
  ChevronDown,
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
import { type LabGuide, detectLabManuals } from '../lib/labManual'
import { buildPlan } from '../lib/planner'
import {
  MAX_ATTACHMENTS,
  MAX_TOTAL_TEXT_CHARS,
  fetchAvailableModels,
  generatePlanWithLLM,
} from '../lib/llmPlanner'
import { recordImpactEvent } from '../lib/impact'
import { getSamples } from '../lib/samples'
import { uiCopy } from '../lib/uiCopy'

const MIN_BRIEF_CHARS = 24
const IMAGE_FALLBACK_NOTE =
  'Image reading needs a vision-capable model and API key. We made a draft plan from your text — paste the key details from the image or edit the steps below.'

interface InputScreenProps {
  language: Language
  onPlanReady: (
    plan: Plan,
    meta: { fallback: boolean; provider?: string; model?: string },
  ) => void
  onLabManualsReady?: (guides: LabGuide[]) => void
}

function withImageNote(plan: Plan): Plan {
  if (plan.notes.includes(IMAGE_FALLBACK_NOTE)) return plan
  return { ...plan, notes: [...plan.notes, IMAGE_FALLBACK_NOTE] }
}

function attachmentSize(attachment: PlanAttachment): string {
  if (attachment.kind === 'image') return `${Math.max(1, Math.round(estimateDataUrlBytes(attachment.content) / 1024))} KB`
  return `${attachment.content.length.toLocaleString()} chars`
}

const ALLOWED_MODEL_ID = 'deepseek-v4.1-flash'
const ALLOWED_MODEL_LABEL = 'Gemini 4 Neon'

export function InputScreen({ language, onPlanReady, onLabManualsReady }: InputScreenProps) {
  const copy = uiCopy(language)
  const [text, setText] = useState('')
  const [activeSample, setActiveSample] = useState<string | null>(null)
  const [attachments, setAttachments] = useState<PlanAttachment[]>([])
  const [warnings, setWarnings] = useState<string[]>([])
  const [models, setModels] = useState<Array<{ id: string; label: string }>>([
    { id: ALLOWED_MODEL_ID, label: ALLOWED_MODEL_LABEL },
  ])
  const [model, setModel] = useState(ALLOWED_MODEL_ID)
  const [modelProvider, setModelProvider] = useState('')
  const [modelConfigured, setModelConfigured] = useState(false)
  const [busy, setBusy] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const buildAbortRef = useRef<AbortController | null>(null)
  const samples = getSamples()
  const trimmedLen = text.trim().length
  const charsNeeded = attachments.length === 0 && trimmedLen > 0 && trimmedLen < MIN_BRIEF_CHARS
    ? MIN_BRIEF_CHARS - trimmedLen
    : 0
  const canBuild = (trimmedLen >= MIN_BRIEF_CHARS || attachments.length > 0) && !busy && !extracting

  useEffect(() => {
    let cancelled = false
    void fetchAvailableModels().then((result) => {
      if (cancelled) return
      setModels([{ id: ALLOWED_MODEL_ID, label: ALLOWED_MODEL_LABEL }])
      setModelProvider(result.provider)
      setModelConfigured(result.configured)
      setModel(ALLOWED_MODEL_ID)
      try {
        localStorage.setItem('hakbang.model', ALLOWED_MODEL_ID)
      } catch {
        // A model preference is a convenience.
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return () => buildAbortRef.current?.abort()
  }, [])

  function applyPastedText(value: string) {
    setText(value)
    setActiveSample(null)
    if (error) setError('')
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
    setError('')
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
      const existingTextChars = attachments.reduce(
        (sum, item) => sum + (item.kind === 'text' ? item.content.length : 0),
        0,
      )
      const result = await extractAttachments(list)
      const addedTextChars = result.attachments.reduce(
        (sum, item) => sum + (item.kind === 'text' ? item.content.length : 0),
        0,
      )
      if (text.length + existingTextChars + addedTextChars > MAX_TOTAL_TEXT_CHARS) {
        setError(`Combined text exceeds ${MAX_TOTAL_TEXT_CHARS.toLocaleString()} characters. Remove or shorten a file.`)
        return
      }
      setAttachments((current) => [...current, ...result.attachments])
      if (result.warnings.length > 0) {
        setWarnings((current) => [...new Set([...current, ...result.warnings])])
      }
    } catch (caught) {
      setError(caught instanceof AttachmentError ? caught.message : 'Those files could not be read. Try another format.')
    } finally {
      setExtracting(false)
    }
  }

  function removeAttachment(index: number) {
    setAttachments((current) => {
      const next = current.filter((_, itemIndex) => itemIndex !== index)
      if (next.length === 0) setWarnings([])
      return next
    })
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = event.clipboardData.files
    if (files.length === 0) return
    event.preventDefault()
    void handleFiles(files)
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && canBuild) {
      event.preventDefault()
      void handleBuild()
    }
  }

  function cancelBuild() {
    buildAbortRef.current?.abort()
    buildAbortRef.current = null
    setBusy(false)
  }

  async function handleBuild() {
    if (!canBuild) return
    buildAbortRef.current?.abort()
    const abortController = new AbortController()
    buildAbortRef.current = abortController
    setBusy(true)
    setError('')
    const hasImage = attachments.some((attachment) => attachment.kind === 'image')
    const textFiles = attachments.filter((attachment) => attachment.kind === 'text')
    const textAttachments = textFiles.map((attachment) => attachment.content)
    const composedText = [text.trim(), ...textAttachments].filter(Boolean).join('\n\n')

    if (onLabManualsReady) {
      const detectedFromFiles =
        textFiles.length > 1
          ? textFiles.flatMap(
              (f) => detectLabManuals(f.content, f.name.replace(/\.[^.]+$/, '') || 'Uploaded lab') ?? [],
            )
          : []
      const detectedLabs =
        detectedFromFiles.length > 0
          ? detectedFromFiles
          : detectLabManuals(composedText, textFiles[0]?.name.replace(/\.[^.]+$/, '') || 'Uploaded lab activity')
      if (detectedLabs && detectedLabs.length > 0) {
        setBusy(false)
        onLabManualsReady(detectedLabs)
        return
      }
    }

    try {
      const result = await generatePlanWithLLM(text, language, new Date(), {
        attachments,
        model: model || undefined,
        signal: abortController.signal,
      })
      if (abortController.signal.aborted) return
      let nextPlan =
        result.fallback && textAttachments.length > 0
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
      if (abortController.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) {
        return
      }
      if (caught instanceof RangeError) {
        setError(caught.message)
        return
      }
      const fallback = buildPlan(composedText, language)
      recordImpactEvent('plan_created', { language, fallback: true })
      onPlanReady(hasImage ? withImageNote(fallback) : fallback, { fallback: true })
    } finally {
      if (buildAbortRef.current === abortController) {
        buildAbortRef.current = null
        setBusy(false)
      }
    }
  }

  return (
    <main className="input-screen momentum-input">
      <section className="input-intro" aria-labelledby="input-title">
        <h1 id="input-title">
          {copy.heroLead} <em>{copy.heroAccent}</em>
        </h1>
        <p>{copy.heroSub}</p>
      </section>

      <section
        className={`prompt-card${dragging ? ' is-dragging' : ''}`}
        aria-labelledby="prompt-title"
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDragging(false)
          }
        }}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          void handleFiles(event.dataTransfer.files)
        }}
      >
        <div className="prompt-card__head">
          <h2 id="prompt-title">{copy.dropTitle}</h2>
        </div>

        <div className={`upload-zone${dragging ? ' is-dragging' : ''}`}>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
            accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.md,image/png,image/jpeg,image/webp,application/pdf,text/plain,text/markdown"
            onChange={(event) => {
              if (event.target.files) void handleFiles(event.target.files)
              event.target.value = ''
            }}
          />
          <button type="button" className="upload-trigger" onClick={() => fileInputRef.current?.click()}>
            {extracting ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <UploadCloud size={17} aria-hidden="true" />}
            {extracting ? copy.readingFiles : copy.uploadBtn}
          </button>
          <span>{copy.uploadHint}</span>
          <small>{copy.uploadLimit(MAX_ATTACHMENTS)}</small>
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
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {warnings.length > 0 ? (
          <ul className="attachment-warnings" role="status">
            {warnings.map((warning, index) => (
              <li key={`${warning}-${index}`}>{warning}</li>
            ))}
          </ul>
        ) : null}

        <label className="sr-only" htmlFor="brief">
          {copy.briefLabel}
        </label>
        <textarea
          id="brief"
          ref={textareaRef}
          value={text}
          onChange={(event) => applyPastedText(event.target.value)}
          onPaste={handlePaste}
          onKeyDown={handleTextareaKeyDown}
          placeholder={copy.briefPlaceholder}
          spellCheck
          aria-describedby="brief-hint brief-note"
        />

        <div className="sample-row">
          <span className="sample-row__label">
            <Sparkles size={14} aria-hidden="true" />
            {copy.trySample}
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

        <p className="brief-hint" id="brief-hint" role={charsNeeded > 0 ? 'status' : undefined}>
          {charsNeeded > 0 ? copy.minCharsHint(charsNeeded) : canBuild ? copy.shortcutHint : ''}
        </p>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="build-actions">
          <button type="button" className="build-button" disabled={!canBuild} onClick={() => void handleBuild()}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" />
                {copy.buildingBtn}
              </>
            ) : (
              <>
                {copy.buildBtn}
                <ArrowRight size={19} aria-hidden="true" />
              </>
            )}
          </button>
          {busy ? (
            <button type="button" className="button button--outline build-cancel" onClick={cancelBuild}>
              {copy.cancelBtn}
            </button>
          ) : null}
        </div>

        <div className="prompt-card__bottom">
          <p className="prompt-card__note" id="brief-note">
            <ShieldCheck size={14} aria-hidden="true" />
            {copy.privacyNote}
          </p>
          {modelConfigured && models.length > 0 ? (
            <details className="model-disclosure">
              <summary>
                {copy.advancedModel}
                <ChevronDown size={13} aria-hidden="true" />
              </summary>
              <label className="model-picker">
                <span>{copy.modelLabel}</span>
                <select aria-label={copy.advancedModel} value={model} onChange={(event) => selectModel(event.target.value)}>
                  {models.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <small>{copy.modelLive(modelProvider)}</small>
              </label>
            </details>
          ) : null}
        </div>
      </section>

      <footer className="input-footer">
        <p>Group 2 Neurobuild AI Hackathon</p>
      </footer>
    </main>
  )
}
