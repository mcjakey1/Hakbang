import type { Language, Plan, PlanStep } from '../types'

export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events'
export const GOOGLE_CALENDAR_API =
  'https://www.googleapis.com/calendar/v3/calendars/primary/events'
export const GOOGLE_CALENDAR_OPEN_URL = 'https://calendar.google.com/calendar/r'
export const GOOGLE_GSI_SRC = 'https://accounts.google.com/gsi/client'
const MANILA_TIMEZONE = 'Asia/Manila'

interface GoogleTokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

interface GoogleTokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void
}

interface GoogleOAuth2 {
  initTokenClient: (config: {
    client_id: string
    scope: string
    callback: (response: GoogleTokenResponse) => void
    error_callback?: (error: { type?: string; message?: string }) => void
  }) => GoogleTokenClient
}

interface GoogleIdentity {
  accounts?: { oauth2?: GoogleOAuth2 }
}

interface GoogleWindow {
  google?: GoogleIdentity
}

export interface GoogleCalendarSyncOptions {
  clientId?: string
  fetchImpl?: typeof fetch
  loadScript?: () => Promise<void>
  getAccessToken?: () => Promise<string>
  calendarUrl?: string
  onProgress?: (completed: number, total: number) => void
}

export interface GoogleCalendarSyncResult {
  ok: boolean
  syncedCount: number
  alreadySynced: number
  failedCount: number
  total: number
  message: string
  calendarUrl: string
}

let accessToken: string | null = null
let tokenExpiresAt = 0
const syncedStepIds = new Set<string>()

export function resetGoogleCalendarSession(): void {
  accessToken = null
  tokenExpiresAt = 0
  syncedStepIds.clear()
}

function localizedStep(step: PlanStep, language: Language): { title: string; detail: string } {
  const title =
    language === 'en' ? step.titleEn : language === 'fil' ? step.titleFil ?? step.titleTl : step.titleTl
  const detail =
    language === 'en' ? step.detailEn : language === 'fil' ? step.detailFil ?? step.detailTl : step.detailTl
  return { title, detail }
}

function guessNote(language: Language): string {
  if (language === 'en') return 'Time estimate is a guess, not a deadline.'
  if (language === 'fil') return 'Ang oras ay tantiya lamang, hindi deadline.'
  return 'Ang time estimate ay guess lang, hindi deadline.'
}

function startDate(step: PlanStep): Date {
  const [year, month, day] = step.date.split('-').map(Number)
  const [hour, minute] = step.time.split(':').map(Number)
  return new Date(Date.UTC(year, month - 1, day, hour, minute))
}

function googleDateTime(date: Date): string {
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  const hour = String(date.getUTCHours()).padStart(2, '0')
  const minute = String(date.getUTCMinutes()).padStart(2, '0')
  return `${year}${month}${day}T${hour}${minute}00`
}

function manilaDateTime(date: Date): string {
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  const hour = String(date.getUTCHours()).padStart(2, '0')
  const minute = String(date.getUTCMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hour}:${minute}:00+08:00`
}

function stepRange(step: PlanStep): { start: Date; end: Date } {
  const start = startDate(step)
  return { start, end: new Date(start.getTime() + Math.max(1, step.minutes) * 60_000) }
}

export function buildGoogleCalendarUrl(step: PlanStep, plan: Plan, language: Language): string {
  const { title, detail } = localizedStep(step, language)
  const { start, end } = stepRange(step)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Hakbang · ${title}`,
    dates: `${googleDateTime(start)}/${googleDateTime(end)}`,
    details: `${detail}\n\nFrom: ${plan.title}\n${guessNote(language)}`,
    ctz: MANILA_TIMEZONE,
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

function calendarEvent(step: PlanStep, plan: Plan, language: Language): Record<string, unknown> {
  const { title, detail } = localizedStep(step, language)
  const { start, end } = stepRange(step)
  return {
    summary: `Hakbang · ${title}`,
    description: `${detail}\n\nFrom: ${plan.title}\n${guessNote(language)}`,
    start: { dateTime: manilaDateTime(start), timeZone: MANILA_TIMEZONE },
    end: { dateTime: manilaDateTime(end), timeZone: MANILA_TIMEZONE },
    extendedProperties: { private: { hakbangStepId: step.id } },
  }
}

export function isGoogleCalendarSyncConfigured(): boolean {
  return Boolean(publicClientId())
}

function publicClientId(): string {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env
  return env?.VITE_GOOGLE_CLIENT_ID?.trim() || ''
}

function getGoogle(): GoogleIdentity | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as unknown as GoogleWindow).google
}

