import { describe, expect, it } from 'vitest'
import { clearImpactEvents, getImpactEvents, getImpactSummary, recordImpactEvent } from './impact'

describe('impact', () => {
  it('computes firstStepStartedWithin24h from plan_created and first_step_started events', () => {
    const t0 = new Date('2026-12-03T08:00:00.000Z')
    const t1 = new Date('2026-12-03T08:05:00.000Z')
    const t2 = new Date('2026-12-03T08:13:00.000Z')

    const events = [
      recordImpactEvent('plan_created', { language: 'en', fallback: false }, t0),
      recordImpactEvent('first_step_started', { language: 'tl' }, t1),
      recordImpactEvent('first_step_done', { language: 'tl' }, t2),
    ]

    const summary = getImpactSummary(events)
    expect(summary.plansCreated).toBe(1)
    expect(summary.firstStepStartedWithin24h).toBe(true)
    expect(summary.firstStepDone).toBe(true)
  })

  it('returns false when first step starts after 24 hours', () => {
    const t0 = new Date('2026-12-03T08:00:00.000Z')
    const tLate = new Date('2026-12-04T09:00:00.000Z')

    const summary = getImpactSummary([
      { type: 'plan_created', at: t0.toISOString() },
      { type: 'first_step_started', at: tLate.toISOString() },
    ])
    expect(summary.firstStepStartedWithin24h).toBe(false)
  })

  it('handles missing sessionStorage cleanly in Node test env', () => {
    clearImpactEvents()
    expect(getImpactEvents()).toEqual([])
  })
})
