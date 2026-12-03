import { useEffect, useRef, useState } from 'react'
import type { Language } from '../types'

export const REMINDER_STORAGE_KEY = 'hakbang.reminders.v1'

export type PomodoroPresetId = 'gentle' | 'classic' | 'deep' | 'custom'
export type PomodoroPhase = 'focus' | 'break'
export type DefaultReminderKind = 'water' | 'eyes' | 'stretch' | 'meal'

export interface PomodoroPreset {
  id: Exclude<PomodoroPresetId, 'custom'>
  workMinutes: number
  breakMinutes: number
}

export const POMODORO_PRESETS: readonly PomodoroPreset[] = [
  { id: 'gentle', workMinutes: 15, breakMinutes: 3 },
  { id: 'classic', workMinutes: 25, breakMinutes: 5 },
  { id: 'deep', workMinutes: 50, breakMinutes: 10 },
]

export interface PomodoroSettings {
  presetId: PomodoroPresetId
  customWorkMinutes: number
  customBreakMinutes: number
}

export interface Reminder {
  id: string
  /** Present for the built-in body-care presets. */
  kind?: DefaultReminderKind
  label: string
  intervalMinutes: number
  enabled: boolean
  /** Epoch milliseconds for the next gentle nudge. */
  nextAt: number
}

export interface ReminderSettings {
  version: 1
  pomodoro: PomodoroSettings
  reminders: Reminder[]
  paused: boolean
  soundEnabled: boolean
}

export interface PomodoroRuntime {
  phase: PomodoroPhase
  running: boolean
  remainingSeconds: number
  totalSeconds: number
}

export const DEFAULT_REMINDER_LABELS: Record<DefaultReminderKind, Record<Language, string>> = {
  water: {
    en: 'Drink some water',
    fil: 'Uminom ng tubig',
    tl: 'Uminom ka ng tubig',
  },
  eyes: {
    en: 'Rest your eyes (20-20-20)',
    fil: 'Pahinga ang mata (20-20-20)',
    tl: 'Ipahinga ang mata (20-20-20)',
  },
  stretch: {
    en: 'Stretch, unclench jaw & shoulders',
    fil: 'Mag-unat, bitawan ang panga at balikat',
    tl: 'Mag-unat, bitawan ang panga at balikat',
  },
  meal: {
    en: 'Meal or snack check-in',
    fil: 'Tsek-in ang pagkain o meryenda',
    tl: 'Check-in sa pagkain o meryenda',
  },
}

const DEFAULT_REMINDER_KINDS: readonly DefaultReminderKind[] = ['water', 'eyes', 'stretch', 'meal']

function isDefaultKind(value: unknown): value is DefaultReminderKind {
  return typeof value === 'string' && DEFAULT_REMINDER_KINDS.includes(value as DefaultReminderKind)
}

export function clampMinutes(value: number, min = 1, max = 180): number {
  const rounded = Number.isFinite(value) ? Math.round(value) : min
  return Math.min(max, Math.max(min, rounded))
}

export function defaultReminders(now = Date.now()): Reminder[] {
  return [
    { id: 'default-water', kind: 'water', label: DEFAULT_REMINDER_LABELS.water.en, intervalMinutes: 30, enabled: true, nextAt: now + 30 * 60_000 },
    { id: 'default-eyes', kind: 'eyes', label: DEFAULT_REMINDER_LABELS.eyes.en, intervalMinutes: 20, enabled: true, nextAt: now + 20 * 60_000 },
    { id: 'default-stretch', kind: 'stretch', label: DEFAULT_REMINDER_LABELS.stretch.en, intervalMinutes: 45, enabled: true, nextAt: now + 45 * 60_000 },
    { id: 'default-meal', kind: 'meal', label: DEFAULT_REMINDER_LABELS.meal.en, intervalMinutes: 120, enabled: false, nextAt: now + 120 * 60_000 },
  ]
}

export function reminderLabel(reminder: Reminder, language: Language): string {
  return reminder.kind ? DEFAULT_REMINDER_LABELS[reminder.kind][language] : reminder.label
}

