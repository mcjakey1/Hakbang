import { useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Plus, Save, X } from 'lucide-react'
import type { Language } from '../types'
import { uiCopy } from '../lib/uiCopy'

interface AddStepProps {
  defaultDate: string
  language?: Language
  onAdd: (input: { title: string; detail: string; minutes: number; date: string }) => void
  onCancel: () => void
}

export function AddStep({ defaultDate, language = 'en', onAdd, onCancel }: AddStepProps) {
  const copy = uiCopy(language)
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [minutes, setMinutes] = useState('20')
  const [date, setDate] = useState(defaultDate)
  const [error, setError] = useState('')

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError(copy.errTitle)
      return
    }
    if (!date) {
      setError(copy.errDate)
      return
    }
    const parsedMinutes = Number(minutes)
    onAdd({
      title: cleanTitle,
      detail: detail.trim(),
      minutes: Math.max(5, Math.min(240, Number.isFinite(parsedMinutes) && parsedMinutes > 0 ? Math.round(parsedMinutes) : 20)),
      date,
    })
  }

  return (
    <form className="add-step" onSubmit={submit} onKeyDown={handleKeyDown}>
      <p className="add-step__title">
        <Plus size={16} aria-hidden="true" />
        {copy.addOwnStep}
      </p>
      <label>
        <span>{copy.editTaskName}</span>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={copy.stepNamePlaceholder}
          autoFocus
          maxLength={120}
        />
      </label>
      <label>
        <span>{copy.editDetails}</span>
        <textarea
          value={detail}
          onChange={(event) => setDetail(event.target.value)}
          rows={2}
          placeholder={copy.stepDetailPlaceholder}
          maxLength={500}
        />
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
          {copy.addStepBtn}
        </button>
        <button type="button" className="button button--small button--ghost" onClick={onCancel}>
          <X size={15} aria-hidden="true" />
          {copy.cancelBtn}
        </button>
      </div>
    </form>
  )
}
