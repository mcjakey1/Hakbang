import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FlaskConical,
  Flag,
  Layers,
  LockKeyhole,
  Microscope,
  RotateCcw,
  Square,
  Target,
  UploadCloud,
  Volume2,
} from 'lucide-react'
import type { Language } from '../types'
import { extractAttachment } from '../lib/attachments'
import type { AssistPrefs } from '../lib/readingPrefs'
import {
  type LabGuide,
  type LabLanguage,
  SAMPLE_LAB_GUIDE,
  parseLabManuals,
  translateLabGuide,
} from '../lib/labManual'
import { BionicText } from './BionicText'
import styles from './LabBenchTab.module.css'

type LabPage = 'bench' | 'task' | 'deliverables' | 'finish' | 'upload' | 'library'

interface GuideProgress {
  checks: number[]
  done: number[]
  deliverableChecks: number[]
  index: number
}

const EMPTY_PROGRESS: GuideProgress = { checks: [], done: [], deliverableChecks: [], index: 0 }
const CONFETTI_COLORS = ['#4e94ba', '#165978', '#86b2c9', '#c7e5f5']

function guideKey(guide: LabGuide, idx: number): string {
  return guide.id ?? `${guide.title}::${idx}`
}

function isGuideComplete(guide: LabGuide, progress: GuideProgress): boolean {
  const allDeliverables =
    guide.deliverables.length === 0 || guide.deliverables.every((_, i) => progress.deliverableChecks.includes(i))
  return progress.done.length === guide.tasks.length && allDeliverables
}

function ConfettiBurst() {
  return (
    <div className={styles.confetti} aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => (
        <span
          key={i}
          className={styles.confettiPiece}
          style={{
            left: `${((i * 41) % 90) + 5}%`,
            background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            animationDelay: `${((i % 5) * 0.09).toFixed(2)}s`,
          }}
        />
      ))}
    </div>
  )
}

export interface LabBenchTabProps {
  language: Language
  assistPrefs: AssistPrefs
  guides: LabGuide[]
  initialPage?: 'bench' | 'library'
  onGuidesChange: (guides: LabGuide[]) => void
}

