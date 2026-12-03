import { useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Clock3, Pencil, Save, Trash2, X } from 'lucide-react'
import type { Language, Phase, PlanStep } from '../types'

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
}

export function StepCard({ step, language, onToggleDone, onUpdate, onDelete, canDelete }: StepCardProps) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(step.titleEn)
  const [detail, setDetail] = useState(step.detailEn)
  const [minutes, setMinutes] = useState(step.minutes)
  const [date, setDate] = useState(step.date)
  const [error, setError] = useState('')

  const stepTitle =
    language === 'en' ? step.titleEn : language === 'fil' ? step.titleFil ?? step.titleTl : step.titleTl
  const stepDetail =
    language === 'en' ? step.detailEn : language === 'fil' ? step.detailFil ?? step.detailTl : step.detailTl
  const phase = PHASE_LABELS[step.phase][language]

  function beginEdit() {
    setTitle(step.titleEn)
    setDetail(step.detailEn)
    setMinutes(step.minutes)
    setDate(step.date)
    setError('')
    setEditing(true)
  }

  function save(event: FormEvent) {
    event.preventDefault()
    const cleanTitle = title.trim()
    const cleanDetail = detail.trim()
    const safeMinutes = Math.max(5, Math.min(180, Number(minutes) || step.minutes))
    if (!cleanTitle) {
      setError('Give the step a short name.')
      return
    }
    if (!date) {
      setError('Pick a date.')
      return
    }
    onUpdate({
      titleEn: cleanTitle,
      titleTl: cleanTitle,
      detailEn: cleanDetail,
      detailTl: cleanDetail,
      minutes: safeMinutes,
      date,
    })
    setEditing(false)
  }

  return (
    <li className={`step-card${step.done ? ' is-done' : ''}${editing ? ' is-editing' : ''}`}>
      <div className="step-card__main">
        <button
          type="button"
          className="step-check"
          aria-pressed={step.done}
          aria-label={step.done ? `Mark “${stepTitle}” as not done` : `Mark “${stepTitle}” as done`}
          onClick={onToggleDone}
        >
          {step.done ? <Check size={15} aria-hidden="true" /> : null}
        </button>

        <div className="step-card__body">
          <div className="step-card__meta">
            <span className={`phase phase--${step.phase}`}>{phase}</span>
            <span className="minutes">
              <Clock3 size={13} aria-hidden="true" />
              {step.minutes} min guess
            </span>
          </div>
          <h3>{stepTitle}</h3>
          {stepDetail ? <p>{stepDetail}</p> : null}
        </div>

        <div className="step-card__actions">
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
        <form className="step-edit" onSubmit={save}>
          <label>
            <span>Step name</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} autoFocus maxLength={120} />
          </label>
          <label>
            <span>Details</span>
            <textarea value={detail} onChange={(event) => setDetail(event.target.value)} rows={3} maxLength={500} />
          </label>
          <div className="step-edit__row">
            <label>
              <span>Date</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
            <label>
              <span>Minutes</span>
              <input
                type="number"
                min={5}
                max={180}
                step={5}
                value={minutes}
                onChange={(event) => setMinutes(Number(event.target.value))}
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
              Save step
            </button>
            <button type="button" className="button button--small button--ghost" onClick={() => setEditing(false)}>
              <X size={15} aria-hidden="true" />
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </li>
  )
}