export function resolvePomodoroPreset(pomodoro: PomodoroSettings): { workMinutes: number; breakMinutes: number } {
  if (pomodoro.presetId === 'custom') {
    return {
      workMinutes: clampMinutes(pomodoro.customWorkMinutes, 1, 180),
      breakMinutes: clampMinutes(pomodoro.customBreakMinutes, 1, 60),
    }
  }
  const preset = POMODORO_PRESETS.find((item) => item.id === pomodoro.presetId)
  return preset
    ? { workMinutes: preset.workMinutes, breakMinutes: preset.breakMinutes }
    : { workMinutes: 15, breakMinutes: 3 }
}

export function defaultReminderSettings(now = Date.now()): ReminderSettings {
  return {
    version: 1,
    pomodoro: { presetId: 'gentle', customWorkMinutes: 20, customBreakMinutes: 5 },
    reminders: defaultReminders(now),
    paused: false,
    soundEnabled: false,
  }
}

function normaliseReminder(value: unknown, now: number): Reminder | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Partial<Reminder>
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null
  const intervalMinutes = clampMinutes(
    typeof raw.intervalMinutes === 'number' ? raw.intervalMinutes : 30,
    1,
    1440,
  )
  const kind = isDefaultKind(raw.kind) ? raw.kind : undefined
  const label =
    typeof raw.label === 'string' && raw.label.trim().length > 0
      ? raw.label.trim().slice(0, 120)
      : kind
        ? DEFAULT_REMINDER_LABELS[kind].en
        : 'Reminder'
  const nextAt =
    typeof raw.nextAt === 'number' && Number.isFinite(raw.nextAt) && raw.nextAt > now
      ? raw.nextAt
      : now + intervalMinutes * 60_000
  return { id: raw.id, kind, label, intervalMinutes, enabled: raw.enabled !== false, nextAt }
}

function normaliseSettings(value: unknown, now: number): ReminderSettings {
  if (!value || typeof value !== 'object') return defaultReminderSettings(now)
  const raw = value as Partial<ReminderSettings>
  if (raw.version !== 1) return defaultReminderSettings(now)

  const pomodoro = raw.pomodoro as Partial<PomodoroSettings> | undefined
  const requestedPreset = pomodoro?.presetId
  const presetId: PomodoroPresetId =
    requestedPreset === 'custom' ||
    POMODORO_PRESETS.some((preset) => preset.id === requestedPreset)
      ? (requestedPreset as PomodoroPresetId)
      : 'gentle'

  return {
    version: 1,
    pomodoro: {
      presetId,
      customWorkMinutes: clampMinutes(
        typeof pomodoro?.customWorkMinutes === 'number' ? pomodoro.customWorkMinutes : 20,
        1,
        180,
      ),
      customBreakMinutes: clampMinutes(
        typeof pomodoro?.customBreakMinutes === 'number' ? pomodoro.customBreakMinutes : 5,
        1,
        60,
      ),
    },
    reminders: Array.isArray(raw.reminders)
      ? raw.reminders
          .map((reminder) => normaliseReminder(reminder, now))
          .filter((reminder): reminder is Reminder => reminder !== null)
      : defaultReminders(now),
    paused: raw.paused === true,
    soundEnabled: raw.soundEnabled === true,
  }
}

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function loadReminderSettings(storage?: Storage | null, now = Date.now()): ReminderSettings {
  const store = resolveStorage(storage)
  if (!store) return defaultReminderSettings(now)
  try {
    const raw = store.getItem(REMINDER_STORAGE_KEY)
    if (!raw) return defaultReminderSettings(now)
    return normaliseSettings(JSON.parse(raw), now)
  } catch {
    return defaultReminderSettings(now)
  }
}

export function saveReminderSettings(settings: ReminderSettings, storage?: Storage | null): void {
  const store = resolveStorage(storage)
  if (!store) return
  try {
    store.setItem(REMINDER_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // A full or blocked storage should never interrupt a study session.
  }
}

export function initialPomodoro(pomodoro: PomodoroSettings): PomodoroRuntime {
  const { workMinutes } = resolvePomodoroPreset(pomodoro)
  const totalSeconds = workMinutes * 60
  return { phase: 'focus', running: false, remainingSeconds: totalSeconds, totalSeconds }
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function getDueReminders(
  reminders: readonly Reminder[],
  paused: boolean,
  now = Date.now(),
): Reminder[] {
  if (paused) return []
  return reminders
    .filter((reminder) => reminder.enabled && reminder.nextAt <= now)
    .sort((a, b) => a.nextAt - b.nextAt)
}

/** One soft sine tone. Silent outside a browser so tests can import this file safely. */
export function playChime(): void {
  if (typeof window === 'undefined') return
  const AudioContextClass =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextClass) return
  try {
    const context = new AudioContextClass()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = 528
    gain.gain.setValueAtTime(0.0001, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.05, context.currentTime + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.7)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 0.75)
    oscillator.onended = () => {
      void context.close()
    }
  } catch {
    // Audio is a nice-to-have; never break the timer when it is blocked.
  }
}