async function loadGsiScript(): Promise<void> {
  if (typeof document === 'undefined') {
    throw new Error('Google Identity Services needs a browser.')
  }
  if (getGoogle()?.accounts?.oauth2) return

  const existing = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_GSI_SRC}"]`)
  if (existing) {
    if (existing.dataset.loaded === 'true') return
    await new Promise<void>((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Google Identity Services failed to load.')), {
        once: true,
      })
    })
    return
  }

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GOOGLE_GSI_SRC
    script.async = true
    script.defer = true
    script.onload = () => {
      script.dataset.loaded = 'true'
      resolve()
    }
    script.onerror = () => reject(new Error('Google Identity Services failed to load.'))
    document.head.appendChild(script)
  })
}

/**
 * Optional preload for the Plan screen. Loading the GIS script on mount keeps
 * the later Sync click inside the user gesture, which reduces popup blocking.
 */
export async function preloadGoogleCalendarAuth(): Promise<boolean> {
  try {
    await loadGsiScript()
    return true
  } catch {
    return false
  }
}

async function requestAccessToken(clientId: string, loadScript: () => Promise<void>): Promise<string> {
  if (accessToken && Date.now() < tokenExpiresAt) return accessToken
  await loadScript()
  const oauth2 = getGoogle()?.accounts?.oauth2
  if (!oauth2) throw new Error('Google Identity Services is unavailable.')

  return new Promise<string>((resolve, reject) => {
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      fn()
    }
    try {
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_CALENDAR_SCOPE,
        callback: (response) => {
          finish(() => {
            if (response.error || !response.access_token) {
              reject(new Error(response.error_description || response.error || 'Google sign-in was cancelled.'))
              return
            }
            accessToken = response.access_token
            const lifetimeSeconds = Math.max(60, (response.expires_in ?? 3600) - 60)
            tokenExpiresAt = Date.now() + lifetimeSeconds * 1000
            resolve(response.access_token)
          })
        },
        error_callback: (error) => {
          finish(() => {
            reject(new Error(error?.message || 'Google sign-in was cancelled.'))
          })
        },
      })
      client.requestAccessToken({ prompt: '' })
    } catch (error) {
      finish(() => reject(error))
    }
  })
}

export async function syncPlanToGoogleCalendar(
  plan: Plan,
  language: Language,
  options: GoogleCalendarSyncOptions = {},
): Promise<GoogleCalendarSyncResult> {
  const calendarUrl = options.calendarUrl ?? GOOGLE_CALENDAR_OPEN_URL
  const clientId = options.clientId ?? publicClientId()
  const unfinished = plan.steps.filter((step) => !step.done)
  const base = {
    alreadySynced: 0,
    failedCount: 0,
    total: unfinished.length,
    calendarUrl,
  }

  if (!clientId && !options.getAccessToken) {
    return {
      ...base,
      ok: false,
      syncedCount: 0,
      message:
        'Google Calendar sync needs VITE_GOOGLE_CLIENT_ID. The one-click Google Calendar links and .ics export still work.',
    }
  }

  const pending = unfinished.filter((step) => !syncedStepIds.has(step.id))
  const alreadySynced = unfinished.length - pending.length
  if (pending.length === 0) {
    return {
      ...base,
      alreadySynced,
      ok: true,
      syncedCount: 0,
      message:
        alreadySynced > 0
          ? 'Everything unfinished is already synced in this session.'
          : 'There are no unfinished steps to sync.',
    }
  }

  let token: string
  try {
    token = options.getAccessToken
      ? await options.getAccessToken()
      : await requestAccessToken(clientId, options.loadScript ?? loadGsiScript)
  } catch (error) {
    return {
      ...base,
      alreadySynced,
      ok: false,
      syncedCount: 0,
      message: error instanceof Error ? error.message : 'Google sign-in failed.',
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch
  let syncedCount = 0
  let failedCount = 0

  for (const [index, step] of pending.entries()) {
    try {
      const response = await fetchImpl(GOOGLE_CALENDAR_API, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(calendarEvent(step, plan, language)),
      })
      if (response.status === 401) {
        accessToken = null
        tokenExpiresAt = 0
      }
      if (!response.ok) throw new Error(`Google Calendar returned ${response.status}.`)
      syncedStepIds.add(step.id)
      syncedCount += 1
    } catch {
      failedCount += 1
    }
    options.onProgress?.(index + 1, pending.length)
  }

  return {
    ...base,
    alreadySynced,
    ok: failedCount === 0,
    syncedCount,
    failedCount,
    message:
      failedCount === 0
        ? `Synced ${syncedCount} step${syncedCount === 1 ? '' : 's'} to Google Calendar.`
        : `Synced ${syncedCount} of ${pending.length} steps. ${failedCount} failed — try those again.`,
  }
}
