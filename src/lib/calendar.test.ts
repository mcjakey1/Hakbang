import { beforeEach, describe, expect, it } from 'vitest'
import type { Plan, PlanStep } from '../types'
import {
  buildGoogleCalendarUrl,
  resetGoogleCalendarSession,
  syncPlanToGoogleCalendar,
} from './calendar'

const now = new Date('2026-12-03T00:00:00.000Z')

function makeStep(overrides: Partial<PlanStep> = {}): PlanStep {
  return {
    id: 'step-1',
    titleEn: 'Submit the final paper',
    titleFil: 'Isumite ang final na papel',
    titleTl: 'I-submit ang final paper',
    detailEn: 'Upload early and keep the receipt.',
    detailFil: 'Mag-upload nang maaga at itago ang resibo.',
    detailTl: 'Mag-upload nang maaga at itago ang resibo.',
    minutes: 15,
    date: '2026-12-17',
    time: '09:00',
    phase: 'submit',
    done: false,
    started: false,
    ...overrides,
  }
}

function makePlan(steps: PlanStep[]): Plan {
  return {
    version: 1,
    title: 'Research paper',
    kind: 'essay',
    dueDate: '2026-12-17',
    createdAt: now.toISOString(),
    language: 'en',
    confidence: 'high',
    steps,
    notes: [],
    detected: {},
    confirmedRequirements: [],
    uncertainties: [],
    clarificationMessage: { en: 'Hi', fil: 'Kumusta', tl: 'Hi po' },
    taskGroups: [],
  }
}

beforeEach(() => {
  resetGoogleCalendarSession()
})

describe('buildGoogleCalendarUrl', () => {
  it('builds a Manila-time template link with the step duration', () => {
    const step = makeStep()
    const url = new URL(buildGoogleCalendarUrl(step, makePlan([step]), 'en'))

    expect(url.hostname).toBe('calendar.google.com')
    expect(url.searchParams.get('action')).toBe('TEMPLATE')
    expect(url.searchParams.get('ctz')).toBe('Asia/Manila')
    expect(url.searchParams.get('dates')).toBe('20261217T090000/20261217T091500')
    expect(url.searchParams.get('text')).toContain('Submit the final paper')
    expect(url.searchParams.get('details')).toContain('From: Research paper')
    expect(url.searchParams.get('details')).toContain('Time estimate is a guess')
  })

  it('uses the Filipino title when requested', () => {
    const step = makeStep()
    const url = new URL(buildGoogleCalendarUrl(step, makePlan([step]), 'fil'))
    expect(url.searchParams.get('text')).toContain('Isumite ang final na papel')
  })

  it('rolls the end time into the next day', () => {
    const step = makeStep({ time: '23:45', minutes: 30 })
    const url = new URL(buildGoogleCalendarUrl(step, makePlan([step]), 'en'))
    expect(url.searchParams.get('dates')).toBe('20261217T234500/20261218T001500')
  })
})

describe('syncPlanToGoogleCalendar', () => {
  it('returns a clear message when VITE_GOOGLE_CLIENT_ID is missing', async () => {
    let fetchCalls = 0
    const result = await syncPlanToGoogleCalendar(makePlan([makeStep()]), 'en', {
      clientId: '',
      fetchImpl: async () => {
        fetchCalls += 1
        return new Response('{}', { status: 200 })
      },
    })

    expect(result.ok).toBe(false)
    expect(result.syncedCount).toBe(0)
    expect(result.message).toContain('VITE_GOOGLE_CLIENT_ID')
    expect(fetchCalls).toBe(0)
  })

  it('creates Manila-time events and skips already-synced steps', async () => {
    const steps = [makeStep(), makeStep({ id: 'step-2', titleEn: 'Submit the reflection' })]
    const plan = makePlan(steps)
    const bodies: Array<Record<string, unknown>> = []
    const progress: Array<[number, number]> = []
    const fetchImpl: typeof fetch = async (_input, init) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
      return new Response(JSON.stringify({ id: `event-${bodies.length}` }), { status: 200 })
    }

    const first = await syncPlanToGoogleCalendar(plan, 'en', {
      clientId: 'test-client',
      getAccessToken: async () => 'test-token',
      fetchImpl,
      onProgress: (completed, total) => progress.push([completed, total]),
    })

    expect(first.ok).toBe(true)
    expect(first.syncedCount).toBe(2)
    expect(first.failedCount).toBe(0)
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ])
    expect(bodies).toHaveLength(2)
    const start = bodies[0].start as Record<string, string>
    const end = bodies[0].end as Record<string, string>
    expect(start.dateTime).toBe('2026-12-17T09:00:00+08:00')
    expect(start.timeZone).toBe('Asia/Manila')
    expect(end.dateTime).toBe('2026-12-17T09:15:00+08:00')
    expect(String(bodies[0].summary)).toContain('Submit the final paper')

    const second = await syncPlanToGoogleCalendar(plan, 'en', {
      clientId: 'test-client',
      getAccessToken: async () => 'test-token',
      fetchImpl,
    })
    expect(second.ok).toBe(true)
    expect(second.syncedCount).toBe(0)
    expect(second.alreadySynced).toBe(2)
    expect(bodies).toHaveLength(2)
    expect(second.message).toContain('already synced')
  })

  it('retries only steps that failed', async () => {
    const steps = [makeStep(), makeStep({ id: 'step-2' })]
    const plan = makePlan(steps)
    let calls = 0
    const fetchImpl: typeof fetch = async () => {
      calls += 1
      return calls === 1
        ? new Response(JSON.stringify({ error: 'nope' }), { status: 500 })
        : new Response(JSON.stringify({ id: 'event' }), { status: 200 })
    }

    const first = await syncPlanToGoogleCalendar(plan, 'en', {
      clientId: 'test-client',
      getAccessToken: async () => 'test-token',
      fetchImpl,
    })
    expect(first.syncedCount).toBe(1)
    expect(first.failedCount).toBe(1)

    const second = await syncPlanToGoogleCalendar(plan, 'en', {
      clientId: 'test-client',
      getAccessToken: async () => 'test-token',
      fetchImpl,
    })
    expect(second.syncedCount).toBe(1)
    expect(second.alreadySynced).toBe(1)
    expect(calls).toBe(3)
  })

  it('does not sync completed steps', async () => {
    let fetchCalls = 0
    const plan = makePlan([makeStep({ done: true })])
    const result = await syncPlanToGoogleCalendar(plan, 'en', {
      clientId: 'test-client',
      getAccessToken: async () => 'test-token',
      fetchImpl: async () => {
        fetchCalls += 1
        return new Response('{}', { status: 200 })
      },
    })

    expect(result.ok).toBe(true)
    expect(result.total).toBe(0)
    expect(result.syncedCount).toBe(0)
    expect(fetchCalls).toBe(0)
  })
})
