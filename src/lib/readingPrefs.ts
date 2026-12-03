import type { Language } from '../types'

/**
 * Reading comfort preferences, ported from PR #1's NeuroLab reading settings.
 * Text size, spacing, font, contrast, and motion only — no coursework data.
 */

export type ReaderFont = 'default' | 'dyslexic' | 'calm'
export type ReaderContrast = 'standard' | 'calm'

export interface ReadingPrefs {
  /** Multiplier applied to the 16px base text size. */
  fontScale: number
  /** Body line height, e.g. 1.5 or 2. */
  lineSpacing: number
  font: ReaderFont
  contrast: ReaderContrast
  reduceMotion: boolean
}

export const READING_PREFS_STORAGE_KEY = 'hakbang.readingPrefs.v1'
export const MIN_FONT_SCALE = 0.9
export const MAX_FONT_SCALE = 1.6
export const MIN_LINE_SPACING = 1.2
export const MAX_LINE_SPACING = 2.4
export const FONT_SCALES = [1, 1.15, 1.3, 1.5] as const
export const LINE_SPACINGS = [1.5, 1.75, 2] as const

export const DEFAULT_READING_PREFS: ReadingPrefs = {
  fontScale: 1,
  lineSpacing: 1.5,
  font: 'default',
  contrast: 'standard',
  reduceMotion: false,
}

export const READER_FONT_STACKS: Record<ReaderFont, string> = {
  default: 'var(--font-body)',
  // Web-safe fallbacks only: no third-party font requests, no tracking.
  dyslexic: "'OpenDyslexic', 'Comic Sans MS', 'Trebuchet MS', Verdana, sans-serif",
  calm: "'Atkinson Hyperlegible', Verdana, 'Segoe UI', system-ui, sans-serif",
}

const VALID_FONTS: ReaderFont[] = ['default', 'dyslexic', 'calm']
const VALID_CONTRASTS: ReaderContrast[] = ['standard', 'calm']

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.round(Math.min(max, Math.max(min, value)) * 100) / 100
}

/** Accepts untrusted JSON from localStorage and always returns valid prefs. */
export function parseReadingPrefs(raw: unknown): ReadingPrefs {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...DEFAULT_READING_PREFS }
  const record = raw as Record<string, unknown>

  return {
    fontScale: clampNumber(record.fontScale, MIN_FONT_SCALE, MAX_FONT_SCALE, DEFAULT_READING_PREFS.fontScale),
    lineSpacing: clampNumber(
      record.lineSpacing,
      MIN_LINE_SPACING,
      MAX_LINE_SPACING,
      DEFAULT_READING_PREFS.lineSpacing,
    ),
    font: VALID_FONTS.includes(record.font as ReaderFont) ? (record.font as ReaderFont) : DEFAULT_READING_PREFS.font,
    contrast: VALID_CONTRASTS.includes(record.contrast as ReaderContrast)
      ? (record.contrast as ReaderContrast)
      : DEFAULT_READING_PREFS.contrast,
    reduceMotion: record.reduceMotion === true,
  }
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function loadReadingPrefs(storage: Storage | null = defaultStorage()): ReadingPrefs {
  if (!storage) return { ...DEFAULT_READING_PREFS }
  try {
    const raw = storage.getItem(READING_PREFS_STORAGE_KEY)
    return raw ? parseReadingPrefs(JSON.parse(raw) as unknown) : { ...DEFAULT_READING_PREFS }
  } catch {
    return { ...DEFAULT_READING_PREFS }
  }
}

export function saveReadingPrefs(prefs: ReadingPrefs, storage: Storage | null = defaultStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(READING_PREFS_STORAGE_KEY, JSON.stringify(prefs))
    return true
  } catch {
    return false
  }
}

/** CSS custom properties consumed by ReadingPrefsBar.module.css and app text. */
export function readingPrefsStyle(prefs: ReadingPrefs): Record<string, string> {
  return {
    '--reading-font-scale': String(prefs.fontScale),
    '--reading-line-height': String(prefs.lineSpacing),
    '--reading-font': READER_FONT_STACKS[prefs.font],
  }
}

export interface ReadingPrefsTarget {
  style: { setProperty(name: string, value: string): void }
  dataset: Record<string, string | undefined>
}

function defaultTarget(): ReadingPrefsTarget | null {
  return typeof document !== 'undefined' ? document.documentElement : null
}

/** Applies prefs to <html> so every screen inherits them without prop drilling. */
export function applyReadingPrefs(prefs: ReadingPrefs, target: ReadingPrefsTarget | null = defaultTarget()): void {
  if (!target) return
  for (const [property, value] of Object.entries(readingPrefsStyle(prefs))) {
    target.style.setProperty(property, value)
  }
  target.dataset.readingFont = prefs.font
  target.dataset.readingContrast = prefs.contrast
  target.dataset.readingMotion = prefs.reduceMotion ? 'reduced' : 'full'
  target.dataset.readingSpacing = spacingName(prefs.lineSpacing)
}

