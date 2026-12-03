import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Check, Footprints, Minus, Pause, Play, Plus, RotateCcw, Timer } from 'lucide-react'
import type { Language, PlanStep } from '../types'

interface FirstStepProps {
  step: PlanStep
  language: Language
  totalSteps: number
  isFirst: boolean
  onStart: () => void
  onToggleDone: () => void
  onFocusMinute?: () => void
}

function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

export function FirstStep({
  step,
  language,
  totalSteps,
  isFirst,
  onStart,
  onToggleDone,
  onFocusMinute,
}: FirstStepProps) {
  const baseSeconds = Math.max(1, step.minutes) * 60
  const [totalSeconds, setTotalSeconds] = useState(baseSeconds)
  const [left, setLeft] = useState(baseSeconds)
  const [running, setRunning] = useState(false)
  const focusedSeconds = useRef(0)
  const minuteCallback = useRef(onFocusMinute)

  useEffect(() => {
    minuteCallback.current = onFocusMinute
  }, [onFocusMinute])

  useEffect(() => {
    if (!running || step.done) return
    const id = window.setInterval(() => {
      focusedSeconds.current += 1
      if (focusedSeconds.current % 60 === 0) minuteCallback.current?.()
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
  const bridgeLabel = language === 'tl' ? 'In English' : 'Sa Taglish'

  function start() {
    onStart()
    if (left === 0) setLeft(totalSeconds)
    setRunning(true)
  }

  function addFive() {
    setTotalSeconds((value) => value + 300)
    setLeft((value) => value + 300)
  }

  function subtractFive() {
    if (left <= 60) return
    const nextLeft = Math.max(60, left - 300)
    const removed = left - nextLeft
    setLeft(nextLeft)
    setTotalSeconds((value) => Math.max(nextLeft, value - removed))
  }

  function reset() {
    setRunning(false)
    setTotalSeconds(baseSeconds)
    setLeft(baseSeconds)
  }

  return (
    <article className={`first-step${step.done ? ' is-done' : ''}`} aria-labelledby="active-task-title">
      <div className="first-step__copy">
        <p className="first-step__eyebrow">
          {isFirst ? <Footprints size={16} aria-hidden="true" /> : <Timer size={16} aria-hidden="true" />}
          {isFirst ? 'Start here' : 'Now focusing'} · Priority {step.priority ?? 1} of {totalSteps}
        </p>
        <h2 id="active-task-title">{title}</h2>
        <p className="first-step__detail">{detail}</p>
        <p className="first-step__bridge">
          <span>{bridgeLabel}</span>
          {otherTitle}
        </p>

        <div className="first-step__actions">
          <button type="button" className="button button--sun" onClick={onToggleDone}>
            {step.done ? <Check size={18} aria-hidden="true" /> : null}
            {step.done ? 'Done for now' : 'Mark this task done'}
          </button>
          <p className="first-step__permission">
            {step.done
              ? 'You can stop here today.'
              : isFirst
                ? 'You only need to do this one. Then you can stop.'
                : 'One task at a time. Stop when the timer is done.'}
          </p>
        </div>
      </div>

      <div className="timer-block">
        <div
          className="timer-ring"
          style={{ '--timer-progress': `${Math.max(0, Math.min(1, progress)) * 360}deg` } as CSSProperties}
          role="timer"
          aria-label={`${clock(left)} left in the active task`}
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
              ? 'Task done'
              : isRunning
                ? 'Pause'
                : left === 0
                  ? 'Go again'
                  : step.started
                    ? 'Resume'
                    : 'Start'}
          </button>
          <button
            type="button"
            className="icon-button icon-button--light"
            aria-label="Subtract five minutes"
            title="Subtract five minutes"
            onClick={subtractFive}
            disabled={left <= 60}
          >
            <Minus size={16} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button icon-button--light" aria-label="Add five minutes" title="Add five minutes" onClick={addFive}>
            <Plus size={16} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button icon-button--light" aria-label="Reset timer" title="Reset timer" onClick={reset}>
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
