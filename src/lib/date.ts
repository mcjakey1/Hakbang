import type { Language } from '../types'

export const DAY_MS = 86_400_000

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return startOfDay(next)
}

export function parseISO(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function toISO(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function todayISO(now = new Date()): string {
  return toISO(startOfDay(now))
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS)
}

function localeFor(language: Language): string {
  return language === 'en' ? 'en-PH' : 'fil-PH'
}

export function formatFullDate(iso: string, language: Language): string {
  return new Intl.DateTimeFormat(localeFor(language), {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(parseISO(iso))
}

export function formatShortDate(iso: string, language: Language): string {
  return new Intl.DateTimeFormat(localeFor(language), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(parseISO(iso))
}

export function formatWeekday(iso: string, language: Language): string {
  return new Intl.DateTimeFormat(localeFor(language), {
    weekday: 'short',
  }).format(parseISO(iso))
}

export function formatMonthDay(iso: string, language: Language): string {
  return new Intl.DateTimeFormat(localeFor(language), {
    month: 'short',
    day: 'numeric',
  }).format(parseISO(iso))
}

export function relativeDay(iso: string, language: Language, now = new Date()): string {
  const diff = daysBetween(now, parseISO(iso))
  if (diff === 0) return language === 'en' ? 'Today' : 'Ngayon'
  if (diff === 1) return language === 'en' ? 'Tomorrow' : 'Bukas'
  if (diff === -1) return language === 'en' ? 'Yesterday' : 'Kahapon'
  return formatShortDate(iso, language)
}

export function countdownLabel(iso: string, language: Language, now = new Date()): string {
  const diff = daysBetween(now, parseISO(iso))
  if (diff < 0) return language === 'en' ? 'Past due' : 'Lampas na'
  if (diff === 0) return language === 'en' ? 'Due today' : 'Due ngayon'
  if (diff === 1) return language === 'en' ? 'Due tomorrow' : 'Due bukas'
  return language === 'en' ? `${diff} days to go` : `${diff} araw pa`
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`
}