function spacingName(lineSpacing: number): 'default' | 'comfy' | 'relaxed' {
  if (lineSpacing > 1.75) return 'relaxed'
  if (lineSpacing > 1.5) return 'comfy'
  return 'default'
}

/** Next preset size above or below the current one; stays put at the ends. */
export function stepFontScale(current: number, direction: -1 | 1): number {
  if (direction === 1) {
    return FONT_SCALES.find((scale) => scale > current + 0.001) ?? FONT_SCALES[FONT_SCALES.length - 1]
  }
  const smaller = [...FONT_SCALES].reverse().find((scale) => scale < current - 0.001)
  return smaller ?? FONT_SCALES[0]
}

export interface ReadingPrefsLabels {
  title: string
  textSize: string
  smaller: string
  larger: string
  lineSpacing: string
  font: string
  fontDefault: string
  fontDyslexic: string
  fontCalm: string
  contrast: string
  contrastStandard: string
  contrastCalm: string
  reduceMotion: string
  reset: string
}

export const READING_PREFS_LABELS: Record<Language, ReadingPrefsLabels> = {
  en: {
    title: 'Reading comfort',
    textSize: 'Text size',
    smaller: 'Smaller text',
    larger: 'Larger text',
    lineSpacing: 'Line spacing',
    font: 'Font',
    fontDefault: 'Default font',
    fontDyslexic: 'Dyslexia-friendly',
    fontCalm: 'Calm font',
    contrast: 'Contrast',
    contrastStandard: 'Standard contrast',
    contrastCalm: 'Calm contrast',
    reduceMotion: 'Reduce motion',
    reset: 'Reset',
  },
  fil: {
    title: 'Kaginhawahan sa pagbasa',
    textSize: 'Laki ng teksto',
    smaller: 'Paliitin ang teksto',
    larger: 'Palakihin ang teksto',
    lineSpacing: 'Agwat ng linya',
    font: 'Estilo ng letra',
    fontDefault: 'Karaniwang font',
    fontDyslexic: 'Para sa disleksya',
    fontCalm: 'Kalmadong font',
    contrast: 'Contrast',
    contrastStandard: 'Karaniwang contrast',
    contrastCalm: 'Kalmadong contrast',
    reduceMotion: 'Bawasan ang galaw',
    reset: 'I-reset',
  },
  tl: {
    title: 'Reading comfort',
    textSize: 'Laki ng text',
    smaller: 'Paliitin ang text',
    larger: 'Palakihin ang text',
    lineSpacing: 'Espasyo ng linya',
    font: 'Istilo ng font',
    fontDefault: 'Default font',
    fontDyslexic: 'Dyslexia-friendly',
    fontCalm: 'Calm na font',
    contrast: 'Contrast',
    contrastStandard: 'Standard contrast',
    contrastCalm: 'Calm na contrast',
    reduceMotion: 'Bawasan ang motion',
    reset: 'Reset',
  },
}

export function readingPrefsLabels(language: Language): ReadingPrefsLabels {
  return READING_PREFS_LABELS[language] ?? READING_PREFS_LABELS.en
}

export type TtsEngine = 'browser' | 'fastapi'

export interface AssistPrefs {
  labLanguage: 'auto' | 'en' | 'fil' | 'ceb'
  bionic: boolean
  bionicFixation: number
  bionicSaccade: number
  bionicOpacity: number
  ttsEnabled: boolean
  ttsEngine: TtsEngine
  ttsSpeed: number
  browserVoice: string
  fastapiUrl: string
}

export const ASSIST_PREFS_STORAGE_KEY = 'hakbang.assistPrefs.v1'

export const DEFAULT_ASSIST_PREFS: AssistPrefs = {
  labLanguage: 'auto',
  bionic: false,
  bionicFixation: 3,
  bionicSaccade: 1,
  bionicOpacity: 0.7,
  ttsEnabled: true,
  ttsEngine: 'browser',
  ttsSpeed: 1,
  browserVoice: '',
  fastapiUrl: 'http://127.0.0.1:8000',
}

export function loadAssistPrefs(storage: Storage | null = defaultStorage()): AssistPrefs {
  if (!storage) return { ...DEFAULT_ASSIST_PREFS }
  try {
    const raw = JSON.parse(storage.getItem(ASSIST_PREFS_STORAGE_KEY) || '{}') as Partial<AssistPrefs>
    return { ...DEFAULT_ASSIST_PREFS, ...raw }
  } catch {
    return { ...DEFAULT_ASSIST_PREFS }
  }
}

export function saveAssistPrefs(prefs: AssistPrefs, storage: Storage | null = defaultStorage()): void {
  if (!storage) return
  try {
    storage.setItem(ASSIST_PREFS_STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore storage errors in private browsing.
  }
}
