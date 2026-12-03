import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  Clipboard,
  Clock3,
  CloudOff,
  Download,
  FileJson,
  FileText,
  Info,
  ListChecks,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import type { Plan, PlanStep } from '../types'
import {
  countdownLabel,
  formatDuration,
  formatFullDate,
  todayISO,
} from '../lib/date'
import {
  buildGoogleCalendarUrl,
  isGoogleCalendarSyncConfigured,
  preloadGoogleCalendarAuth,
  syncPlanToGoogleCalendar,
} from '../lib/calendar'
import { downloadPlan as downloadIcs } from '../lib/ics'
import { downloadPlan as downloadPlanFile } from '../lib/planExport'
import { recordImpactEvent } from '../lib/impact'
import { uiCopy } from '../lib/uiCopy'
import type { AssistPrefs } from '../lib/readingPrefs'
import { FirstStep } from './FirstStep'
import { StepCard } from './StepCard'
import { AddStep } from './AddStep'

interface PlanScreenProps {
  plan: Plan
  fallback: boolean
  provider?: string
  model?: string
  assistPrefs?: AssistPrefs
  onPlanChange: (plan: Plan) => void
  onNewPlan: () => void
  onFocusMinute: () => void
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `step-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function groupOf(step: PlanStep): string {
  return step.group?.trim() || 'Steps'
}

export function PlanScreen({
  plan,
  fallback,
  provider,
  model,
  assistPrefs,
  onPlanChange,
  onNewPlan,
  onFocusMinute,
}: PlanScreenProps) {
  const language = plan.language
  const copy = uiCopy(language)
  const gcalConfigured = isGoogleCalendarSyncConfigured()
  const [adding, setAdding] = useState(false)
  const [confirmingNew, setConfirmingNew] = useState(false)
  const [inboxOpen, setInboxOpen] = useState(true)
  const [activeStepId, setActiveStepId] = useState<string | null>(
    () => plan.steps.find((step) => step.first)?.id ?? plan.steps[0]?.id ?? null,
  )
  const [deletedStep, setDeletedStep] = useState<{ step: PlanStep; title: string } | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState('')
  const [syncLink, setSyncLink] = useState('')
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null)
  const [copyStatus, setCopyStatus] = useState('')
  const [exportStatus, setExportStatus] = useState('')

  const exportMenuRef = useRef<HTMLDetailsElement>(null)
  const addStepWrapRef = useRef<HTMLDivElement>(null)
  const undoButtonRef = useRef<HTMLButtonElement>(null)
  const undoTimerRef = useRef<number | null>(null)

  const orderedSteps = [...plan.steps].sort(
    (a, b) => (a.priority ?? 999) - (b.priority ?? 999),
  )
  const firstStep = plan.steps.find((step) => step.first) ?? orderedSteps[0]
  const activeStep = plan.steps.find((step) => step.id === activeStepId) ?? firstStep
  const nextUnfinishedStep =
    orderedSteps.find((step) => !step.done && step.id !== activeStep?.id) ?? null
  const totalMinutes = plan.steps.reduce((sum, step) => sum + step.minutes, 0)
  const doneCount = plan.steps.filter((step) => step.done).length
  const percent = plan.steps.length ? Math.round((doneCount / plan.steps.length) * 100) : 0

  const groupMap = new Map<string, PlanStep[]>()
  for (const step of orderedSteps) {
    const group = groupOf(step)
    const list = groupMap.get(group) ?? []
    list.push(step)
    groupMap.set(group, list)
  }
  const groups = [...groupMap.entries()].sort(
    ([, a], [, b]) =>
      Math.min(...a.map((step) => step.priority ?? 999)) -
      Math.min(...b.map((step) => step.priority ?? 999)),
  )
  const displayModel = model === 'deepseek-v4.1-flash' ? 'Gemini 4 Neon' : model
  const sourceLabel = fallback
    ? copy.draftOffline
    : `${copy.aiPlan}${displayModel ? ` · ${displayModel}` : provider ? ` · ${provider}` : ''}`
  const clarification = plan.clarificationMessage[language] || plan.clarificationMessage.en

  useEffect(() => {
    if (gcalConfigured) void preloadGoogleCalendarAuth()
  }, [gcalConfigured])

  // Close Export menu on Escape or click outside.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && exportMenuRef.current?.open) {
        exportMenuRef.current.open = false
      }
    }
    function onMouseDown(event: MouseEvent) {
      const target = event.target as Node | null
      if (exportMenuRef.current?.open && target && !exportMenuRef.current.contains(target)) {
        exportMenuRef.current.open = false
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onMouseDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onMouseDown)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current)
    }
  }, [])

  function updateStep(id: string, patch: Partial<PlanStep>) {
    onPlanChange({
      ...plan,
      steps: plan.steps.map((step) => (step.id === id ? { ...step, ...patch } : step)),
    })
  }

  function startStep(step: PlanStep) {
    if (step.first && !step.started) {
      recordImpactEvent('first_step_started', { language, fallback })
    }
    updateStep(step.id, { started: true })
  }

  function toggleDone(step: PlanStep) {
    if (step.first) {
      if (!step.started) recordImpactEvent('first_step_started', { language, fallback })
      if (!step.done) recordImpactEvent('first_step_done', { language, fallback })
    }
    updateStep(step.id, { done: !step.done, started: step.started || !step.done })
  }

  function deleteStep(id: string) {
    const step = plan.steps.find((item) => item.id === id)
    if (!step || step.first) return
    const stepTitle =
      language === 'en' ? step.titleEn : language === 'fil' ? step.titleFil ?? step.titleTl : step.titleTl
    const remaining = plan.steps.filter((item) => item.id !== id)
    onPlanChange({ ...plan, steps: remaining })
    if (activeStepId === id) {
      const nextFallback = remaining.find((item) => !item.done) ?? remaining[0]
      setActiveStepId(nextFallback?.id ?? null)
    }
    setDeletedStep({ step, title: stepTitle })
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current)
    undoTimerRef.current = window.setTimeout(() => setDeletedStep(null), 8000)
    window.requestAnimationFrame(() => undoButtonRef.current?.focus())
  }

  function undoDelete() {
    if (!deletedStep) return
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current)
    onPlanChange({
      ...plan,
      steps: [...plan.steps, deletedStep.step],
    })
    setDeletedStep(null)
  }

  function openAddStep() {
    setAdding(true)
    window.requestAnimationFrame(() => {
      addStepWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  function addStep(input: { title: string; detail: string; minutes: number; date: string }) {
    const highest = plan.steps.reduce((max, step) => Math.max(max, step.priority ?? 0), 0)
    const step: PlanStep = {
      id: makeId(),
      titleEn: input.title,
      titleFil: input.title,
      titleTl: input.title,
      detailEn: input.detail,
      detailFil: input.detail,
      detailTl: input.detail,
      minutes: input.minutes,
      date: input.date,
      time: '18:00',
      phase: 'make',
      done: false,
      started: false,
      generated: false,
      group: 'My steps',
      priority: highest + 1,
    }
    onPlanChange({
      ...plan,
      steps: [...plan.steps, step],
      taskGroups: [...new Set([...(plan.taskGroups ?? []), 'My steps'])],
    })
    setActiveStepId(step.id)
    setAdding(false)
  }

  function moveStep(stepId: string, direction: 'up' | 'down') {
    const normalizedPriorities = new Map(orderedSteps.map((step, index) => [step.id, index + 1]))
    const current = orderedSteps.find((step) => step.id === stepId)
    if (!current) return
    const group = groupOf(current)
    const siblings = orderedSteps.filter((step) => groupOf(step) === group)
    const groupIndex = siblings.findIndex((step) => step.id === stepId)
    const target = direction === 'up' ? groupIndex - 1 : groupIndex + 1
    const neighbor = siblings[target]
    if (!neighbor) return
    const currentPriority = normalizedPriorities.get(current.id) ?? 1
    const neighborPriority = normalizedPriorities.get(neighbor.id) ?? 2
    onPlanChange({
      ...plan,
      steps: plan.steps.map((step) => {
        if (step.id === current.id) return { ...step, priority: neighborPriority }
        if (step.id === neighbor.id) return { ...step, priority: currentPriority }
        return { ...step, priority: normalizedPriorities.get(step.id) ?? step.priority }
      }),
    })
  }

  function activateStep(id: string) {
    setActiveStepId(id)
    window.requestAnimationFrame(() => {
      document.querySelector('.focus-stage')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  function updateClarification(value: string) {
    onPlanChange({
      ...plan,
      clarificationMessage: { ...plan.clarificationMessage, [language]: value },
    })
  }

  async function copyClarification() {
    try {
      await navigator.clipboard.writeText(clarification)
      setCopyStatus(copy.copied)
    } catch {
      setCopyStatus(copy.copyFallback)
    }
    window.setTimeout(() => setCopyStatus(''), 2500)
  }

  async function syncCalendar() {
    setSyncing(true)
    setSyncMessage('')
    setSyncLink('')
    setSyncProgress(null)
    try {
      const result = await syncPlanToGoogleCalendar(plan, language, {
        onProgress: (done, total) => setSyncProgress({ done, total }),
      })
      setSyncMessage(result.message)
      if (result.syncedCount > 0) setSyncLink(result.calendarUrl)
    } catch {
      setSyncMessage('Google Calendar sync did not finish. The .ics export still works.')
    } finally {
      setSyncing(false)
      setSyncProgress(null)
    }
  }

  function exportPlan(format: 'ics' | 'json' | 'markdown') {
    if (exportMenuRef.current) exportMenuRef.current.open = false
    try {
      if (format === 'ics') {
        const ok = downloadIcs(plan)
        setExportStatus(ok ? copy.exportDone : copy.exportAllDone)
      } else {
        downloadPlanFile(plan, format, { language })
        setExportStatus(copy.exportDone)
      }
    } catch {
      setExportStatus('Export needs a browser.')
    }
    window.setTimeout(() => setExportStatus(''), 3000)
  }

  return (
    <main className="plan-screen">
      <div className="plan-topbar">
        {confirmingNew ? (
          <div className="inline-confirm" role="alertdialog" aria-label={copy.confirmNewPlan}>
            <span>{copy.confirmNewPlan}</span>
            <button type="button" className="button button--small button--forest" onClick={onNewPlan}>
              {copy.confirmClearAction}
            </button>
            <button type="button" className="button button--small button--ghost" onClick={() => setConfirmingNew(false)}>
              {copy.cancelBtn}
            </button>
          </div>
        ) : (
          <button type="button" className="text-button" onClick={() => setConfirmingNew(true)}>
            <ArrowLeft size={16} aria-hidden="true" />
            {copy.newPlan}
          </button>
        )}

        <div className="plan-topbar__actions">
          {gcalConfigured ? (
            <button
              type="button"
              className="button button--small button--outline"
              onClick={() => void syncCalendar()}
              disabled={syncing}
              title="Create Google Calendar events for unfinished tasks"
            >
              {syncing ? <Loader2 className="spin" size={15} aria-hidden="true" /> : <CalendarPlus size={15} aria-hidden="true" />}
              {syncing
                ? `${copy.syncingGcal}${syncProgress ? ` ${syncProgress.done}/${syncProgress.total}` : ''}`
                : copy.syncGcal}
            </button>
          ) : null}

          <details className="export-menu" ref={exportMenuRef}>
            <summary className="button button--small button--outline">
              <Download size={15} aria-hidden="true" />
              {copy.exportLabel}
              <ChevronDown size={13} aria-hidden="true" />
            </summary>
            <div className="export-menu__panel">
              <button type="button" onClick={() => exportPlan('ics')}>
                <CalendarDays size={15} aria-hidden="true" />
                {copy.exportIcs}
              </button>
              <button type="button" onClick={() => exportPlan('json')}>
                <FileJson size={15} aria-hidden="true" />
                {copy.exportJson}
              </button>
              <button type="button" onClick={() => exportPlan('markdown')}>
                <FileText size={15} aria-hidden="true" />
                {copy.exportMd}
              </button>
            </div>
          </details>
        </div>
      </div>

      {syncMessage ? (
        <p className="plan-action-status" role="status">
          <RefreshCw size={14} aria-hidden="true" />
          {syncMessage}
          {syncLink ? (
            <a href={syncLink} target="_blank" rel="noreferrer">
              {copy.openGcal}
            </a>
          ) : null}
        </p>
      ) : null}
      {exportStatus ? (
        <p className="plan-action-status" role="status">
          {exportStatus}
        </p>
      ) : null}

      <section className="plan-hero" aria-labelledby="plan-title">
        <div className="plan-hero__copy">
          <h1 id="plan-title">{plan.title}</h1>
          <div className="plan-meta">
            <span>
              <CalendarDays size={15} aria-hidden="true" />
              {copy.duePrefix} {formatFullDate(plan.dueDate, language)}
            </span>
            <span>
              <Clock3 size={15} aria-hidden="true" />
              {copy.totalAbout(formatDuration(totalMinutes))}
            </span>
            <span>
              <ListChecks size={15} aria-hidden="true" />
              {copy.tasksDone(doneCount, plan.steps.length)}
            </span>
          </div>
          <div className={`plan-source ${fallback ? 'is-draft' : 'is-ai'}`} title={provider ? `Provider: ${provider}` : undefined}>
            {fallback ? <CloudOff size={13} aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />}
            {sourceLabel}
            <span>{copy.estimatesNote}</span>
          </div>
          <p className="countdown-line">
            <strong>{countdownLabel(plan.dueDate, language)}</strong>
          </p>
        </div>

        <div className="progress-card">
          <div className="progress-card__top">
            <span>{copy.progress}</span>
            <strong>{percent}%</strong>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-label={copy.progress}
            aria-valuemin={0}
            aria-valuemax={plan.steps.length}
            aria-valuenow={doneCount}
          >
            <div className="progress-fill" style={{ width: `${percent}%` }} />
          </div>
          <p>
            {doneCount === 0
              ? copy.progressZero
              : doneCount === plan.steps.length
                ? copy.progressDone
                : copy.progressMid}
          </p>
        </div>
      </section>

      {activeStep ? (
        <section className="focus-stage" aria-label="Active focus task">
          <FirstStep
            key={activeStep.id}
            step={activeStep}
            language={language}
            totalSteps={plan.steps.length}
            isFirst={Boolean(activeStep.first)}
            hasNextStep={Boolean(nextUnfinishedStep)}
            assistPrefs={assistPrefs}
            onStart={() => startStep(activeStep)}
            onToggleDone={() => toggleDone(activeStep)}
            onNextStep={nextUnfinishedStep ? () => setActiveStepId(nextUnfinishedStep.id) : undefined}
            onFocusMinute={onFocusMinute}
          />
        </section>
      ) : null}

      <section className={`task-inbox${inboxOpen ? ' is-open' : ' is-collapsed'}`} aria-label={copy.taskListTitle}>
        <button
          type="button"
          className="task-inbox__toggle"
          aria-expanded={inboxOpen}
          onClick={() => setInboxOpen((open) => !open)}
        >
          <ListChecks size={16} aria-hidden="true" />
          {copy.taskListTitle}
          <span>
            {doneCount}/{plan.steps.length}
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>

        {inboxOpen ? (
          <div className="task-inbox__body">
            <div className="task-inbox__head">
              <div>
                <h2>{copy.taskListHeading}</h2>
              </div>
              <button type="button" className="button button--small button--outline" onClick={openAddStep}>
                <Plus size={15} aria-hidden="true" />
                {copy.addTask}
              </button>
            </div>

            {deletedStep ? (
              <div className="undo-banner" role="status">
                <span>{copy.undoRemoved(deletedStep.title)}</span>
                <button ref={undoButtonRef} type="button" className="button button--small button--outline" onClick={undoDelete}>
                  <RotateCcw size={14} aria-hidden="true" />
                  {copy.undo}
                </button>
              </div>
            ) : null}

            {groups.map(([group, steps]) => (
              <section className="task-group" key={group}>
                <h3>{group}</h3>
                <ol className="day__steps task-group__steps">
                  {steps.map((step, index) => (
                    <StepCard
                      key={step.id}
                      step={step}
                      language={language}
                      onToggleDone={() => toggleDone(step)}
                      onUpdate={(patch) => updateStep(step.id, patch)}
                      onDelete={() => deleteStep(step.id)}
                      canDelete={!step.first}
                      onActivate={() => activateStep(step.id)}
                      isActive={step.id === activeStep?.id}
                      onMoveUp={() => moveStep(step.id, 'up')}
                      onMoveDown={() => moveStep(step.id, 'down')}
                      canMoveUp={index > 0}
                      canMoveDown={index < steps.length - 1}
                      googleCalendarUrl={buildGoogleCalendarUrl(step, plan, language)}
                    />
                  ))}
                </ol>
              </section>
            ))}

            {adding ? (
              <div ref={addStepWrapRef}>
                <AddStep
                  defaultDate={todayISO()}
                  language={language}
                  onAdd={addStep}
                  onCancel={() => setAdding(false)}
                />
              </div>
            ) : null}

            {doneCount === plan.steps.length && plan.steps.length > 0 ? (
              <div className="all-done" role="status">
                <CheckCircle2 size={22} aria-hidden="true" />
                <p>
                  <strong>{copy.allDoneStrong}</strong> {copy.allDoneSub}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <details className="clarity-panel">
        <summary>
          <MessageSquare size={16} aria-hidden="true" />
          {copy.clarity}
          <span>{copy.clarityCounts(plan.confirmedRequirements.length, plan.uncertainties.length)}</span>
        </summary>
        <div className="clarity-grid">
          <section>
            <h2>{copy.confirmedReqs}</h2>
            {plan.confirmedRequirements.length > 0 ? (
              <ul>
                {plan.confirmedRequirements.map((item, index) => (
                  <li key={`${item}-${index}`}>{item}</li>
                ))}
              </ul>
            ) : (
              <p>{copy.noConfirmed}</p>
            )}
          </section>
          <section>
            <h2>{copy.worthClarifying}</h2>
            {plan.uncertainties.length > 0 ? (
              <ul>
                {plan.uncertainties.map((item, index) => (
                  <li key={`${item}-${index}`}>{item}</li>
                ))}
              </ul>
            ) : (
              <p>{copy.nothingMissing}</p>
            )}
          </section>
        </div>
        <section className="clarification">
          <label htmlFor="clarification-message">{copy.instructorMsg}</label>
          <textarea
            id="clarification-message"
            value={clarification}
            onChange={(event) => updateClarification(event.target.value)}
            rows={6}
          />
          <div className="clarification__actions">
            <button type="button" className="button button--small button--forest" onClick={() => void copyClarification()}>
              <Clipboard size={15} aria-hidden="true" />
              {copy.copyMsg}
            </button>
            <span role="status">{copyStatus}</span>
          </div>
        </section>
      </details>

      {plan.notes.length > 0 ? (
        <aside className="plan-notes" aria-labelledby="notes-title">
          <p className="plan-notes__title" id="notes-title">
            <Info size={16} aria-hidden="true" />
            {copy.worthKnowing}
          </p>
          <ul>
            {plan.notes.map((note, index) => (
              <li key={`${note}-${index}`}>{note}</li>
            ))}
          </ul>
        </aside>
      ) : null}

      <footer className="plan-footer">
        <p>
          <ShieldCheck size={15} aria-hidden="true" />
          {copy.sessionOnlyNote}
        </p>
      </footer>
    </main>
  )
}
