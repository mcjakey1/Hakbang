import { useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, Save, X } from 'lucide-react'

interface AddStepProps {
  defaultDate: string
  onAdd: (input: { title: string; detail: string; minutes: number; date: string }) => void
  onCancel: () => void
}

export function AddStep({ defaultDate, onAdd, onCancel }: AddStepProps) {
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [minutes, setMinutes] = useState(20)
  const [date, setDate] = useState(defaultDate)
  const [error, setError] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError('Give the step a short name.')
      return
    }
    if (!date) {
      setError('Pick a date.')
      return
    }
    onAdd({
      title: cleanTitle,
      detail: detail.trim(),
      minutes: Math.max(5, Math.min(180, Number(minutes) || 20)),
      date,
    })
  }

  return (
    <form className="add-step" onSubmit={submit}>
      <p className="add-step__title">
        <Plus size={16} aria-hidden="true" />
        Add your own step
      </p>
      <label>
        <span>Step name</span>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Ask my group who has the slides"
          autoFocus
          maxLength={120}
        />
      </label>
      <label>
        <span>Details (optional)</span>
        <textarea
          value={detail}
          onChange={(event) => setDetail(event.target.value)}
          rows={2}
          placeholder="Anything that makes this easier to start."
          maxLength={500}
        />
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
          Add step
        </button>
        <button type="button" className="button button--small button--ghost" onClick={onCancel}>
          <X size={15} aria-hidden="true" />
          Cancel
        </button>
      </div>
    </form>
  )
}
