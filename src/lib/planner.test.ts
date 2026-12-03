import { describe, expect, it } from 'vitest'
import { buildICS } from './ics'
import { buildPlan, detectKind, findDeadline } from './planner'

const now = new Date(2026, 11, 3)

const brief = `Research paper: The everyday cost of commuting
Due: December 17, 2026 at 11:59 PM

Write a 1,500-word research paper on how long commutes affect Filipino college students. Use at least 5 sources and follow APA 7 format. Include a short reflection on your own experience.

There is also a quiz on December 10 covering Weeks 5-6.`

describe('planner', () => {
  it('finds the assignment deadline instead of the quiz date', () => {
    const deadline = findDeadline(brief, now, 'essay')
    expect(deadline.found).toBe(true)
    expect(deadline.date.getFullYear()).toBe(2026)
    expect(deadline.date.getMonth()).toBe(11)
    expect(deadline.date.getDate()).toBe(17)
  })

  it('builds a dated plan with a first step under ten minutes', () => {
    const plan = buildPlan(brief, 'en', now)
    expect(plan.dueDate).toBe('2026-12-17')
    expect(plan.steps[0].first).toBe(true)
    expect(plan.steps[0].minutes).toBeLessThanOrEqual(10)
    expect(plan.steps[0].titleTl.length).toBeGreaterThan(0)
    expect(plan.detected.sources).toBe(5)
    expect(plan.detected.words).toBe(1500)
    expect(plan.detected.format).toBe('APA 7')
    expect(plan.detected.examDate).toBe('2026-12-10')
    expect(plan.steps.some((step) => step.phase === 'exam')).toBe(true)
    expect(plan.steps.filter((step) => step.phase === 'exam')).toHaveLength(3)
    expect(plan.steps.every((step) => /^\d{4}-\d{2}-\d{2}$/.test(step.date))).toBe(true)
  })

  it('populates the LINAW clarity contract and trilingual copy', () => {
    const plan = buildPlan(brief, 'fil', now)
    expect(plan.language).toBe('fil')
    expect(plan.confirmedRequirements).toContain('1,500 words')
    expect(plan.confirmedRequirements).toContain('5 sources')
    expect(plan.confirmedRequirements).toContain('APA 7 format')
    expect(plan.uncertainties.length).toBeGreaterThan(0)
    expect(plan.clarificationMessage.en).toContain('Professor')
    expect(plan.clarificationMessage.fil).toContain('Magandang araw')
    expect(plan.clarificationMessage.tl).toContain('Hi po')
    expect(plan.steps.every((step) => Boolean(step.titleFil) && Boolean(step.detailFil))).toBe(true)
    expect(plan.steps[0].priority).toBe(1)
    expect(plan.steps.every((step, index) => step.priority === index + 1)).toBe(true)
    expect(plan.taskGroups).toContain('Clarify')
    expect(plan.taskGroups).toContain('Submission')
  })

  it('falls back to two weeks when no deadline is present', () => {
    const plan = buildPlan('Write a short reflection about the reading.', 'en', now)
    expect(plan.dueDate).toBe('2026-12-17')
    expect(plan.confidence).toBe('low')
    expect(plan.notes.some((note) => note.includes('No clear deadline'))).toBe(true)
  })

  it('does not treat a passed deadline as a future plan', () => {
    const deadline = findDeadline('Due: December 1, 2026', now, 'essay')
    expect(deadline.found).toBe(true)
    expect(deadline.past).toBe(true)
    expect(deadline.date.getDate()).toBe(10)
  })

  it('ignores a lone quiz date when there is no assignment deadline', () => {
    const deadline = findDeadline('There is a quiz on December 10.', now, 'essay')
    expect(deadline.found).toBe(false)
    expect(deadline.date.getDate()).toBe(17)
  })

  it('exports unfinished steps as a localized Asia/Manila ics calendar', () => {
    const plan = buildPlan(brief, 'tl', now)
    const ics = buildICS(plan)
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('TZID=Asia/Manila:')
    expect(ics).toContain(plan.steps[0].titleTl)
    expect(ics).toContain('END:VCALENDAR')
  })

  it('localizes uncertainties for Filipino and Taglish plans', () => {
    const planFil = buildPlan(brief, 'fil', now)
    const planEn = buildPlan(brief, 'en', now)
    expect(planFil.uncertainties.length).toBeGreaterThan(0)
    expect(planFil.uncertainties[0]).not.toBe(planEn.uncertainties[0])
  })
})

describe('kind detection', () => {
  it('recognises the main assignment formats', () => {
    expect(detectKind('Group presentation with 10 slides')).toBe('presentation')
    expect(detectKind('Problem set 4 with 8 problems')).toBe('problemset')
    expect(detectKind('Final exam on chapter 6')).toBe('exam')
    expect(detectKind('Research paper on commuting')).toBe('essay')
  })
})
