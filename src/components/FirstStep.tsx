import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { ArrowRight, Check, Footprints, Minus, Pause, Play, Plus, RotateCcw, Square, Timer, Volume2 } from 'lucide-react'
import type { Language, PlanStep } from '../types'
import type { AssistPrefs } from '../lib/readingPrefs'
import { uiCopy } from '../lib/uiCopy'
import { BionicText } from './BionicText'

interface FirstStepProps {
  step: PlanStep
  language: Language
  totalSteps: number
  isFirst: boolean
  hasNextStep?: boolean
  assistPrefs?: AssistPrefs
  onStart: () => void
  onToggleDone: () => void
  onNextStep?: () => void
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
  hasNextStep = false,
  assistPrefs,
  onStart,
  onToggleDone,
  onNextStep,
  onFocusMinute,
}: FirstStepProps) {
  const copy = uiCopy(language)
  const [speaking, setSpeaking] = useState(false)
  const canSpeak = Boolean(assistPrefs?.ttsEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window)
  const baseSeconds = Math.max(1, step.minutes) * 60
  const [timer, setTimer] = useState<{ totalSeconds: number; left: number; running: boolean; touched: boolean }>(() => ({
    totalSeconds: baseSeconds,
    left: baseSeconds,
    running: false,
    touched: false,
  }))
  const focusedSecondsRef = useRef(0)
  const lastTickRef = useRef(0)
  const minuteCallback = useRef(onFocusMinute)

  useEffect(() => {
    minuteCallback.current = onFocusMinute
  }, [onFocusMinute])

  const totalSeconds = timer.touched ? timer.totalSeconds : baseSeconds
  const left = timer.touched ? timer.left : baseSeconds
  const running = timer.running

  // Wall-clock delta interval prevents timer freezing when switching tabs and updates running/left atomically.
  useEffect(() => {
    if (!running || step.done) return
    lastTickRef.current = Date.now()
    const id = window.setInterval(() => {
      const now = Date.now()
      const delta = Math.max(1, Math.floor((now - lastTickRef.current) / 1000))
      lastTickRef.current += delta * 1000

      const prevMinutes = Math.floor(focusedSecondsRef.current / 60)
      focusedSecondsRef.current += delta
      const nextMinutes = Math.floor(focusedSecondsRef.current / 60)
      for (let i = prevMinutes; i < nextMinutes; i += 1) {
        minuteCallback.current?.()
      }

      setTimer((current) => {
        const nextLeft = Math.max(0, current.left - delta)
        return {
          ...current,
          left: nextLeft,
          running: nextLeft > 0 ? current.running : false,
        }
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [running, step.done])

  const progress = totalSeconds > 0 ? 1 - left / totalSeconds : 0
  const isRunning = running && !step.done && left > 0
  const title =
    language === 'en' ? step.titleEn : language === 'fil' ? step.titleFil ?? step.titleTl : step.titleTl
  const detail =
    language === 'en' ? step.detailEn : language === 'fil' ? step.detailFil ?? step.detailTl : step.detailTl
  const otherTitle = language === 'en' ? step.titleTl : step.titleEn
  const showBridge = Boolean(otherTitle && otherTitle.trim() !== title.trim())
  const bridgeLabel = language === 'en' ? 'Sa Taglish' : 'In English'

  function start() {
    onStart()
    setTimer((current) => {
      const total = current.touched ? current.totalSeconds : baseSeconds
      const currentLeft = current.touched ? current.left : baseSeconds
      return {
        totalSeconds: total,
        left: currentLeft === 0 ? total : currentLeft,
        running: true,
        touched: true,
      }
    })
  }

  function pause() {
    setTimer((current) => ({ ...current, running: false }))
  }

  function addFive() {
    setTimer((current) => {
      const total = current.touched ? current.totalSeconds : baseSeconds
      const currentLeft = current.touched ? current.left : baseSeconds
      return { ...current, totalSeconds: total + 300, left: currentLeft + 300, touched: true }
    })
  }

  function subtractFive() {
    setTimer((current) => {
      const total = current.touched ? current.totalSeconds : baseSeconds
      const currentLeft = current.touched ? current.left : baseSeconds
      if (currentLeft <= 60) return current
      const nextLeft = Math.max(60, currentLeft - 300)
      const removed = currentLeft - nextLeft
      return { ...current, left: nextLeft, totalSeconds: Math.max(nextLeft, total - removed), touched: true }
    })
  }

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [step.id])

  function toggleReadAloud() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(`${title}. ${detail}`)
    utterance.rate = assistPrefs?.ttsSpeed || 1
    if (assistPrefs?.browserVoice) {
      const match = window.speechSynthesis.getVoices().find((v) => v.voiceURI === assistPrefs.browserVoice)
      if (match) utterance.voice = match
    }
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)
    setSpeaking(true)
    window.speechSynthesis.speak(utterance)
  }

  function reset() {
    setTimer({ totalSeconds: baseSeconds, left: baseSeconds, running: false, touched: false })
  }

  const timerButtonLabel = step.done
    ? copy.timerDone
    : isRunning
      ? copy.timerPause
      : left === 0
        ? copy.timerAgain
        : left < totalSeconds
          ? copy.timerResume
          : copy.timerStart

  return (
    <article className={`first-step${step.done ? ' is-done' : ''}`} aria-labelledby="active-task-title">
      <div className="first-step__copy">
        <p className="first-step__eyebrow">
          {isFirst ? <Footprints size={16} aria-hidden="true" /> : <Timer size={16} aria-hidden="true" />}
          {isFirst ? copy.startHere : copy.nowFocusing} · {copy.priorityOf(step.priority ?? 1, totalSteps)}
        </p>
        <h2 id="active-task-title">
          <BionicText
            text={title}
            enabled={Boolean(assistPrefs?.bionic)}
            fixation={assistPrefs?.bionicFixation}
            saccade={assistPrefs?.bionicSaccade}
            tailOpacity={assistPrefs?.bionicOpacity}
          />
        </h2>
        <p className="first-step__detail">
          <BionicText
            text={detail}
            enabled={Boolean(assistPrefs?.bionic)}
            fixation={assistPrefs?.bionicFixation}
            saccade={assistPrefs?.bionicSaccade}
            tailOpacity={assistPrefs?.bionicOpacity}
          />
        </p>
        {showBridge ? (
          <p className="first-step__bridge">
            <span>{bridgeLabel}</span>
            {otherTitle}
          </p>
        ) : null}

        <div className="first-step__actions">
          <button type="button" className="button button--sun" onClick={onToggleDone}>
            {step.done ? <Check size={18} aria-hidden="true" /> : null}
            {step.done ? copy.doneForNow : copy.markDone}
          </button>
          {canSpeak ? (
            <button
              type="button"
              className="timer-button"
              aria-pressed={speaking}
              onClick={toggleReadAloud}
            >
              {speaking ? <Square size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
              {speaking ? 'Stop reading' : 'Read aloud'}
            </button>
          ) : null}
          {step.done && hasNextStep && onNextStep ? (
            <button type="button" className="button button--next" onClick={onNextStep}>
              {copy.nextTask}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : null}
          <p className="first-step__permission">
            {step.done
              ? copy.permissionDone
              : isFirst
                ? copy.permissionFirst
                : copy.permissionActive}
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
            <span>
              {step.done ? copy.timerDone : left === 0 ? copy.timerUp : isRunning ? copy.timerRunning : copy.timerReady}
            </span>
          </div>
        </div>

        <div className="timer-actions">
          <button
            type="button"
            className="timer-button"
            onClick={isRunning ? pause : start}
            disabled={step.done}
          >
            {isRunning ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {timerButtonLabel}
          </button>
          <button
            type="button"
            className="icon-button icon-button--light"
            aria-label="Subtract five minutes"
            title="Subtract five minutes"
            onClick={subtractFive}
            disabled={step.done || left <= 60}
          >
            <Minus size={16} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button icon-button--light" aria-label="Add five minutes" title="Add five minutes" onClick={addFive} disabled={step.done}>
            <Plus size={16} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button icon-button--light" aria-label="Reset timer" title="Reset timer" onClick={reset}>
            <RotateCcw size={16} aria-hidden="true" />
          </button>
        </div>
        <p className="timer-note">
          {step.done ? copy.timerNoteDone : left === 0 ? copy.timerNoteUp : copy.timerNoteDefault}
        </p>
      </div>
    </article>
  )
}