export function LabBenchTab({
  language,
  assistPrefs,
  guides,
  initialPage = 'bench',
  onGuidesChange,
}: LabBenchTabProps) {
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [progressByKey, setProgressByKey] = useState<Record<string, GuideProgress>>({})
  const [translated, setTranslated] = useState<{ key: string; guide: LabGuide } | null>(null)
  const labLang: LabLanguage = assistPrefs.labLanguage === 'auto' ? language : assistPrefs.labLanguage

  const [page, setPage] = useState<LabPage>(initialPage)
  const [history, setHistory] = useState<LabPage[]>([])
  const [taskRefTab, setTaskRefTab] = useState<'' | 'source' | 'outcomes'>('')

  const [uploadText, setUploadText] = useState('')
  const [uploadTitle, setUploadTitle] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [uploadedGuides, setUploadedGuides] = useState<LabGuide[]>([])

  const [ttsState, setTtsState] = useState<'idle' | 'loading' | 'speaking'>('idle')
  const [ttsTarget, setTtsTarget] = useState<string | null>(null)
  const [ttsStatus, setTtsStatus] = useState('')
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([])
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const speechTokenRef = useRef(0)

  const safeIdx = selectedIdx < guides.length ? selectedIdx : 0
  const guide = guides[safeIdx] ?? SAMPLE_LAB_GUIDE
  const activeKey = guideKey(guide, safeIdx)
  const progress = progressByKey[activeKey] ?? EMPTY_PROGRESS
  const { checks, done, deliverableChecks, index } = progress

  function updateProgress(updater: (prev: GuideProgress) => GuideProgress) {
    setProgressByKey((prev) => ({
      ...prev,
      [activeKey]: updater(prev[activeKey] ?? EMPTY_PROGRESS),
    }))
  }

  const translationKey = `${guide.title}:${labLang}`
  const needsTranslation = labLang !== 'en' && labLang !== 'tl'
  const translating = needsTranslation && translated?.key !== translationKey

  useEffect(() => {
    if (!needsTranslation) return
    let cancelled = false
    translateLabGuide(guide, labLang)
      .then((result) => {
        if (!cancelled) setTranslated({ key: translationKey, guide: result })
      })
      .catch(() => {
        if (!cancelled) setTranslated({ key: translationKey, guide })
      })
    return () => {
      cancelled = true
    }
  }, [guide, labLang, needsTranslation, translationKey])

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const load = () => setBrowserVoices(window.speechSynthesis.getVoices())
    load()
    window.speechSynthesis.addEventListener?.('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load)
  }, [])

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current)
        audioUrlRef.current = null
      }
    }
  }, [])

  function stopSpeech() {
    speechTokenRef.current += 1
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      audioRef.current = null
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
    setTtsState('idle')
    setTtsTarget(null)
    setTtsStatus('')
  }

  const allMaterials = guide.materials.length > 0 && guide.materials.every((_, i) => checks.includes(i))
  const allDeliverables =
    guide.deliverables.length === 0 || guide.deliverables.every((_, i) => deliverableChecks.includes(i))
  const complete = done.length === guide.tasks.length && allDeliverables

  async function speakText(text: string, target = 'task') {
    if (!text) return
    if (ttsState !== 'idle') {
      const sameTarget = ttsTarget === target
      stopSpeech()
      if (sameTarget) return
    }
    const token = ++speechTokenRef.current
    const speed = Number(assistPrefs.ttsSpeed) || 1
    setTtsTarget(target)

    if (assistPrefs.ttsEngine === 'fastapi') {
      try {
        const base = (assistPrefs.fastapiUrl || 'http://127.0.0.1:8000').replace(/\/$/, '')
        const apiLang = labLang === 'ceb' ? 'ceb' : labLang === 'fil' ? 'tl' : 'en'
        setTtsState('loading')
        setTtsStatus('Generating speech...')
        const res = await fetch(`${base}/api/tts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, language: apiLang, speed }),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const wav = await res.blob()
        if (speechTokenRef.current !== token) return
        const url = URL.createObjectURL(wav)
        audioUrlRef.current = url
        const audio = new Audio(url)
        audio.playbackRate = speed
        audioRef.current = audio
        audio.onended = () => {
          if (speechTokenRef.current === token) stopSpeech()
        }
        audio.onerror = () => {
          if (speechTokenRef.current === token) {
            stopSpeech()
            setTtsStatus('Audio playback failed.')
          }
        }
        setTtsState('speaking')
        setTtsStatus('')
        await audio.play()
      } catch {
        if (speechTokenRef.current !== token) return
        setTtsStatus('FastAPI offline — using browser voice.')
        // Fall through to built-in browser speech synthesis.
      }
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTtsStatus('Speech synthesis unavailable.')
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = speed
    utterance.lang = labLang === 'fil' ? 'fil-PH' : labLang === 'ceb' ? 'ceb-PH' : 'en-US'
    const chosen = assistPrefs.browserVoice
      ? browserVoices.find((v) => v.voiceURI === assistPrefs.browserVoice)
      : null
    if (chosen) {
      utterance.voice = chosen
    } else if (labLang === 'fil') {
      const filVoice =
        browserVoices.find((v) => /^(fil|tl)/i.test(v.lang) && /natural|online|google/i.test(v.name)) ??
        browserVoices.find((v) => /^(fil|tl)/i.test(v.lang))
      if (filVoice) utterance.voice = filVoice
    }
    utterance.onend = () => {
      if (speechTokenRef.current === token) {
        setTtsState('idle')
        setTtsTarget(null)
        setTtsStatus('')
      }
    }
    utterance.onerror = () => {
      if (speechTokenRef.current === token) {
        setTtsState('idle')
        setTtsTarget(null)
        setTtsStatus('Unable to play voice.')
      }
    }
    setTtsState('speaking')
    setTtsStatus('')
    window.speechSynthesis.speak(utterance)
  }

  function navigateTo(target: LabPage, push = true) {
    stopSpeech()
    const nextPage =
      (target === 'task' || target === 'deliverables') && !allMaterials
        ? 'bench'
        : target === 'finish' && !allDeliverables
          ? 'deliverables'
          : target
    if (push && nextPage !== page) {
      setHistory((prev) => [...prev.slice(-15), page])
    }
    setPage(nextPage)
  }

  function goBack() {
    if (!history.length) return
    const prev = history[history.length - 1]
    setHistory((h) => h.slice(0, -1))
    navigateTo(prev, false)
  }

  function resetCurrentProgress() {
    stopSpeech()
    updateProgress(() => EMPTY_PROGRESS)
    setHistory([])
    navigateTo('bench', false)
  }

  function selectExperiment(idx: number) {
    stopSpeech()
    setSelectedIdx(idx)
    setHistory([])
    setPage('bench')
  }

  function startProcedure() {
    if (!allMaterials) return
    const pending = guide.tasks.findIndex((_, i) => !done.includes(i))
    if (pending < 0 && guide.deliverables.length > 0 && !allDeliverables) {
      navigateTo('deliverables')
      return
    }
    updateProgress((p) => ({ ...p, index: pending < 0 ? 0 : pending }))
    navigateTo('task')
  }

  function nextStep() {
    if (!allMaterials) return navigateTo('bench', false)
    stopSpeech()
    updateProgress((p) => ({
      ...p,
      done: p.done.includes(index) ? p.done : [...p.done, index],
      index: index + 1 === guide.tasks.length ? index : index + 1,
    }))
    if (index + 1 === guide.tasks.length) {
      navigateTo(guide.deliverables.length > 0 && !allDeliverables ? 'deliverables' : 'finish')
    }
  }

  async function handleFilesUpload(fileList: FileList | null) {
    if (!fileList?.length) return
    const files = Array.from(fileList)
    setUploadError('')
    setExtracting(true)
    try {
      const parsedAll: LabGuide[] = []
      const rawTexts: string[] = []
      for (const file of files) {
        const extracted = await extractAttachment(file)
        if (extracted.kind !== 'text') continue
        rawTexts.push(extracted.content)
        const baseName = file.name.replace(/\.[^.]+$/, '')
        if (files.length === 1) {
          setUploadTitle(baseName)
          setUploadText(extracted.content)
        }
        try {
          parsedAll.push(...parseLabManuals(extracted.content, baseName))
        } catch {
          // Allow editing raw text if parsing needs adjustment.
        }
      }
      if (files.length > 1) {
        if (!parsedAll.length) {
          throw new Error('Could not find procedure steps in those files.')
        }
        setUploadedGuides(parsedAll)
        setUploadText(rawTexts.join('\n\n'))
      } else {
        setUploadedGuides([])
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to read files.')
    } finally {
      setExtracting(false)
    }
  }

  function handleLoadManual() {
    setUploadError('')
    try {
      const nextGuides =
        uploadedGuides.length > 0
          ? uploadedGuides
          : parseLabManuals(uploadText, uploadTitle.trim() || 'Uploaded lab')
      onGuidesChange(nextGuides)
      setSelectedIdx(0)
      setProgressByKey({})
      setHistory([])
      setPage(nextGuides.length > 1 ? 'library' : 'bench')
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not parse manual.')
    }
  }

  const activeGuide = needsTranslation && translated?.key === translationKey ? translated.guide : guide
  const task = activeGuide.tasks[index] ?? guide.tasks[index]
  const bionicProps = {
    enabled: assistPrefs.bionic,
    fixation: assistPrefs.bionicFixation,
    saccade: assistPrefs.bionicSaccade,
    tailOpacity: assistPrefs.bionicOpacity,
  }

  const pageLabels: Record<LabPage, string> = {
    bench: 'Lab bench',
    task: 'Procedure',
    deliverables: 'Deliverables',
    finish: 'Complete',
    upload: 'Upload manual',
    library: 'Experiments',
  }

  const outcomesView =
    activeGuide.objectives.length > 0 || activeGuide.deliverables.length > 0 ? (
      <div className={styles.outcomesGrid}>
        {activeGuide.objectives.length > 0 && (
          <div className={styles.outcomeCol}>
            <div className={styles.outcomeHead}>
              <Target size={16} aria-hidden="true" />
              <h3>Objectives</h3>
            </div>
            <ul className={styles.outcomeList}>
              {activeGuide.objectives.map((o, i) => (
                <li key={i}>
                  <BionicText text={o} {...bionicProps} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {activeGuide.deliverables.length > 0 && (
          <div className={styles.outcomeCol}>
            <div className={styles.outcomeHead}>
              <ClipboardCheck size={16} aria-hidden="true" />
              <h3>Deliverables</h3>
              <button
                type="button"
                className={styles.tabPill}
                style={{ marginLeft: 'auto' }}
                aria-pressed={ttsState !== 'idle' && ttsTarget === 'outcomes-deliverables'}
                onClick={() =>
                  void speakText(
                    `Deliverables. ${activeGuide.deliverables.join('. ')}`,
                    'outcomes-deliverables',
                  )
                }
              >
                {ttsState !== 'idle' && ttsTarget === 'outcomes-deliverables' ? (
                  <>
                    <Square size={13} aria-hidden="true" />
                    Stop
                  </>
                ) : (
                  <>
                    <Volume2 size={13} aria-hidden="true" />
                    Read aloud
                  </>
                )}
              </button>
            </div>
            <ul className={styles.outcomeList}>
              {activeGuide.deliverables.map((d, i) => (
                <li key={i}>
                  <BionicText text={d} {...bionicProps} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    ) : null

  return (
    <main className={styles.labScreen}>
      <div className={styles.topBar}>
        <div>
          {history.length > 0 && page !== 'bench' && page !== 'task' ? (
            <button type="button" className={styles.textBtn} onClick={goBack}>
              <ArrowLeft size={16} aria-hidden="true" />
              Back to {pageLabels[history[history.length - 1]]}
            </button>
          ) : (
            <span className={styles.kicker}>
              <FlaskConical size={14} aria-hidden="true" />
              {pageLabels[page]}
            </span>
          )}
        </div>

        <div className={styles.topActions}>
          {guides.length > 1 && (
            <button
              type="button"
              className={styles.btn}
              onClick={() => navigateTo(page === 'library' ? 'bench' : 'library')}
            >
              <Layers size={15} aria-hidden="true" />
              Experiments ({guides.length})
            </button>
          )}
          <button
            type="button"
            className={styles.btn}
            onClick={() => navigateTo(page === 'upload' ? 'bench' : 'upload')}
          >
            <UploadCloud size={15} aria-hidden="true" />
            {page === 'upload' ? 'Lab bench' : 'Upload manual'}
          </button>
        </div>
      </div>

      {page === 'library' && (
        <section className={styles.card}>
          <div className={styles.sectionTop}>
            <div>
              <h2>Lab experiments</h2>
              <p className={styles.muted}>Choose an experiment to open on your lab bench.</p>
            </div>
          </div>
          <div className={styles.expList}>
            {guides.map((item, idx) => {
              const key = guideKey(item, idx)
              const p = progressByKey[key] ?? EMPTY_PROGRESS
              const itemComplete = isGuideComplete(item, p)
              const started = p.done.length > 0 || p.checks.length > 0
              return (
                <button
                  key={key}
                  type="button"
                  className={styles.expCard}
                  onClick={() => selectExperiment(idx)}
                >
                  <div>
                    <strong>{item.title}</strong>
                    <div className={styles.expMeta}>
                      <span>{item.materials.length} materials</span>
                      <span>{item.tasks.length} steps</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <span className={`${styles.statusBadge}${itemComplete ? ` ${styles.statusDone}` : ''}`}>
                      {itemComplete ? (
                        <>
                          <Check size={13} aria-hidden="true" />
                          Completed
                        </>
                      ) : started ? (
                        `${p.done.length} / ${item.tasks.length} steps`
                      ) : (
                        'Not started'
                      )}
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {page === 'bench' && (
        <>
          <section className={styles.hero}>
            <div>
              <h1 className={styles.heroTitle}>{activeGuide.title}</h1>
              <div className={styles.counts}>
                <span>
                  <ClipboardList size={16} aria-hidden="true" />
                  {activeGuide.materials.length} materials
                </span>
                <span>
                  <Layers size={16} aria-hidden="true" />
                  {activeGuide.tasks.length} steps
                </span>
                {translating && <span>Translating...</span>}
              </div>
            </div>
          </section>

          {outcomesView && <section className={styles.card}>{outcomesView}</section>}

          <div className={styles.benchGrid}>
            {complete ? (
              <section className={styles.card}>
                <div className={styles.finishHead}>
                  <div className={styles.finishBadge}>
                    <Check size={20} aria-hidden="true" />
                  </div>
                  <h2>Experiment complete</h2>
                </div>
                <div className={styles.countLine}>
                  <span>Progress</span>
                  <b>
                    {done.length} / {guide.tasks.length}
                  </b>
                </div>
                <progress className={styles.progress} value={done.length} max={guide.tasks.length} />
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    onClick={resetCurrentProgress}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    Rerun
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => {
                      updateProgress((p) => ({ ...p, index: 0 }))
                      navigateTo('task')
                    }}
                  >
                    <BookOpen size={15} aria-hidden="true" />
                    Review
                  </button>
                  <button type="button" className={styles.btn} onClick={() => navigateTo('finish')}>
                    <Flag size={15} aria-hidden="true" />
                    Summary
                  </button>
                </div>
              </section>
            ) : (
              <section className={styles.card}>
                <div className={styles.sectionTop}>
                  <h2>Materials</h2>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={styles.btn}
                      aria-pressed={ttsState !== 'idle' && ttsTarget === 'materials'}
                      onClick={() =>
                        void speakText(`Materials. ${activeGuide.materials.join('. ')}`, 'materials')
                      }
                    >
                      {ttsState !== 'idle' && ttsTarget === 'materials' ? (
                        <>
                          <Square size={15} aria-hidden="true" />
                          {ttsState === 'loading' ? 'Cancel' : 'Stop'}
                        </>
                      ) : (
                        <>
                          <Volume2 size={15} aria-hidden="true" />
                          Read aloud
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className={styles.btn}
                      disabled={allMaterials}
                      onClick={() => updateProgress((p) => ({ ...p, checks: guide.materials.map((_, i) => i) }))}
                    >
                      Check all
                    </button>
                  </div>
                </div>
                <div className={styles.countLine}>
                  <span>Ready</span>
                  <b>
                    {checks.length} / {guide.materials.length}
                  </b>
                </div>
                <progress className={styles.progress} value={checks.length} max={guide.materials.length} />
                <div className={styles.items}>
                  {activeGuide.materials.map((m, i) => (
                    <label
                      key={i}
                      className={`${styles.item} ${styles.itemCheck}${checks.includes(i) ? ` ${styles.ticked}` : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checks.includes(i)}
                        onChange={() =>
                          updateProgress((p) => ({
                            ...p,
                            checks: p.checks.includes(i) ? p.checks.filter((x) => x !== i) : [...p.checks, i],
                          }))
                        }
                      />
                      <span>
                        <BionicText text={m} {...bionicProps} />
                      </span>
                    </label>
                  ))}
                </div>
              </section>
            )}

            <section className={styles.card}>
              <div className={styles.sectionTop}>
                <h2>Progress</h2>
              </div>
              <ol className={styles.path}>
                {[
                  {
                    title: 'Materials',
                    status: allMaterials ? 'Ready' : `${checks.length} / ${guide.materials.length}`,
                    done: allMaterials,
                    current: !allMaterials,
                    Icon: ClipboardList,
                  },
                  {
                    title: 'Procedure',
                    status: allMaterials
                      ? complete
                        ? 'Complete'
                        : done.length === guide.tasks.length && !allDeliverables
                          ? 'Deliverables pending'
                          : `${done.length} / ${guide.tasks.length}`
                      : 'Locked',
                    done: complete,
                    current: allMaterials && !complete,
                    Icon: Microscope,
                  },
                  {
                    title: 'Complete',
                    status: complete ? 'Done' : 'Pending',
                    done: complete,
                    current: complete,
                    Icon: Flag,
                  },
                ].map(({ title, status, done: stepDone, current, Icon }) => (
                  <li key={title}>
                    <span
                      className={`${styles.pin}${stepDone ? ` ${styles.pinDone}` : current ? ` ${styles.pinCurrent}` : ''}`}
                    >
                      {stepDone ? <Check size={15} /> : <Icon size={15} />}
                    </span>
                    <div className={styles.pathText}>
                      <strong>{title}</strong>
                      <small>{status}</small>
                    </div>
                  </li>
                ))}
              </ol>
              {!complete && (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnFull}`}
                  disabled={!allMaterials}
                  onClick={startProcedure}
                >
                  {allMaterials ? <BookOpen size={15} /> : <LockKeyhole size={15} />}
                  {done.length === guide.tasks.length && !allDeliverables
                    ? 'Check deliverables'
                    : done.length
                      ? 'Resume'
                      : 'Start'}
                </button>
              )}
            </section>
          </div>
        </>
      )}

      {page === 'task' && allMaterials && task && (
        <>
          <button type="button" className={styles.textBtn} onClick={() => navigateTo('bench')}>
            <ArrowLeft size={15} aria-hidden="true" />
            Lab bench
          </button>
          <section className={styles.card}>
            <div className={styles.kicker}>
              STEP {index + 1} OF {guide.tasks.length}
            </div>
            <h1 className={styles.heroTitle}>{activeGuide.title}</h1>
            <progress className={styles.progress} value={done.length} max={guide.tasks.length} />

            <h2 className={styles.taskText}>
              <BionicText text={task.text} {...bionicProps} />
            </h2>
            {task.context && (
              <p className={styles.muted}>
                <BionicText text={task.context} {...bionicProps} />
              </p>
            )}

            <div className={styles.taskTabs} role="tablist" aria-label="References">
              <button
                type="button"
                role="tab"
                aria-selected={taskRefTab === 'source'}
                className={`${styles.tabPill}${taskRefTab === 'source' ? ` ${styles.tabPillActive}` : ''}`}
                onClick={() => setTaskRefTab((t) => (t === 'source' ? '' : 'source'))}
              >
                <FileText size={14} aria-hidden="true" />
                Source
              </button>
              {outcomesView && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={taskRefTab === 'outcomes'}
                  className={`${styles.tabPill}${taskRefTab === 'outcomes' ? ` ${styles.tabPillActive}` : ''}`}
                  onClick={() => setTaskRefTab((t) => (t === 'outcomes' ? '' : 'outcomes'))}
                >
                  <Target size={14} aria-hidden="true" />
                  Objectives &amp; deliverables
                </button>
              )}
            </div>

            {taskRefTab === 'source' && (
              <div className={styles.refPane} role="tabpanel">
                <span className={styles.refLabel}>{task.ref}</span>
                <blockquote className={styles.refQuote}>
                  <BionicText text={task.source} {...bionicProps} />
                </blockquote>
              </div>
            )}
            {taskRefTab === 'outcomes' && outcomesView && (
              <div className={styles.refPane} role="tabpanel">
                {outcomesView}
              </div>
            )}

            <div className={styles.actions}>
              <button
                type="button"
                className={styles.btn}
                disabled={!index}
                onClick={() => {
                  stopSpeech()
                  updateProgress((p) => ({ ...p, index: Math.max(0, p.index - 1) }))
                }}
              >
                Previous
              </button>
              <button
                type="button"
                className={styles.btn}
                aria-pressed={ttsState !== 'idle' && ttsTarget === 'task'}
                onClick={() => void speakText([task.text, task.context].filter(Boolean).join('. '), 'task')}
              >
                {ttsState !== 'idle' && ttsTarget === 'task' ? (
                  <>
                    <Square size={15} aria-hidden="true" />
                    {ttsState === 'loading' ? 'Cancel' : 'Stop'}
                  </>
                ) : (
                  <>
                    <Volume2 size={15} aria-hidden="true" />
                    Read aloud
                  </>
                )}
              </button>
              <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={nextStep}>
                {index === guide.tasks.length - 1
                  ? guide.deliverables.length > 0 && !allDeliverables
                    ? 'Deliverables'
                    : 'Finish'
                  : 'Next'}
              </button>
            </div>
            {ttsStatus && <p className={styles.statusMsg}>{ttsStatus}</p>}
          </section>
        </>
      )}

      {page === 'deliverables' && allMaterials && (
        <section className={styles.card}>
          <div className={styles.sectionTop}>
            <h2>Deliverables</h2>
            <button
              type="button"
              className={styles.btn}
              disabled={allDeliverables}
              onClick={() =>
                updateProgress((p) => ({ ...p, deliverableChecks: guide.deliverables.map((_, i) => i) }))
              }
            >
              Check all
            </button>
          </div>
          <div className={styles.countLine}>
            <span>Ready</span>
            <b>
              {deliverableChecks.length} / {guide.deliverables.length}
            </b>
          </div>
          <progress className={styles.progress} value={deliverableChecks.length} max={guide.deliverables.length} />
          <div className={styles.items}>
            {activeGuide.deliverables.map((d, i) => (
              <label
                key={i}
                className={`${styles.item} ${styles.itemCheck}${deliverableChecks.includes(i) ? ` ${styles.ticked}` : ''}`}
              >
                <input
                  type="checkbox"
                  checked={deliverableChecks.includes(i)}
                  onChange={() =>
                    updateProgress((p) => ({
                      ...p,
                      deliverableChecks: p.deliverableChecks.includes(i)
                        ? p.deliverableChecks.filter((x) => x !== i)
                        : [...p.deliverableChecks, i],
                    }))
                  }
                />
                <span>
                  <BionicText text={d} {...bionicProps} />
                </span>
              </label>
            ))}
          </div>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                updateProgress((p) => ({ ...p, index: guide.tasks.length - 1 }))
                navigateTo('task')
              }}
            >
              Previous
            </button>
            <button
              type="button"
              className={styles.btn}
              aria-pressed={ttsState !== 'idle' && ttsTarget === 'deliverables'}
              onClick={() =>
                void speakText(`Deliverables. ${activeGuide.deliverables.join('. ')}`, 'deliverables')
              }
            >
              {ttsState !== 'idle' && ttsTarget === 'deliverables' ? (
                <>
                  <Square size={15} aria-hidden="true" />
                  {ttsState === 'loading' ? 'Cancel' : 'Stop'}
                </>
              ) : (
                <>
                  <Volume2 size={15} aria-hidden="true" />
                  Read aloud
                </>
              )}
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={!allDeliverables}
              onClick={() => navigateTo('finish')}
            >
              {allDeliverables ? <Check size={15} /> : <LockKeyhole size={15} />}
              Finish experiment
            </button>
          </div>
          {ttsStatus && <p className={styles.statusMsg}>{ttsStatus}</p>}
        </section>
      )}

      {page === 'finish' && (
        <>
          <ConfettiBurst />
          <section className={styles.card}>
            <div className={styles.finishHead}>
              <div className={styles.finishBadge}>
                <Check size={20} aria-hidden="true" />
              </div>
              <h1 className={styles.heroTitle} style={{ margin: 0 }}>
                Experiment complete
              </h1>
            </div>
            <div className={styles.summaryStats}>
              <div>
                <small>STEPS</small>
                <b>
                  {done.length} / {guide.tasks.length}
                </b>
              </div>
              <div>
                <small>DELIVERABLES</small>
                <b>
                  {deliverableChecks.length} / {guide.deliverables.length}
                </b>
              </div>
            </div>
            <ol className={styles.summaryList}>
              {activeGuide.tasks.map((t, i) => (
                <li key={i}>
                  <span className={styles.summaryPin}>
                    <Check size={13} aria-hidden="true" />
                  </span>
                  <span>
                    <BionicText text={t.text} {...bionicProps} />
                  </span>
                </li>
              ))}
            </ol>
            <div className={styles.actions}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={() => navigateTo('bench', false)}
              >
                Return to lab bench
              </button>
              <button
                type="button"
                className={styles.btn}
                onClick={() => {
                  updateProgress((p) => ({ ...p, index: 0 }))
                  navigateTo('task')
                }}
              >
                <BookOpen size={15} aria-hidden="true" />
                Review
              </button>
              <button type="button" className={styles.btn} onClick={resetCurrentProgress}>
                <RotateCcw size={15} aria-hidden="true" />
                Rerun
              </button>
            </div>
          </section>
        </>
      )}

      {page === 'upload' && (
        <section className={styles.card}>
          <h2>Upload lab manuals</h2>
          <p className={styles.muted}>Drop one or more PDF, TXT, or Markdown files, or paste lab text.</p>
          <div className={styles.subControls}>
            <label className={styles.field}>
              Files (PDF, TXT, MD)
              <input
                type="file"
                accept=".pdf,.txt,.md,.markdown"
                multiple
                disabled={extracting}
                onChange={(e) => void handleFilesUpload(e.target.files)}
              />
            </label>
            <label className={styles.field}>
              Title (optional)
              <input
                type="text"
                value={uploadTitle}
                placeholder="Experiment title"
                onChange={(e) => setUploadTitle(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              Manual text
              <textarea
                rows={7}
                value={uploadText}
                placeholder={'Objectives:\n- ...\n\nMaterials:\n- ...\n\nProcedure:\n1. ...'}
                onChange={(e) => {
                  setUploadedGuides([])
                  setUploadText(e.target.value)
                }}
              />
            </label>
          </div>
          {uploadError && <p className={styles.errorMsg}>{uploadError}</p>}
          <div className={styles.actions}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={(!uploadText.trim() && uploadedGuides.length === 0) || extracting}
              onClick={handleLoadManual}
            >
              {extracting
                ? 'Reading...'
                : uploadedGuides.length > 1
                  ? `Open ${uploadedGuides.length} experiments`
                  : 'Open in Lab'}
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                onGuidesChange([SAMPLE_LAB_GUIDE])
                setSelectedIdx(0)
                setProgressByKey({})
                setHistory([])
                setPage('bench')
              }}
            >
              Load sample lab
            </button>
          </div>
        </section>
      )}
    </main>
  )
}
