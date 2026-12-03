import { useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import {
  Armchair,
  Bell,
  BellOff,
  Check,
  Droplets,
  Eye,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import type { Language } from '../types'
import {
  POMODORO_PRESETS,
  formatClock,
  reminderLabel,
  remindersCopy,
  useReminders,
} from '../lib/reminders'
import type {
  DefaultReminderKind,
  Reminder,
  RemindersController,
} from '../lib/reminders'
import styles from './RemindersTab.module.css'

interface RemindersTabProps {
  language: Language
  /** Pass the app-level controller so timer state survives tab changes. */
  state?: RemindersController
}

function ReminderIcon({ kind }: { kind?: DefaultReminderKind }) {
  const Icon =
    kind === 'water'
      ? Droplets
      : kind === 'eyes'
        ? Eye
        : kind === 'stretch'
          ? Armchair
          : kind === 'meal'
            ? Utensils
            : Bell
  return <Icon size={18} aria-hidden="true" />
}

export function RemindersTab({ language, state }: RemindersTabProps) {
  if (state) return <RemindersView language={language} state={state} />
  return <StandaloneRemindersTab language={language} />
}

function StandaloneRemindersTab({ language }: { language: Language }) {
  const state = useReminders({ language })
  return <RemindersView language={language} state={state} />
}

function RemindersView({ language, state }: { language: Language; state: RemindersController }) {
  const copy = remindersCopy(language)
  const { settings, pomodoro, preset } = state
  const [customWork, setCustomWork] = useState(String(settings.pomodoro.customWorkMinutes))
  const [customBreak, setCustomBreak] = useState(String(settings.pomodoro.customBreakMinutes))
  const [draftLabel, setDraftLabel] = useState('')
  const [draftMinutes, setDraftMinutes] = useState('30')

  const progress = pomodoro.totalSeconds
    ? Math.min(100, Math.max(0, Math.round(((pomodoro.totalSeconds - pomodoro.remainingSeconds) / pomodoro.totalSeconds) * 100)))
    : 0
  const isPaused = settings.paused

  function commitCustom() {
    const work = Math.min(180, Math.max(1, Math.round(Number(customWork) || settings.pomodoro.customWorkMinutes)))
    const rest = Math.min(60, Math.max(1, Math.round(Number(customBreak) || settings.pomodoro.customBreakMinutes)))
    state.setCustomMinutes(work, rest)
    setCustomWork(String(work))
    setCustomBreak(String(rest))
  }

  function handleCustomKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      commitCustom()
    }
  }

  function addReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draftLabel.trim()) return
    state.addReminder(draftLabel, Number(draftMinutes))
    setDraftLabel('')
    setDraftMinutes('30')
  }

  const blockedLabel =
    language === 'fil'
      ? 'Naka-block sa browser settings'
      : language === 'tl'
        ? 'Naka-block sa browser settings'
        : 'Blocked in browser settings'

  return (
    <section className={styles.tab} aria-labelledby="reminders-title">
      <header className={styles.tabHeader}>
        <h1 id="reminders-title">{copy.title}</h1>
        <p className={styles.subtitle}>{copy.subtitle}</p>
      </header>

      <div className={styles.layout}>
        <section className={styles.panel} aria-labelledby="pomodoro-heading">
          <div className={styles.panelHead}>
            <div>
              <h2 id="pomodoro-heading">{copy.pomodoroTitle}</h2>
              <p>{copy.pomodoroHint}</p>
            </div>
          </div>

          <div className={styles.presetRow} role="group" aria-label={copy.pomodoroTitle}>
            {POMODORO_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`${styles.preset} ${settings.pomodoro.presetId === item.id ? styles.presetActive : ''}`}
                aria-pressed={settings.pomodoro.presetId === item.id}
                onClick={() => state.setPreset(item.id)}
              >
                {copy.presets[item.id]}
              </button>
            ))}
            <button
              type="button"
              className={`${styles.preset} ${settings.pomodoro.presetId === 'custom' ? styles.presetActive : ''}`}
              aria-pressed={settings.pomodoro.presetId === 'custom'}
              onClick={() => state.setPreset('custom')}
            >
              {copy.presets.custom}
            </button>
          </div>

          {settings.pomodoro.presetId === 'custom' ? (
            <div className={styles.customRow}>
              <label className={styles.field}>
                <span>{copy.workMinutes}</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  inputMode="numeric"
                  value={customWork}
                  onChange={(event) => setCustomWork(event.target.value)}
                  onBlur={commitCustom}
                  onKeyDown={handleCustomKeyDown}
                />
                <span className={styles.unit}>{copy.minutesShort}</span>
              </label>
              <label className={styles.field}>
                <span>{copy.breakMinutes}</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  inputMode="numeric"
                  value={customBreak}
                  onChange={(event) => setCustomBreak(event.target.value)}
                  onBlur={commitCustom}
                  onKeyDown={handleCustomKeyDown}
                />
                <span className={styles.unit}>{copy.minutesShort}</span>
              </label>
            </div>
          ) : null}

          <div className={styles.timerBlock}>
            <p className={styles.phase} aria-live="polite">
              {pomodoro.phase === 'focus' ? copy.focus : copy.break}
            </p>
            <p className={styles.clock} role="timer" aria-live="off">
              {formatClock(pomodoro.remainingSeconds)}
            </p>
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-label={copy.pomodoroTitle}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div className={styles.progressFill} style={{ width: `${progress}%` }} />
            </div>
            <p className={styles.timerMeta}>
              {preset.workMinutes} {copy.minutesShort} {copy.focus.toLowerCase()} · {preset.breakMinutes}{' '}
              {copy.minutesShort} {copy.break.toLowerCase()}
            </p>
          </div>

          <div className={styles.controls}>
            <button
              type="button"
              className={styles.primary}
              onClick={pomodoro.running ? state.pause : state.start}
            >
              {pomodoro.running ? (
                <Pause size={16} aria-hidden="true" />
              ) : (
                <Play size={16} aria-hidden="true" />
              )}
              {pomodoro.running
                ? copy.pause
                : pomodoro.remainingSeconds < pomodoro.totalSeconds
                  ? copy.resume
                  : copy.start}
            </button>
            <button type="button" className={styles.ghost} onClick={state.reset}>
              <RotateCcw size={16} aria-hidden="true" />
              {copy.reset}
            </button>
            <button type="button" className={styles.ghost} onClick={state.skipPhase}>
              <SkipForward size={16} aria-hidden="true" />
              {copy.skipPhase}
            </button>
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="body-care-heading">
          <div className={styles.panelHead}>
            <div>
              <h2 id="body-care-heading">{copy.remindersTitle}</h2>
              <p>{copy.remindersHint}</p>
            </div>
          </div>

          <label className={styles.pauseRow}>
            <input
              type="checkbox"
              checked={isPaused}
              onChange={(event) => state.setPausedAll(event.target.checked)}
            />
            <span>
              <strong>{copy.pauseAll}</strong>
              {isPaused ? <em>{copy.pausedNote}</em> : null}
            </span>
          </label>

          <ul className={`${styles.reminderList} ${isPaused ? styles.reminderListPaused : ''}`}>
            {settings.reminders.map((reminder) => (
              <ReminderRow
                key={reminder.id}
                reminder={reminder}
                language={language}
                state={state}
                paused={isPaused}
              />
            ))}
          </ul>

          <form className={styles.addForm} onSubmit={addReminder}>
            <h3>{copy.addTitle}</h3>
            <label className={styles.field}>
              <span>{copy.nameLabel}</span>
              <input
                type="text"
                maxLength={120}
                placeholder={copy.namePlaceholder}
                value={draftLabel}
                onChange={(event) => setDraftLabel(event.target.value)}
              />
            </label>
            <div className={styles.addRow}>
              <label className={styles.field}>
                <span>{copy.intervalLabel}</span>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  inputMode="numeric"
                  value={draftMinutes}
                  onChange={(event) => setDraftMinutes(event.target.value)}
                />
              </label>
              <button type="submit" className={styles.ghost} disabled={!draftLabel.trim()}>
                <Plus size={16} aria-hidden="true" />
                {copy.addButton}
              </button>
            </div>
          </form>
        </section>
      </div>

      <section className={styles.panel} aria-labelledby="comfort-heading">
        <div className={styles.panelHead}>
          <div>
            <h2 id="comfort-heading">{copy.soundTitle}</h2>
            <p>{copy.soundHint}</p>
          </div>
        </div>
        <div className={styles.comfortRow}>
          <label className={styles.switchRow}>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(event) => state.setSoundEnabled(event.target.checked)}
            />
            {settings.soundEnabled ? (
              <Volume2 size={18} aria-hidden="true" />
            ) : (
              <VolumeX size={18} aria-hidden="true" />
            )}
            <span>{settings.soundEnabled ? copy.soundOn : copy.soundOff}</span>
          </label>

          <button
            type="button"
            className={styles.ghost}
            onClick={() => {
              void state.enableNotifications()
            }}
            disabled={!state.notificationsSupported || state.notificationsOn || state.notificationsDenied}
          >
            {state.notificationsOn ? (
              <Bell size={16} aria-hidden="true" />
            ) : (
              <BellOff size={16} aria-hidden="true" />
            )}
            {!state.notificationsSupported
              ? copy.notifyUnsupported
              : state.notificationsOn
                ? copy.notifyOn
                : state.notificationsDenied
                  ? blockedLabel
                  : copy.notifyOff}
          </button>
        </div>
        <p className={styles.footerNote}>{copy.footerNote}</p>
      </section>
    </section>
  )
}

