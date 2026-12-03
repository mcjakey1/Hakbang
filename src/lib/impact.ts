import type { Language } from '../types'

export type ImpactEventType = 'plan_created' | 'first_step_started' | 'first_step_done'

export interface ImpactEvent {
  type: ImpactEventType
  at: string
  language?: Language
  fallback?: boolean
}

export const IMPACT_STORAGE_KEY = 'hakbang.impact.v1'
const DAY_MS = 86_400_000

function getStorage(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null
  } catch {
    return null
  }
}

export function getImpactEvents(): ImpactEvent[] {
  const storage = getStorage()
  if (!storage) return []
  try {
    const raw = storage.getItem(IMPACT_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is ImpactEvent =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as ImpactEvent).type === 'string' &&
        typeof (item as ImpactEvent).at === 'string',
    )
  } catch {
    return []
  }
}

// Session-only impact events for the brief metric (first step started within 24h). No coursework text stored.
export function recordImpactEvent(
  type: ImpactEventType,
  meta?: { language?: Language; fallback?: boolean },
  now = new Date(),
): ImpactEvent {
  const event: ImpactEvent = {
    type,
    at: now.toISOString(),
    ...(meta?.language ? { language: meta.language } : {}),
    ...(meta?.fallback !== undefined ? { fallback: meta.fallback } : {}),
  }
  const storage = getStorage()
  if (storage) {
    const next = [...getImpactEvents(), event].slice(-50)
    try {
      storage.setItem(IMPACT_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage quota errors in private browsing modes.
    }
  }
  return event
}

export function clearImpactEvents(): void {
  const storage = getStorage()
  if (!storage) return
  try {
    storage.removeItem(IMPACT_STORAGE_KEY)
  } catch {
    // Ignore storage access errors.
  }
}

export function getImpactSummary(events = getImpactEvents()): {
  plansCreated: number
  firstStepStartedWithin24h: boolean
  firstStepDone: boolean
} {
  const plansCreated = events.filter((e) => e.type === 'plan_created').length
  const latestPlan = [...events].reverse().find((e) => e.type === 'plan_created')
  const latestStart = [...events].reverse().find((e) => e.type === 'first_step_started')
  const firstStepDone = events.some((e) => e.type === 'first_step_done')

  let firstStepStartedWithin24h = false
  if (latestPlan && latestStart) {
    const delta = Date.parse(latestStart.at) - Date.parse(latestPlan.at)
    firstStepStartedWithin24h = delta >= 0 && delta <= DAY_MS
  }

  return { plansCreated, firstStepStartedWithin24h, firstStepDone }
}
