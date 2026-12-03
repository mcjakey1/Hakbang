import { describe, expect, it } from 'vitest'
import {
  DEFAULT_REMINDER_LABELS,
  POMODORO_PRESETS,
  REMINDER_STORAGE_KEY,
  defaultReminderSettings,
  defaultReminders,
  formatClock,
  getDueReminders,
  initialPomodoro,
  loadReminderSettings,
  playChime,
  reminderLabel,
  resolvePomodoroPreset,
  saveReminderSettings,
} from './reminders'
import type { Reminder, ReminderSettings } from './reminders'

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() {
      return values.size
    },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => {
      values.delete(key)
    },
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
}

const NOW = new Date('2026-12-03T09:00:00.000Z').getTime()

describe('reminder presets', () => {
  it('ships the four body-care defaults with the expected intervals and states', () => {
    const reminders = defaultReminders(NOW)
    const byKind = new Map(reminders.map((reminder) => [reminder.kind, reminder]))

    expect(reminders).toHaveLength(4)
    expect(byKind.get('water')).toMatchObject({ intervalMinutes: 30, enabled: true })
    expect(byKind.get('eyes')).toMatchObject({ intervalMinutes: 20, enabled: true })
    expect(byKind.get('stretch')).toMatchObject({ intervalMinutes: 45, enabled: true })
    expect(byKind.get('meal')).toMatchObject({ intervalMinutes: 120, enabled: false })
    expect(byKind.get('water')?.nextAt).toBe(NOW + 30 * 60_000)
  })

  it('labels built-in reminders in all three languages', () => {
    const water = defaultReminders(NOW)[0]
    expect(reminderLabel(water, 'en')).toBe('Drink some water')
    expect(reminderLabel(water, 'fil')).toBe(DEFAULT_REMINDER_LABELS.water.fil)
    expect(reminderLabel(water, 'tl')).toBe(DEFAULT_REMINDER_LABELS.water.tl)
  })

  it('ignores disabled reminders and everything while paused', () => {
    const reminders = defaultReminders(NOW)
    const overdue = reminders.map((reminder) => ({ ...reminder, nextAt: NOW - 1 }))

    expect(getDueReminders(overdue, false, NOW).map((reminder) => reminder.kind)).toEqual([
      'water',
      'eyes',
      'stretch',
    ])
    expect(getDueReminders(overdue, true, NOW)).toEqual([])
  })

  it('sorts due reminders by the oldest nudge first', () => {
    const reminders: Reminder[] = [
      { id: 'b', label: 'B', intervalMinutes: 10, enabled: true, nextAt: NOW - 1_000 },
      { id: 'a', label: 'A', intervalMinutes: 10, enabled: true, nextAt: NOW - 5_000 },
    ]
    expect(getDueReminders(reminders, false, NOW).map((reminder) => reminder.id)).toEqual(['a', 'b'])
  })
})

describe('gentle pomodoro', () => {
  it('knows the three presets', () => {
    expect(POMODORO_PRESETS.map((preset) => [preset.workMinutes, preset.breakMinutes])).toEqual([
      [15, 3],
      [25, 5],
      [50, 10],
    ])
  })

  it('resolves custom minutes inside safe bounds', () => {
    expect(
      resolvePomodoroPreset({ presetId: 'custom', customWorkMinutes: 0, customBreakMinutes: 999 }),
    ).toEqual({ workMinutes: 1, breakMinutes: 60 })
    expect(
      resolvePomodoroPreset({ presetId: 'custom', customWorkMinutes: 40, customBreakMinutes: 8 }),
    ).toEqual({ workMinutes: 40, breakMinutes: 8 })
  })

  it('starts paused on a focus block and formats a calm clock', () => {
    const runtime = initialPomodoro({ presetId: 'classic', customWorkMinutes: 20, customBreakMinutes: 5 })
    expect(runtime).toEqual({ phase: 'focus', running: false, remainingSeconds: 1500, totalSeconds: 1500 })
    expect(formatClock(runtime.remainingSeconds)).toBe('25:00')
    expect(formatClock(3)).toBe('00:03')
  })
})

describe('settings persistence', () => {
  it('round-trips settings under hakbang.reminders.v1', () => {
    const storage = memoryStorage()
    const settings = defaultReminderSettings(NOW)
    settings.soundEnabled = true
    settings.paused = true
    settings.pomodoro = { presetId: 'deep', customWorkMinutes: 35, customBreakMinutes: 7 }

    saveReminderSettings(settings, storage)

    expect(storage.getItem(REMINDER_STORAGE_KEY)).toContain('"soundEnabled":true')
    const loaded = loadReminderSettings(storage, NOW)
    expect(loaded.soundEnabled).toBe(true)
    expect(loaded.paused).toBe(true)
    expect(loaded.pomodoro).toEqual({ presetId: 'deep', customWorkMinutes: 35, customBreakMinutes: 7 })
    expect(loaded.reminders).toHaveLength(4)
  })

  it('keeps a deliberate empty reminder list', () => {
    const storage = memoryStorage()
    const settings: ReminderSettings = { ...defaultReminderSettings(NOW), reminders: [] }
    saveReminderSettings(settings, storage)
    expect(loadReminderSettings(storage, NOW).reminders).toEqual([])
  })

  it('clamps stale or tampered values instead of showing a pile of overdue banners', () => {
    const storage = memoryStorage()
    storage.setItem(
      REMINDER_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        pomodoro: { presetId: 'nonsense', customWorkMinutes: -5, customBreakMinutes: 0 },
        reminders: [
          {
            id: 'old',
            label: '  Old nudge  ',
            intervalMinutes: 0,
            enabled: true,
            nextAt: NOW - 60_000,
          },
        ],
        paused: 'yes',
        soundEnabled: 1,
      }),
    )

    const loaded = loadReminderSettings(storage, NOW)
    expect(loaded.pomodoro.presetId).toBe('gentle')
    expect(loaded.pomodoro.customWorkMinutes).toBe(1)
    expect(loaded.pomodoro.customBreakMinutes).toBe(1)
    expect(loaded.reminders[0]).toMatchObject({
      id: 'old',
      label: 'Old nudge',
      intervalMinutes: 1,
      enabled: true,
      nextAt: NOW + 60_000,
    })
    expect(loaded.paused).toBe(false)
    expect(loaded.soundEnabled).toBe(false)
  })

  it('falls back to defaults for corrupt JSON and missing storage', () => {
    const broken = memoryStorage()
    broken.setItem(REMINDER_STORAGE_KEY, '{not json')
    expect(loadReminderSettings(broken, NOW).reminders).toHaveLength(4)
    expect(loadReminderSettings(null, NOW).reminders).toHaveLength(4)
  })
})

describe('browser safety', () => {
  it('does not throw when no audio context exists', () => {
    expect(() => playChime()).not.toThrow()
  })
})
