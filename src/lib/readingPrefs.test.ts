import { describe, expect, it } from 'vitest'
import {
  DEFAULT_READING_PREFS,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  READING_PREFS_LABELS,
  READING_PREFS_STORAGE_KEY,
  READER_FONT_STACKS,
  applyReadingPrefs,
  loadReadingPrefs,
  parseReadingPrefs,
  readingPrefsLabels,
  readingPrefsStyle,
  saveReadingPrefs,
  stepFontScale,
  type ReadingPrefs,
  type ReadingPrefsTarget,
} from './readingPrefs'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial))
  return {
    get length() {
      return values.size
    },
    clear() {
      values.clear()
    },
    getItem(key: string) {
      return values.get(key) ?? null
    },
    key(index: number) {
      return [...values.keys()][index] ?? null
    },
    removeItem(key: string) {
      values.delete(key)
    },
    setItem(key: string, value: string) {
      values.set(key, value)
    },
  }
}

describe('parseReadingPrefs', () => {
  it('returns defaults for missing or non-object values', () => {
    expect(parseReadingPrefs(null)).toEqual(DEFAULT_READING_PREFS)
    expect(parseReadingPrefs('large')).toEqual(DEFAULT_READING_PREFS)
    expect(parseReadingPrefs([])).toEqual(DEFAULT_READING_PREFS)
  })

  it('clamps unsafe font scale and spacing values', () => {
    const prefs = parseReadingPrefs({ fontScale: 99, lineSpacing: 0.2 })

    expect(prefs.fontScale).toBe(MAX_FONT_SCALE)
    expect(prefs.lineSpacing).toBe(1.2)
  })

  it('rejects unknown fonts, contrasts, and non-boolean motion', () => {
    const prefs = parseReadingPrefs({ font: 'party', contrast: 'neon', reduceMotion: 'yes' })

    expect(prefs.font).toBe('default')
    expect(prefs.contrast).toBe('standard')
    expect(prefs.reduceMotion).toBe(false)
  })

  it('keeps valid saved values', () => {
    const saved = { fontScale: 1.3, lineSpacing: 2, font: 'dyslexic', contrast: 'calm', reduceMotion: true }

    expect(parseReadingPrefs(saved)).toEqual(saved)
  })
})

describe('reading prefs storage', () => {
  it('round-trips through localStorage under hakbang.readingPrefs.v1', () => {
    const storage = memoryStorage()
    const prefs: ReadingPrefs = { ...DEFAULT_READING_PREFS, fontScale: 1.15, reduceMotion: true }

    expect(saveReadingPrefs(prefs, storage)).toBe(true)
    expect(storage.getItem(READING_PREFS_STORAGE_KEY)).toContain('"fontScale":1.15')
    expect(loadReadingPrefs(storage)).toEqual(prefs)
  })

  it('falls back to defaults on corrupt JSON and missing storage', () => {
    expect(loadReadingPrefs(memoryStorage({ [READING_PREFS_STORAGE_KEY]: '{oops' }))).toEqual(DEFAULT_READING_PREFS)
    expect(loadReadingPrefs(null)).toEqual(DEFAULT_READING_PREFS)
  })

  it('reports a failed write instead of throwing', () => {
    const fullStorage = {
      ...memoryStorage(),
      setItem() {
        throw new Error('QuotaExceededError')
      },
    } as Storage

    expect(saveReadingPrefs(DEFAULT_READING_PREFS, fullStorage)).toBe(false)
  })
})

describe('applying reading prefs', () => {
  it('maps prefs to CSS variables and font stacks', () => {
    const style = readingPrefsStyle({ ...DEFAULT_READING_PREFS, fontScale: 1.3, font: 'calm' })

    expect(style['--reading-font-scale']).toBe('1.3')
    expect(style['--reading-line-height']).toBe('1.5')
    expect(style['--reading-font']).toBe(READER_FONT_STACKS.calm)
  })

  it('sets data attributes on the document root', () => {
    const values: Record<string, string> = {}
    const target: ReadingPrefsTarget = {
      style: { setProperty: (name, value) => void (values[name] = value) },
      dataset: {},
    }

    applyReadingPrefs({ ...DEFAULT_READING_PREFS, font: 'dyslexic', contrast: 'calm', reduceMotion: true }, target)

    expect(target.dataset.readingFont).toBe('dyslexic')
    expect(target.dataset.readingContrast).toBe('calm')
    expect(target.dataset.readingMotion).toBe('reduced')
    expect(values['--reading-font-scale']).toBe('1')
  })

  it('does nothing without a document (Node, SSR)', () => {
    expect(() => applyReadingPrefs(DEFAULT_READING_PREFS, null)).not.toThrow()
  })
})

describe('stepFontScale', () => {
  it('moves one preset at a time and clamps at both ends', () => {
    expect(stepFontScale(1, 1)).toBe(1.15)
    expect(stepFontScale(1.15, 1)).toBe(1.3)
    expect(stepFontScale(1.5, 1)).toBe(1.5)
    expect(stepFontScale(1.15, -1)).toBe(1)
    expect(stepFontScale(MIN_FONT_SCALE, -1)).toBe(1)
  })
})

describe('trilingual labels', () => {
  it('provides every label in English, Filipino, and Taglish', () => {
    for (const language of ['en', 'fil', 'tl'] as const) {
      const labels = readingPrefsLabels(language)
      expect(labels).toEqual(READING_PREFS_LABELS[language])
      for (const value of Object.values(labels)) expect(value.trim().length).toBeGreaterThan(0)
    }
  })

  it('uses distinct Filipino wording', () => {
    expect(readingPrefsLabels('fil').lineSpacing).not.toBe(readingPrefsLabels('en').lineSpacing)
    expect(readingPrefsLabels('tl').lineSpacing).toBe('Espasyo ng linya')
  })
})