export interface RemindersCopy {
  title: string
  subtitle: string
  pomodoroTitle: string
  pomodoroHint: string
  focus: string
  break: string
  start: string
  pause: string
  resume: string
  reset: string
  skipPhase: string
  workMinutes: string
  breakMinutes: string
  minutesShort: string
  presets: Record<PomodoroPresetId, string>
  remindersTitle: string
  remindersHint: string
  pauseAll: string
  pausedNote: string
  addTitle: string
  nameLabel: string
  namePlaceholder: string
  intervalLabel: string
  addButton: string
  delete: string
  snooze5: string
  snooze10: string
  didIt: string
  skipForNow: string
  soundTitle: string
  soundHint: string
  soundOn: string
  soundOff: string
  notifyTitle: string
  notifyOn: string
  notifyOff: string
  notifyUnsupported: string
  dueTitle: string
  dueHint: string
  nextIn: string
  nothingDue: string
  on: string
  off: string
  footerNote: string
  everyMinutes: (minutes: number) => string
  defaultReminder: Record<DefaultReminderKind, string>
}

const COPY: Record<Language, RemindersCopy> = {
  en: {
    title: 'Reminders & gentle rhythm',
    subtitle: 'Small nudges for your body and your focus. No pressure, no streak to lose.',
    pomodoroTitle: 'Gentle Pomodoro',
    pomodoroHint: 'Work a little, rest a little. The timer is a suggestion, not a rule.',
    focus: 'Focus',
    break: 'Break',
    start: 'Start',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    skipPhase: 'Skip phase',
    workMinutes: 'Work',
    breakMinutes: 'Break',
    minutesShort: 'min',
    presets: { gentle: 'Gentle 15/3', classic: 'Classic 25/5', deep: 'Deep 50/10', custom: 'Custom' },
    remindersTitle: 'Body-care reminders',
    remindersHint: 'Care prompts, not deadlines. Snooze or skip whenever you need.',
    pauseAll: 'Pause all reminders',
    pausedNote: 'Reminders are paused. That is allowed.',
    addTitle: 'Add your own',
    nameLabel: 'Reminder name',
    namePlaceholder: 'e.g. Take meds, stand up',
    intervalLabel: 'Every (minutes)',
    addButton: 'Add reminder',
    delete: 'Delete',
    snooze5: 'Snooze 5 min',
    snooze10: 'Snooze 10 min',
    didIt: 'Did it',
    skipForNow: 'Skip for now',
    soundTitle: 'Soft chime',
    soundHint: 'A quiet sine tone at phase changes and reminders. Off by default.',
    soundOn: 'Chime on',
    soundOff: 'Chime off',
    notifyTitle: 'Gentle browser notifications',
    notifyOn: 'Notifications on',
    notifyOff: 'Enable notifications',
    notifyUnsupported: 'Notifications are not available in this browser.',
    dueTitle: 'A gentle reminder',
    dueHint: 'You can snooze, skip, or close this.',
    nextIn: 'Next in',
    nothingDue: 'Nothing is due right now.',
    on: 'On',
    off: 'Off',
    footerNote: 'Saved on this device only. No coursework text is stored.',
    everyMinutes: (minutes) => `Every ${minutes} min`,
    defaultReminder: {
      water: DEFAULT_REMINDER_LABELS.water.en,
      eyes: DEFAULT_REMINDER_LABELS.eyes.en,
      stretch: DEFAULT_REMINDER_LABELS.stretch.en,
      meal: DEFAULT_REMINDER_LABELS.meal.en,
    },
  },
  fil: {
    title: 'Mga paalala at banayad na ritmo',
    subtitle: 'Maliliit na paalala para sa katawan at isip. Walang pilitan, walang streak na mawawala.',
    pomodoroTitle: 'Banayad na Pomodoro',
    pomodoroHint: 'Magtrabaho nang kaunti, magpahinga nang kaunti. Mungkahi lang ang timer, hindi utos.',
    focus: 'Pokus',
    break: 'Pahinga',
    start: 'Simulan',
    pause: 'I-pause',
    resume: 'Ituloy',
    reset: 'I-reset',
    skipPhase: 'Laktawan ang bahagi',
    workMinutes: 'Trabaho',
    breakMinutes: 'Pahinga',
    minutesShort: 'min',
    presets: { gentle: 'Banayad 15/3', classic: 'Klasiko 25/5', deep: 'Malalim 50/10', custom: 'Sarili' },
    remindersTitle: 'Mga paalala sa pangangalaga sa katawan',
    remindersHint: 'Paalala ito, hindi deadline. Mag-snooze o lumaktaw kung kailangan.',
    pauseAll: 'I-pause lahat ng paalala',
    pausedNote: 'Naka-pause ang mga paalala. Okay lang iyon.',
    addTitle: 'Magdagdag ng sarili',
    nameLabel: 'Pangalan ng paalala',
    namePlaceholder: 'hal. Uminom ng gamot, tumayo',
    intervalLabel: 'Tuwing (minuto)',
    addButton: 'Magdagdag',
    delete: 'Burahin',
    snooze5: 'Snooze 5 min',
    snooze10: 'Snooze 10 min',
    didIt: 'Nagawa ko',
    skipForNow: 'Laktawan muna',
    soundTitle: 'Mahinang tunog',
    soundHint: 'Tahimik na tunog sa pagbabago ng bahagi at paalala. Patay sa simula.',
    soundOn: 'Tunog bukas',
    soundOff: 'Tunog patay',
    notifyTitle: 'Banayad na notification sa browser',
    notifyOn: 'Bukas ang notification',
    notifyOff: 'I-enable ang notification',
    notifyUnsupported: 'Walang notification sa browser na ito.',
    dueTitle: 'Isang banayad na paalala',
    dueHint: 'Maaari kang mag-snooze, lumaktaw, o isara ito.',
    nextIn: 'Susunod sa',
    nothingDue: 'Wala pang due ngayon.',
    on: 'Bukas',
    off: 'Patay',
    footerNote: 'Naka-save lamang sa device na ito. Walang teksto ng aralin ang naka-save.',
    everyMinutes: (minutes) => `Tuwing ${minutes} min`,
    defaultReminder: {
      water: DEFAULT_REMINDER_LABELS.water.fil,
      eyes: DEFAULT_REMINDER_LABELS.eyes.fil,
      stretch: DEFAULT_REMINDER_LABELS.stretch.fil,
      meal: DEFAULT_REMINDER_LABELS.meal.fil,
    },
  },
  tl: {
    title: 'Mga paalala at banayad na ritmo',
    subtitle: 'Maliliit na paalala para sa katawan at isip. Walang pilitan, walang streak na mawawala.',
    pomodoroTitle: 'Banayad na Pomodoro',
    pomodoroHint: 'Magtrabaho nang kaunti, magpahinga nang kaunti. Mungkahi lang ang timer, hindi utos.',
    focus: 'Pokus',
    break: 'Pahinga',
    start: 'Simulan',
    pause: 'I-pause',
    resume: 'Ituloy',
    reset: 'I-reset',
    skipPhase: 'Laktawan ang bahagi',
    workMinutes: 'Gawain',
    breakMinutes: 'Pahinga',
    minutesShort: 'min',
    presets: { gentle: 'Banayad 15/3', classic: 'Klasiko 25/5', deep: 'Malalim 50/10', custom: 'Sarili' },
    remindersTitle: 'Mga paalala sa alaga ng katawan',
    remindersHint: 'Alaala lang ito, hindi deadline. Mag-snooze o laktawan kung kailangan.',
    pauseAll: 'I-pause lahat ng paalala',
    pausedNote: 'Naka-pause ang mga paalala. Okay lang iyon.',
    addTitle: 'Magdagdag ng sarili',
    nameLabel: 'Pangalan ng paalala',
    namePlaceholder: 'hal. Uminom ng gamot, tumayo',
    intervalLabel: 'Tuwing (minuto)',
    addButton: 'Idagdag',
    delete: 'Burahin',
    snooze5: 'Snooze 5 min',
    snooze10: 'Snooze 10 min',
    didIt: 'Nagawa ko',
    skipForNow: 'Laktawan muna',
    soundTitle: 'Mahinang tunog',
    soundHint: 'Tahimik na tunog kapag nagpalit ng bahagi o may paalala. Patay sa simula.',
    soundOn: 'Tunog bukas',
    soundOff: 'Tunog patay',
    notifyTitle: 'Banayad na notification sa browser',
    notifyOn: 'Bukas ang notification',
    notifyOff: 'I-enable ang notification',
    notifyUnsupported: 'Walang notification sa browser na ito.',
    dueTitle: 'Isang banayad na paalala',
    dueHint: 'Maaari kang mag-snooze, laktawan, o isara ito.',
    nextIn: 'Susunod sa',
    nothingDue: 'Wala pang due ngayon.',
    on: 'Bukas',
    off: 'Patay',
    footerNote: 'Naka-save lang sa device na ito. Walang teksto ng gawain ang naka-save.',
    everyMinutes: (minutes) => `Tuwing ${minutes} min`,
    defaultReminder: {
      water: DEFAULT_REMINDER_LABELS.water.tl,
      eyes: DEFAULT_REMINDER_LABELS.eyes.tl,
      stretch: DEFAULT_REMINDER_LABELS.stretch.tl,
      meal: DEFAULT_REMINDER_LABELS.meal.tl,
    },
  },
}

