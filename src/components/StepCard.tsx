import { useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  Check,
  Clock3,
  Pencil,
  Save,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import type { Language, Phase, PlanStep } from '../types'
import { formatShortDate } from '../lib/date'
import { uiCopy } from '../lib/uiCopy'

const PHASE_LABELS: Record<Phase, { en: string; fil: string; tl: string }> = {
  clarify: { en: 'Clarify', fil: 'Linawin', tl: 'Linawin' },
  gather: { en: 'Gather', fil: 'Ipunin', tl: 'Ipunin' },
  make: { en: 'Make', fil: 'Gawin', tl: 'Gawin' },
  check: { en: 'Check', fil: 'I-check', tl: 'I-check' },
  submit: { en: 'Submit', fil: 'I-submit', tl: 'I-submit' },
  exam: { en: 'Exam prep', fil: 'Exam prep', tl: 'Exam prep' },
}

interface StepCardProps {
  step: PlanStep
  language: Language
  onToggleDone: () => void
  onUpdate: (patch: Partial<PlanStep>) => void
  onDelete: () => void
  canDelete: boolean
  onActivate: () => void
  isActive: boolean
  onMoveUp: () => void
  onMoveDown: () => void
  canMoveUp: boolean
  canMoveDown: boolean
  googleCalendarUrl: string
}

export function StepCard({
  step,
  language,
  onToggleDone,
  onUpdate,
  onDelete,
  canDelete,
  onActivate,
  isActive,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  googleCalendarUrl,
}: StepCardProps) {
  const copy = uiCopy(language)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [minutes, setMinutes] = useState(String(step.minutes))
  const [date, setDate] = useState(step.date)
  const [error, setError] = useState('')

  const stepTitle =
    language === 'en' ? step.titleEn : language === 'fil' ? step.titleFil ?? step.titleTl : step.titleTl
  const stepDetail =
    language === 'en' ? step.detailEn : language === 'fil' ? step.detailFil ?? step.detailTl : step.detailTl
  const phase = PHASE_LABELS[step.phase][language]

  function beginEdit() {
    setTitle(stepTitle)
    setDetail(stepDetail)
    setMinutes(String(step.minutes))
    setDate(step.date)
    setError('')
    setEditing(true)
  }

  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      setEditing(false)
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    const cleanTitle = title.trim()
    const cleanDetail = detail.trim()
    const parsedMinutes = Number(minutes)
    const safeMinutes = Math.max(5, Math.min(240, Number.isFinite(parsedMinutes) && parsedMinutes > 0 ? Math.round(parsedMinutes) : step.minutes))
    if (!cleanTitle) {
      setError(copy.errTitle)
      return
    }
    if (!date) {
      setError(copy.errDate)
      return
    }

    // Preserve the other languages unless this is a user-added step where all three started equal.
    const sameAcrossLanguages =
      step.titleEn === step.titleTl && (step.titleFil === undefined || step.titleEn === step.titleFil)
    const textPatch: Partial<PlanStep> = sameAcrossLanguages
      ? {
          titleEn: cleanTitle,
          titleFil: cleanTitle,
          titleTl: cleanTitle,
          detailEn: cleanDetail,
          detailFil: cleanDetail,
          detailTl: cleanDetail,
        }
      : language === 'en'
        ? { titleEn: cleanTitle, detailEn: cleanDetail }
        : language === 'fil'
          ? { titleFil: cleanTitle, detailFil: cleanDetail }
          : { titleTl: cleanTitle, detailTl: cleanDetail }

    onUpdate({
      ...textPatch,
      minutes: safeMinutes,
      date,
    })
    setEditing(false)
  }

  return (
    <li className={`step-card${step.done ? ' is-done' : ''}${editing ? ' is-editing' : ''}${isActive ? ' is-active' : ''}`}>
      <div className="step-card__main">
        <button
          type="button"
          className="step-check"
          aria-pressed={step.done}
          aria-label={step.done ? `Mark “${stepTitle}” as not done` : `Mark “${stepTitle}” as done`}
          onClick={onToggleDone}
        >
          {step.done ? <Check size={16} aria-hidden="true" /> : null}
        </button>

        <div className="step-card__body">
          <div className="step-card__meta">
            <span className={`phase phase--${step.phase}`}>{phase}</span>
            <span className="minutes">
              <Clock3 size={13} aria-hidden="true" />~{step.minutes} min
            </span>
            <span className="step-card__date">{formatShortDate(step.date, language)}</span>
            <span className="step-card__priority">P{step.priority ?? 1}</span>
          </div>
          <h3>{stepTitle}</h3>
          {stepDetail ? <p>{stepDetail}</p> : null}
        </div>

        <div className="step-card__actions" role="group" aria-label={`Actions for ${stepTitle}`}>
          <button
            type="button"
            className={`step-focus-button${isActive ? ' is-active' : ''}`}
            aria-label={`Load “${stepTitle}” in active timer`}
            aria-pressed={isActive}
            onClick={onActivate}
          >
            <Timer size={14} aria-hidden="true" />
            {isActive ? copy.loadedStep : copy.loadStep}
          </button>
          <a
            className="icon-button"
            href={googleCalendarUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`Add “${stepTitle}” to Google Calendar`}
            title="Add to Google Calendar"
          >
            <CalendarPlus size={15} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="icon-button"
            aria-label={`Move “${stepTitle}” up`}
            title="Move up in this group"
            disabled={!canMoveUp}
            onClick={onMoveUp}
          >
            <ArrowUp size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={`Move “${stepTitle}” down`}
            title="Move down in this group"
            disabled={!canMoveDown}
            onClick={onMoveDown}
          >
            <ArrowDown size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={`Edit “${stepTitle}”`}
            title="Edit step"
            onClick={beginEdit}
          >
            <Pencil size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-button icon-button--danger"
            aria-label={`Delete “${stepTitle}”`}
            title={canDelete ? 'Delete step' : 'Keep one starting point in the plan'}
            onClick={onDelete}
            disabled={!canDelete}
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {editing ? (
        <form className="step-edit" onSubmit={save} onKeyDown={handleFormKeyDown}>
          <label>
            <span>{copy.editTaskName}</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} autoFocus maxLength={120} />
          </label>
          <label>
            <span>{copy.editDetails}</span>
            <textarea value={detail} onChange={(event) => setDetail(event.target.value)} rows={3} maxLength={500} />
          </label>
          <div className="step-edit__row">
            <label>
              <span>{copy.editDate}</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
            <label>
              <span>{copy.editMinutes}</span>
              <input
                type="number"
                min={5}
                max={240}
                step={5}
                inputMode="numeric"
                value={minutes}
                onChange={(event) => setMinutes(event.target.value)}
              />
            </label>
          </div>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="step-edit__actions">
            <button type="submit" className="button button--small button--forest">
              <Save size={15} aria-hidden="true" />
              {copy.saveTask}
            </button>
            <button type="button" className="button button--small button--ghost" onClick={() => setEditing(false)}>
              <X size={15} aria-hidden="true" />
              {copy.cancelBtn}
            </button>
          </div>
        </form>
      ) : null}
    </li>
  )
}
