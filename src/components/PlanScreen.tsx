import { useEffect, useState } from 'react'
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
import { buildGoogleCalendarUrl, preloadGoogleCalendarAuth, syncPlanToGoogleCalendar } from '../lib/calendar'
import { downloadPlan as downloadIcs } from '../lib/ics'
import { downloadPlan as downloadPlanFile } from '../lib/planExport'
import { recordImpactEvent } from '../lib/impact'
import { FirstStep } from './FirstStep'
import { LanguageToggle } from './LanguageToggle'
import { StepCard } from './StepCard'
import { AddStep } from './AddStep'

interface PlanScreenProps {
  plan: Plan
  fallback: boolean
  provider?: string
  model?: string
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
  onPlanChange,
  onNewPlan,
  onFocusMinute,
}: PlanScreenProps) {
  const language = plan.language
  const [adding, setAdding] = useState(false)
  const [inboxOpen, setInboxOpen] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches,
  )
  const [activeStepId, setActiveStepId] = useState<string | null>(
    () => plan.steps.find((step) => step.first)?.id ?? plan.steps[0]?.id ?? null,
  )
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState('')
  const [syncLink, setSyncLink] = useState('')
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null)
  const [copyStatus, setCopyStatus] = useState('')
  const [exportStatus, setExportStatus] = useState('')

  const firstStep = plan.steps.find((step) => step.first) ?? plan.steps[0]
  const activeStep = plan.steps.find((step) => step.id === activeStepId) ?? firstStep
  const totalMinutes = plan.steps.reduce((sum, step) => sum + step.minutes, 0)
  const doneCount = plan.steps.filter((step) => step.done).length
  const percent = plan.steps.length ? Math.round((doneCount / plan.steps.length) * 100) : 0
  const orderedSteps = [...plan.steps].sort(
    (a, b) => (a.priority ?? 999) - (b.priority ?? 999),
  )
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
  const sourceLabel = fallback
    ? 'Draft plan (offline)'
    : `AI plan${model ? ` · ${model}` : provider ? ` · ${provider}` : ''}`
  const clarification = plan.clarificationMessage[language] || plan.clarificationMessage.en

  useEffect(() => {
    void preloadGoogleCalendarAuth()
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
    updateStep(step.id, { done: !step.done, started: true })
  }

  function deleteStep(id: string) {
    const step = plan.steps.find((item) => item.id === id)
    if (!step || step.first) return
    onPlanChange({ ...plan, steps: plan.steps.filter((item) => item.id !== id) })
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
    const current = orderedSteps.find((step) => step.id === stepId)
    if (!current) return
    const group = groupOf(current)
    const siblings = orderedSteps.filter((step) => groupOf(step) === group)
    const groupIndex = siblings.findIndex((step) => step.id === stepId)
    const target = direction === 'up' ? groupIndex - 1 : groupIndex + 1
    const neighbor = siblings[target]
    if (!neighbor) return
    const currentPriority = current.priority ?? orderedSteps.indexOf(current) + 1
    const neighborPriority = neighbor.priority ?? orderedSteps.indexOf(neighbor) + 1
    onPlanChange({
      ...plan,
      steps: plan.steps.map((step) => {
        if (step.id === current.id) return { ...step, priority: neighborPriority }
        if (step.id === neighbor.id) return { ...step, priority: currentPriority }
        return step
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
      setCopyStatus('Copied')
    } catch {
      setCopyStatus('Select the message and copy it.')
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
    try {
      if (format === 'ics') downloadIcs(plan)
      else downloadPlanFile(plan, format, { language })
      setExportStatus('Downloaded')
    } catch {
      setExportStatus('Export needs a browser.')
    }
    window.setTimeout(() => setExportStatus(''), 2500)
  }

  return (
    <main className="plan-screen">
      <div className="plan-topbar">
        <button type="button" className="text-button" onClick={onNewPlan}>
          <ArrowLeft size={16} aria-hidden="true" />
          New plan
        </button>
        <div className="plan-topbar__actions">
          <LanguageToggle value={language} compact onChange={(next) => onPlanChange({ ...plan, language: next })} />
          <button
            type="button"
            className="button button--small button--outline"
            onClick={() => void syncCalendar()}
            disabled={syncing}
            title="Create Google Calendar events for unfinished tasks"
          >
            {syncing ? <Loader2 className="spin" size={15} aria-hidden="true" /> : <CalendarPlus size={15} aria-hidden="true" />}
            {syncing ? 'Syncing…' : 'Sync Google Calendar'}
          </button>
          <details className="export-menu">
            <summary className="button button--small button--outline">
              <Download size={15} aria-hidden="true" />
              Export
              <ChevronDown size={13} aria-hidden="true" />
            </summary>
            <div className="export-menu__panel">
              <button type="button" onClick={() => exportPlan('ics')}>
                <CalendarDays size={15} aria-hidden="true" />
                Calendar (.ics)
              </button>
              <button type="button" onClick={() => exportPlan('json')}>
                <FileJson size={15} aria-hidden="true" />
                Plan (.json)
              </button>
              <button type="button" onClick={() => exportPlan('markdown')}>
                <FileText size={15} aria-hidden="true" />
                Plan (.md)
              </button>
            </div>
          </details>
        </div>
      </div>

      {syncMessage ? (
        <p className="plan-action-status" role="status">
          <RefreshCw size={14} aria-hidden="true" />
          {syncMessage}
          {syncProgress ? ` ${syncProgress.done}/${syncProgress.total}` : ''}
          {syncLink ? (
            <a href={syncLink} target="_blank" rel="noreferrer">
              Open Google Calendar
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
          <p className="eyebrow">
            <span className="eyebrow__dot" />
            Your plan · Track 01
          </p>
          <h1 id="plan-title">{plan.title}</h1>
          <div className="plan-meta">
            <span>
              <CalendarDays size={15} aria-hidden="true" />
              Due {formatFullDate(plan.dueDate, language)}
            </span>
            <span>
              <Clock3 size={15} aria-hidden="true" />
              About {formatDuration(totalMinutes)} total · guesses
            </span>
            <span>
              <ListChecks size={15} aria-hidden="true" />
              {doneCount} of {plan.steps.length} tasks done
            </span>
          </div>
          <div className={`plan-source ${fallback ? 'is-draft' : 'is-ai'}`} title={provider ? `Provider: ${provider}` : undefined}>
            {fallback ? <CloudOff size={13} aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />}
            {sourceLabel}
            <span>Time estimates are guesses. Edit any task.</span>
          </div>
          <p className="countdown-line">
            <strong>{countdownLabel(plan.dueDate, language)}</strong>
            <span>You do not have to finish today. You only have to start.</span>
          </p>
        </div>

        <div className="progress-card">
          <div className="progress-card__top">
            <span>Progress</span>
            <strong>{percent}%</strong>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Plan progress"
            aria-valuemin={0}
            aria-valuemax={plan.steps.length}
            aria-valuenow={doneCount}
          >
            <div className="progress-fill" style={{ width: `${percent}%` }} />
          </div>
          <p>
            {doneCount === 0
              ? 'One task is enough to start.'
              : doneCount === plan.steps.length
                ? 'The whole path is done.'
                : 'Small steps still count. Keep going.'}
          </p>
        </div>
      </section>

      <aside className="plan-notes" aria-labelledby="notes-title">
        <p className="plan-notes__title" id="notes-title">
          <Info size={16} aria-hidden="true" />
          Worth knowing
        </p>
        <ul>
          {plan.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </aside>

      {activeStep ? (
        <section className="focus-stage" aria-label="Active focus task">
          <FirstStep
            key={`${activeStep.id}-${activeStep.minutes}`}
            step={activeStep}
            language={language}
            totalSteps={plan.steps.length}
            isFirst={Boolean(activeStep.first)}
            onStart={() => startStep(activeStep)}
            onToggleDone={() => toggleDone(activeStep)}
            onFocusMinute={onFocusMinute}
          />
        </section>
      ) : null}

      <details className="clarity-panel" open>
        <summary>
          <MessageSquare size={16} aria-hidden="true" />
          Clarity
          <span>
            {plan.confirmedRequirements.length} confirmed · {plan.uncertainties.length} to ask
          </span>
        </summary>
        <div className="clarity-grid">
          <section>
            <h2>Confirmed requirements</h2>
            {plan.confirmedRequirements.length > 0 ? (
              <ul>
                {plan.confirmedRequirements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p>No concrete requirements found yet.</p>
            )}
          </section>
          <section>
            <h2>Worth clarifying</h2>
            {plan.uncertainties.length > 0 ? (
              <ul>
                {plan.uncertainties.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p>Nothing obvious missing. Still trust the brief.</p>
            )}
          </section>
        </div>
        <section className="clarification">
          <label htmlFor="clarification-message">Message to your instructor</label>
          <textarea
            id="clarification-message"
            value={clarification}
            onChange={(event) => updateClarification(event.target.value)}
            rows={7}
          />
          <div className="clarification__actions">
            <button type="button" className="button button--small button--forest" onClick={() => void copyClarification()}>
              <Clipboard size={15} aria-hidden="true" />
              Copy message
            </button>
            <span role="status">{copyStatus}</span>
          </div>
        </section>
      </details>

      <aside className={`task-inbox${inboxOpen ? ' is-open' : ' is-collapsed'}`} aria-label="Task inbox">
        <button
          type="button"
          className="task-inbox__toggle"
          aria-expanded={inboxOpen}
          onClick={() => setInboxOpen((open) => !open)}
        >
          <ListChecks size={16} aria-hidden="true" />
          Task inbox
          <span>
            {doneCount}/{plan.steps.length}
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>

        {inboxOpen ? (
          <div className="task-inbox__body">
            <div className="task-inbox__head">
              <div>
                <p className="card-kicker">Grouped checklist</p>
                <h2>Small steps, in order</h2>
              </div>
              <button type="button" className="button button--small button--outline" onClick={() => setAdding(true)}>
                <Plus size={15} aria-hidden="true" />
                Add task
              </button>
            </div>

            {groups.length === 0 ? <p className="path__empty">That is the whole plan. One step was the point.</p> : null}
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

            {adding ? <AddStep defaultDate={todayISO()} onAdd={addStep} onCancel={() => setAdding(false)} /> : null}

            {doneCount === plan.steps.length && plan.steps.length > 0 ? (
              <div className="all-done" role="status">
                <CheckCircle2 size={22} aria-hidden="true" />
                <p>
                  <strong>That is the whole path.</strong> Close the laptop. You did the thing.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </aside>

      <footer className="plan-footer">
        <p>
          <ShieldCheck size={15} aria-hidden="true" />
          Session-only. Close this tab and the brief and plan are gone.
        </p>
        <button type="button" className="text-button text-button--muted" onClick={onNewPlan}>
          Clear this session
        </button>
      </footer>
    </main>
  )
}