export function remindersCopy(language: Language): RemindersCopy {
  return COPY[language]
}

export interface UseRemindersOptions {
  /** Called once for every completed focus minute, with the minute number. */
  onFocusMinute?: (minute: number) => void
  /** Active UI language for browser notifications. */
  language?: Language
}

export interface RemindersController {
  settings: ReminderSettings
  preset: { workMinutes: number; breakMinutes: number }
  pomodoro: PomodoroRuntime
  now: number
  dueReminders: Reminder[]
  notificationsSupported: boolean
  notificationsOn: boolean
  notificationsDenied: boolean
  setPreset: (presetId: PomodoroPresetId) => void
  setCustomMinutes: (workMinutes: number, breakMinutes: number) => void
  start: () => void
  pause: () => void
  reset: () => void
  skipPhase: () => void
  snooze: (id: string, minutes: number) => void
  didIt: (id: string) => void
  skipForNow: (id: string) => void
  dismissAllDue: () => void
  toggleReminder: (id: string) => void
  addReminder: (label: string, intervalMinutes: number) => void
  deleteReminder: (id: string) => void
  setPausedAll: (paused: boolean) => void
  setSoundEnabled: (enabled: boolean) => void
  enableNotifications: () => Promise<NotificationPermission | 'unsupported'>
}

