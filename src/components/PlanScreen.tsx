import { useState } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Info,
  ListChecks,
  Plus,
  ShieldCheck,
} from 'lucide-react'
import type { Plan, PlanStep } from '../types'
import {
  countdownLabel,
  formatDuration,
  formatFullDate,
  formatMonthDay,
  formatWeekday,
  relativeDay,
  todayISO,
} from '../lib/date'
import { downloadPlan } from '../lib/ics'
import { FirstStep } from './FirstStep'
import { LanguageToggle } from './LanguageToggle'
import { StepCard } from './StepCard'
import { AddStep } from './AddStep'

interface PlanScreenProps {
  plan: Plan
  onPlanChange: (plan: Plan) => void
  onNewPlan: () => void
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `step-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function PlanScreen({ plan, onPlanChange, onNewPlan }: PlanScreenProps) {
  const [adding, setAdding] = useState(false)
  const language = plan.language
  const totalMinutes = plan.steps.reduce((sum, step) => sum + step.minutes, 0)
  const doneCount = plan.steps.filter((step) => step.done).length
  const percent = plan.steps.length ? Math.round((doneCount / plan.steps.length) * 100) : 0
  const firstStep = plan.steps.find((step) => step.first) ?? plan.steps[0]
  const rest = plan.steps.filter((step) => step.id !== firstStep?.id)

  const groups = new Map<string, PlanStep[]>()
  for (const step of rest) {
    const bucket = groups.get(step.date) ?? []
    bucket.push(step)
    groups.set(step.date, bucket)
  }
  const sortedGroups = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))

  function updateStep(id: string, patch: Partial<PlanStep>) {
    onPlanChange({
      ...plan,
      steps: plan.steps.map((step) => (step.id === id ? { ...step, ...patch } : step)),
    })
  }

  function deleteStep(id: string) {
    const step = plan.steps.find((item) => item.id === id)
    if (!step || step.first) return
    onPlanChange({ ...plan, steps: plan.steps.filter((item) => item.id !== id) })
  }

  function addStep(input: { title: string; detail: string; minutes: number; date: string }) {
    const step: PlanStep = {
      id: makeId(),
      titleEn: input.title,
      titleTl: input.title,
      detailEn: input.detail,
      detailTl: input.detail,
      minutes: input.minutes,
      date: input.date,
      time: '18:00',
      phase: 'make',
      done: false,
      started: false,
      generated: false,
    }
    onPlanChange({ ...plan, steps: [...plan.steps, step] })
    setAdding(false)
  }

  return (
    <main className="plan-screen">
      <div className="plan-topbar">
        <button type="button" className="text-button" onClick={onNewPlan}>
          <ArrowLeft size={16} aria-hidden="true" />
          New plan
        </button>
        <div className="plan-topbar__actions">
          <LanguageToggle
            value={language}
            compact
            onChange={(next) => onPlanChange({ ...plan, language: next })}
          />
          <button
            type="button"
            className="button button--small button--outline"
            onClick={() => downloadPlan(plan)}
            disabled={plan.steps.length === 0}
            title="Download every unfinished step as a calendar file"
          >
            <Download size={15} aria-hidden="true" />
            Export .ics
          </button>
        </div>
      </div>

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
              {doneCount} of {plan.steps.length} steps done
            </span>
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
              ? 'One step is enough to start.'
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

      {firstStep ? (
        <FirstStep
          key={firstStep.id}
          step={firstStep}
          language={language}
          totalSteps={plan.steps.length}
          onStart={() => updateStep(firstStep.id, { started: true })}
          onToggleDone={() => updateStep(firstStep.id, { done: !firstStep.done, started: true })}
        />
      ) : null}

      <section className="path" aria-labelledby="path-title">
        <div className="path__head">
          <div>
            <p className="card-kicker">The rest of the path</p>
            <h2 id="path-title">Small steps, spaced out</h2>
          </div>
          <button type="button" className="button button--small button--outline" onClick={() => setAdding(true)}>
            <Plus size={15} aria-hidden="true" />
            Add a step
          </button>
        </div>

        {sortedGroups.length === 0 ? (
          <p className="path__empty">That is the whole plan. One step was the point.</p>
        ) : (
          <div className="timeline">
            {sortedGroups.map(([date, steps]) => {
              const relative = relativeDay(date, language)
              const isSpecial =
                relative === 'Today' ||
                relative === 'Tomorrow' ||
                relative === 'Ngayon' ||
                relative === 'Bukas'
              return (
                <section className="day" key={date} aria-label={relative}>
                  <div className="day__date">
                    <span>{isSpecial ? relative : formatWeekday(date, language)}</span>
                    <strong>{formatMonthDay(date, language)}</strong>
                  </div>
                  <ol className="day__steps">
                    {steps.map((step) => (
                      <StepCard
                        key={step.id}
                        step={step}
                        language={language}
                        onToggleDone={() => updateStep(step.id, { done: !step.done, started: true })}
                        onUpdate={(patch) => updateStep(step.id, patch)}
                        onDelete={() => deleteStep(step.id)}
                        canDelete={!step.first}
                      />
                    ))}
                  </ol>
                </section>
              )
            })}
          </div>
        )}

        {adding ? (
          <AddStep defaultDate={todayISO()} onAdd={addStep} onCancel={() => setAdding(false)} />
        ) : null}

        {doneCount === plan.steps.length && plan.steps.length > 0 ? (
          <div className="all-done" role="status">
            <CheckCircle2 size={22} aria-hidden="true" />
            <p>
              <strong>That is the whole path.</strong> Close the laptop. You did the thing.
            </p>
          </div>
        ) : null}
      </section>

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
