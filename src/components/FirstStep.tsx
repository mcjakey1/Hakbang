import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { Check, Footprints, Pause, Play, RotateCcw } from 'lucide-react'
import type { Language, PlanStep } from '../types'

interface FirstStepProps {
  step: PlanStep
  language: Language
  totalSteps: number
  onStart: () => void
  onToggleDone: () => void
}

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

export function FirstStep({ step, language, totalSteps, onStart, onToggleDone }: FirstStepProps) {
  const totalSeconds = Math.max(5, Math.min(step.minutes, 10)) * 60
  const [left, setLeft] = useState(totalSeconds)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!running || step.done) return
    const id = window.setInterval(() => {
      setLeft((value) => {
        if (value <= 1) {
          window.clearInterval(id)
          setRunning(false)
          return 0
        }
        return value - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [running, step.done])

  const progress = 1 - left / totalSeconds
  const isRunning = running && !step.done && left > 0
  const title =
    language === 'en' ? step.titleEn : language === 'fil' ? step.titleFil ?? step.titleTl : step.titleTl
  const detail =
    language === 'en' ? step.detailEn : language === 'fil' ? step.detailFil ?? step.detailTl : step.detailTl
  const otherTitle = language === 'en' ? step.titleTl : step.titleEn

  function start() {
    onStart()
    if (left === 0) setLeft(totalSeconds)
    setRunning(true)
  }

  return (
    <article className={`first-step${step.done ? ' is-done' : ''}`} aria-labelledby="first-step-title">
      <div className="first-step__copy">
        <p className="first-step__eyebrow">
          <Footprints size={16} aria-hidden="true" />
          Start here · 1 of {totalSteps}
        </p>
        <h2 id="first-step-title">{title}</h2>
        <p className="first-step__detail">{detail}</p>
        <p className="first-step__bridge">
          <span>{language === 'en' ? 'Sa Taglish' : 'In English'}</span>
          {otherTitle}
        </p>

        <div className="first-step__actions">
          <button type="button" className="button button--sun" onClick={onToggleDone}>
            {step.done ? <Check size={18} aria-hidden="true" /> : null}
            {step.done ? 'Done for now' : 'Mark this step done'}
          </button>
          <p className="first-step__permission">
            {step.done ? 'You can stop here today.' : 'You only need to do this one. Then you can stop.'}
          </p>
        </div>
      </div>

      <div className="timer-block">
        <div
          className="timer-ring"
          style={{ '--timer-progress': `${Math.max(0, Math.min(1, progress)) * 360}deg` } as CSSProperties}
          role="timer"
          aria-label={`${clock(left)} left in the first step`}
        >
          <div className="timer-ring__inner">
            <strong>{clock(left)}</strong>
            <span>{step.done ? 'done' : left === 0 ? "time's up" : isRunning ? 'in progress' : 'ready'}</span>
          </div>
        </div>

        <div className="timer-actions">
          <button
            type="button"
            className="timer-button"
            onClick={isRunning ? () => setRunning(false) : start}
            disabled={step.done}
          >
            {isRunning ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {step.done
              ? 'Step done'
              : isRunning
                ? 'Pause'
                : left === 0
                  ? 'Go again'
                  : step.started
                    ? 'Resume'
                    : `Start ${Math.round(totalSeconds / 60)} min`}
          </button>
          <button
            type="button"
            className="icon-button icon-button--light"
            aria-label="Reset timer"
            title="Reset timer"
            onClick={() => {
              setRunning(false)
              setLeft(totalSeconds)
            }}
          >
            <RotateCcw size={16} aria-hidden="true" />
          </button>
        </div>
        <p className="timer-note">
          {step.done
            ? 'You can stop here. The timer can wait.'
            : left === 0
              ? 'Time is up. Keep going or stop here — both count.'
              : 'The timer is a nudge, not a rule.'}
        </p>
      </div>
    </article>
  )
}