function ReminderRow({
  reminder,
  language,
  state,
  paused,
}: {
  reminder: Reminder
  language: Language
  state: RemindersController
  paused: boolean
}) {
  const copy = remindersCopy(language)
  const [feedback, setFeedback] = useState('')
  const minutesLeft = Math.max(0, Math.ceil((reminder.nextAt - state.now) / 60_000))

  function flash(message: string) {
    setFeedback(message)
    window.setTimeout(() => setFeedback(''), 2000)
  }

  return (
    <li className={`${styles.reminderRow} ${reminder.enabled ? '' : styles.reminderRowOff}`}>
      <div className={styles.reminderTop}>
        <label className={styles.reminderToggle}>
          <input
            type="checkbox"
            checked={reminder.enabled}
            onChange={() => state.toggleReminder(reminder.id)}
          />
          <ReminderIcon kind={reminder.kind} />
          <span>{reminderLabel(reminder, language)}</span>
        </label>
        <span className={styles.every}>
          {copy.everyMinutes(reminder.intervalMinutes)}
          {reminder.enabled && !paused
            ? ` · ${minutesLeft <= 0 ? 'due now' : `${copy.nextIn} ${minutesLeft} ${copy.minutesShort}`}`
            : ''}
        </span>
      </div>

      {reminder.enabled && !paused ? (
        <div className={styles.reminderActions}>
          <button
            type="button"
            className={styles.chip}
            onClick={() => {
              state.snooze(reminder.id, 5)
              flash(`${copy.nextIn} 5 ${copy.minutesShort}`)
            }}
          >
            {copy.snooze5}
          </button>
          <button
            type="button"
            className={styles.chip}
            onClick={() => {
              state.snooze(reminder.id, 10)
              flash(`${copy.nextIn} 10 ${copy.minutesShort}`)
            }}
          >
            {copy.snooze10}
          </button>
          <button
            type="button"
            className={styles.chip}
            onClick={() => {
              state.didIt(reminder.id)
              flash(`${copy.nextIn} ${reminder.intervalMinutes} ${copy.minutesShort}`)
            }}
          >
            <Check size={14} aria-hidden="true" />
            {copy.didIt}
          </button>
          {feedback ? (
            <span className={styles.every} role="status">
              {feedback}
            </span>
          ) : null}
          {reminder.kind ? null : (
            <button
              type="button"
              className={styles.deleteButton}
              aria-label={`${copy.delete} ${reminderLabel(reminder, language)}`}
              onClick={() => state.deleteReminder(reminder.id)}
            >
              <Trash size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      ) : reminder.kind ? null : (
        <div className={styles.reminderActions}>
          <button
            type="button"
            className={styles.deleteButton}
            aria-label={`${copy.delete} ${reminderLabel(reminder, language)}`}
            onClick={() => state.deleteReminder(reminder.id)}
          >
            <Trash size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </li>
  )
}

export function ReminderToast({
  language,
  state,
}: {
  language: Language
  state: RemindersController
}) {
  const copy = remindersCopy(language)
  if (state.dueReminders.length === 0) return null

  return (
    <aside className={styles.toast} role="status" aria-live="polite" aria-label={copy.dueTitle}>
      <div className={styles.toastHead}>
        <Bell size={20} aria-hidden="true" />
        <div>
          <strong>{copy.dueTitle}</strong>
          <p>{copy.dueHint}</p>
        </div>
        <button
          type="button"
          className={styles.toastClose}
          aria-label="Close reminders"
          onClick={state.dismissAllDue}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <ul className={styles.toastList}>
        {state.dueReminders.map((reminder) => (
          <li key={reminder.id} className={styles.toastItem}>
            <span className={styles.toastLabel}>
              <ReminderIcon kind={reminder.kind} />
              {reminderLabel(reminder, language)}
            </span>
            <div className={styles.toastActions}>
              <button type="button" className={styles.chip} onClick={() => state.snooze(reminder.id, 5)}>
                {copy.snooze5}
              </button>
              <button type="button" className={styles.chip} onClick={() => state.snooze(reminder.id, 10)}>
                {copy.snooze10}
              </button>
              <button type="button" className={styles.chip} onClick={() => state.didIt(reminder.id)}>
                <Check size={14} aria-hidden="true" />
                {copy.didIt}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  )
}