export function useReminders({ onFocusMinute, language = 'en' }: UseRemindersOptions = {}): RemindersController {
  const [settings, setSettings] = useState<ReminderSettings>(() => loadReminderSettings())
  const [pomodoro, setPomodoro] = useState<PomodoroRuntime>(() => initialPomodoro(settings.pomodoro))
  const [now, setNow] = useState(() => Date.now())
  const [notificationsOn, setNotificationsOn] = useState(
    () => typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted',
  )
  const [notificationsDenied, setNotificationsDenied] = useState(
    () => typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'denied',
  )
  const preset = resolvePomodoroPreset(settings.pomodoro)

  const onFocusMinuteRef = useRef(onFocusMinute)
  const languageRef = useRef(language)
  const lastFocusMinute = useRef(0)
  const lastPomodoroTickRef = useRef<number>(0)
  const previousDueIds = useRef<Set<string>>(new Set())
  const previousPhase = useRef<PomodoroPhase>(pomodoro.phase)

  useEffect(() => {
    onFocusMinuteRef.current = onFocusMinute
  }, [onFocusMinute])

  useEffect(() => {
    languageRef.current = language
  }, [language])

  useEffect(() => {
    saveReminderSettings(settings)
  }, [settings])

  // Check due reminders every 15s (not 1s) when idle to avoid re-rendering the whole app every second.
  useEffect(() => {
    if (settings.paused && !pomodoro.running) return
    const intervalMs = pomodoro.running ? 1000 : 15_000
    const timer = globalThis.setInterval(() => setNow(Date.now()), intervalMs)
    return () => globalThis.clearInterval(timer)
  }, [settings.paused, pomodoro.running])

  useEffect(() => {
    if (!pomodoro.running) return
    lastPomodoroTickRef.current = Date.now()
    const timer = globalThis.setInterval(() => {
      const tickNow = Date.now()
      const deltaSeconds = Math.max(1, Math.floor((tickNow - lastPomodoroTickRef.current) / 1000))
      lastPomodoroTickRef.current += deltaSeconds * 1000
      setPomodoro((previous) => {
        if (!previous.running) return previous
        const remainingSeconds = previous.remainingSeconds - deltaSeconds
        if (remainingSeconds > 0) return { ...previous, remainingSeconds }
        const phase: PomodoroPhase = previous.phase === 'focus' ? 'break' : 'focus'
        const totalSeconds = (phase === 'focus' ? preset.workMinutes : preset.breakMinutes) * 60
        return { phase, running: false, remainingSeconds: totalSeconds, totalSeconds }
      })
    }, 1000)
    return () => globalThis.clearInterval(timer)
  }, [pomodoro.running, preset.workMinutes, preset.breakMinutes])

  // A new focus block restarts the per-minute callback, including after a reset or skip.
  useEffect(() => {
    if (pomodoro.phase === 'focus' && pomodoro.remainingSeconds === pomodoro.totalSeconds) {
      lastFocusMinute.current = 0
    }
  }, [pomodoro.phase, pomodoro.remainingSeconds, pomodoro.totalSeconds])

  useEffect(() => {
    if (!pomodoro.running || pomodoro.phase !== 'focus') return
    const elapsed = pomodoro.totalSeconds - pomodoro.remainingSeconds
    const minute = Math.floor(elapsed / 60)
    if (minute <= lastFocusMinute.current) return
    const gained = minute - lastFocusMinute.current
    lastFocusMinute.current = minute
    for (let i = 0; i < gained; i += 1) {
      onFocusMinuteRef.current?.(minute)
    }
  }, [pomodoro.running, pomodoro.phase, pomodoro.remainingSeconds, pomodoro.totalSeconds])

  useEffect(() => {
    if (previousPhase.current === pomodoro.phase) return
    previousPhase.current = pomodoro.phase
    if (settings.soundEnabled) playChime()
  }, [pomodoro.phase, settings.soundEnabled])

  const dueReminders = getDueReminders(settings.reminders, settings.paused, now)

  useEffect(() => {
    const currentIds = new Set(dueReminders.map((reminder) => reminder.id))
    const fresh = dueReminders.filter((reminder) => !previousDueIds.current.has(reminder.id))
    previousDueIds.current = currentIds
    if (fresh.length === 0) return

    if (settings.soundEnabled) playChime()
    if (notificationsOn && typeof Notification !== 'undefined') {
      for (const reminder of fresh) {
        try {
          new Notification(reminderLabel(reminder, languageRef.current), { silent: true })
        } catch {
          // Some browsers block constructors outside a user gesture. That is fine.
        }
      }
    }
  }, [dueReminders, settings.soundEnabled, notificationsOn])

  function setPreset(presetId: PomodoroPresetId) {
    const nextSettings: ReminderSettings = {
      ...settings,
      pomodoro: { ...settings.pomodoro, presetId },
    }
    setSettings(nextSettings)
    setPomodoro(initialPomodoro(nextSettings.pomodoro))
  }

  function setCustomMinutes(workMinutes: number, breakMinutes: number) {
    const nextSettings: ReminderSettings = {
      ...settings,
      pomodoro: {
        presetId: 'custom',
        customWorkMinutes: clampMinutes(workMinutes, 1, 180),
        customBreakMinutes: clampMinutes(breakMinutes, 1, 60),
      },
    }
    setSettings(nextSettings)
    setPomodoro(initialPomodoro(nextSettings.pomodoro))
  }

  function start() {
    setPomodoro((previous) => ({ ...previous, running: true }))
  }

  function pause() {
    setPomodoro((previous) => ({ ...previous, running: false }))
  }

  function reset() {
    setPomodoro(initialPomodoro(settings.pomodoro))
  }

  function skipPhase() {
    setPomodoro((previous) => {
      const phase: PomodoroPhase = previous.phase === 'focus' ? 'break' : 'focus'
      const totalSeconds = (phase === 'focus' ? preset.workMinutes : preset.breakMinutes) * 60
      return { phase, running: previous.running, remainingSeconds: totalSeconds, totalSeconds }
    })
  }

  function updateReminder(id: string, patch: Partial<Reminder>) {
    setSettings((previous) => ({
      ...previous,
      reminders: previous.reminders.map((reminder) =>
        reminder.id === id ? { ...reminder, ...patch, id: reminder.id } : reminder,
      ),
    }))
  }

  function snooze(id: string, minutes: number) {
    const target = Date.now() + clampMinutes(minutes, 1, 120) * 60_000
    updateReminder(id, { nextAt: target })
    setNow(Date.now())
  }

  function didIt(id: string) {
    const reminder = settings.reminders.find((item) => item.id === id)
    if (!reminder) return
    updateReminder(id, { nextAt: Date.now() + reminder.intervalMinutes * 60_000 })
    setNow(Date.now())
  }

  function skipForNow(id: string) {
    didIt(id)
  }

  function dismissAllDue() {
    const dismissAt = Date.now()
    const dueIds = new Set(dueReminders.map((item) => item.id))
    if (dueIds.size === 0) return
    setSettings((previous) => ({
      ...previous,
      reminders: previous.reminders.map((reminder) =>
        dueIds.has(reminder.id)
          ? { ...reminder, nextAt: dismissAt + reminder.intervalMinutes * 60_000 }
          : reminder,
      ),
    }))
    setNow(dismissAt)
  }

  function toggleReminder(id: string) {
    const reminder = settings.reminders.find((item) => item.id === id)
    if (!reminder) return
    const enabled = !reminder.enabled
    updateReminder(id, {
      enabled,
      nextAt: enabled ? Date.now() + reminder.intervalMinutes * 60_000 : reminder.nextAt,
    })
  }

  function addReminder(label: string, intervalMinutes: number) {
    const trimmed = label.trim().slice(0, 120)
    if (!trimmed) return
    const minutes = clampMinutes(intervalMinutes, 1, 1440)
    const reminder: Reminder = {
      id: `reminder-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      label: trimmed,
      intervalMinutes: minutes,
      enabled: true,
      nextAt: Date.now() + minutes * 60_000,
    }
    setSettings((previous) => ({ ...previous, reminders: [...previous.reminders, reminder] }))
  }

  function deleteReminder(id: string) {
    setSettings((previous) => ({
      ...previous,
      reminders: previous.reminders.filter((reminder) => reminder.id !== id),
    }))
  }

  function setPausedAll(paused: boolean) {
    const resumeAt = Date.now()
    setSettings((previous) => ({
      ...previous,
      paused,
      reminders:
        paused || !previous.paused
          ? previous.reminders
          : previous.reminders.map((reminder) =>
              reminder.enabled && reminder.nextAt <= resumeAt
                ? { ...reminder, nextAt: resumeAt + 60_000 }
                : reminder,
            ),
    }))
  }

  function setSoundEnabled(enabled: boolean) {
    setSettings((previous) => ({ ...previous, soundEnabled: enabled }))
  }

  async function enableNotifications(): Promise<NotificationPermission | 'unsupported'> {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
    try {
      const permission = await Notification.requestPermission()
      setNotificationsOn(permission === 'granted')
      setNotificationsDenied(permission === 'denied')
      return permission
    } catch {
      return 'denied'
    }
  }

  return {
    settings,
    preset,
    pomodoro,
    now,
    dueReminders,
    notificationsSupported: typeof window !== 'undefined' && 'Notification' in window,
    notificationsOn,
    notificationsDenied,
    setPreset,
    setCustomMinutes,
    start,
    pause,
    reset,
    skipPhase,
    snooze,
    didIt,
    skipForNow,
    dismissAllDue,
    toggleReminder,
    addReminder,
    deleteReminder,
    setPausedAll,
    setSoundEnabled,
    enableNotifications,
  }
}
