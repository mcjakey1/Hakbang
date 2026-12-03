import { describe, expect, it } from 'vitest'
import type { Plan, PlanStep } from '../types'
import {
  downloadPlan,
  planFileName,
  planToJson,
  planToMarkdown,
  planToText,
  stepDetail,
  stepTitle,
} from './planExport'

function step(overrides: Partial<PlanStep> = {}): PlanStep {
  return {
    id: 'step-1',
    titleEn: 'Open the brief',
    titleFil: 'Buksan ang brief',
    titleTl: 'Buksan ang brief',
    detailEn: 'Read the first paragraph only.',
    detailFil: 'Basahin lang ang unang talata.',
    detailTl: 'Read lang ang first paragraph.',
    minutes: 10,
    date: '2026-12-08',
    time: '09:00',
    phase: 'clarify',
    done: false,
    started: false,
    group: 'Research & Reading',
    ...overrides,
  }
}

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    version: 1,
    title: 'Reflection essay on Rizal',
    kind: 'essay',
    dueDate: '2026-12-12',
    createdAt: '2026-12-03T08:00:00.000Z',
    language: 'en',
    confidence: 'high',
    steps: [
      step(),
      step({
        id: 'step-2',
        titleEn: 'Send the draft',
        titleFil: undefined,
        titleTl: 'Ipadala ang draft',
        done: true,
        date: '2026-12-10',
        time: '14:00',
        minutes: 90,
        phase: 'submit',
        group: 'Submission',
      }),
      step({ id: 'step-3', titleEn: 'Clarify citations', phase: 'check', group: undefined }),
    ],
    notes: ['Time estimates are guesses you can edit.'],
    detected: { words: 1200, sources: 4, format: 'essay' },
    confirmedRequirements: ['1,200 words', 'APA citations'],
    uncertainties: ['Is the reflection individual or group?'],
    clarificationMessage: {
      en: 'Hello, is the reflection individual or group?',
      fil: 'Magandang araw, individual o group ang reflection?',
      tl: 'Hi, individual or group ba ang reflection?',
    },
    taskGroups: ['Research & Reading', 'Submission'],
    ...overrides,
  }
}

describe('step language fallbacks', () => {
  it('uses Filipino and Taglish titles, falling back to English', () => {
    expect(stepTitle(step(), 'en')).toBe('Open the brief')
    expect(stepTitle(step(), 'fil')).toBe('Buksan ang brief')
    expect(stepTitle(step({ titleFil: undefined }), 'fil')).toBe('Open the brief')
    expect(stepTitle(step({ titleTl: undefined }), 'tl')).toBe('Open the brief')
    expect(stepDetail(step(), 'fil')).toBe('Basahin lang ang unang talata.')
  })
})

describe('planToJson', () => {
  it('round-trips every plan field', () => {
    const original = plan()
    const parsed = JSON.parse(planToJson(original)) as Plan

    expect(parsed).toEqual(original)
    expect(planToJson(original)).toContain('"clarificationMessage"')
  })
})

describe('planToMarkdown', () => {
  it('writes a grouped checklist with done state, time, and detail', () => {
    const markdown = planToMarkdown(plan(), { language: 'en' })

    expect(markdown).toContain('# Reflection essay on Rizal')
    expect(markdown).toContain('### Research & Reading')
    expect(markdown).toContain('### Submission')
    expect(markdown).toContain('- [ ] **Open the brief**')
    expect(markdown).toContain('- [x] **Send the draft**')
    expect(markdown).toContain('1 hr 30 min')
    expect(markdown).toContain('Read the first paragraph only.')
    expect(markdown).toContain('## Confirmed requirements')
    expect(markdown).toContain('- 1,200 words')
    expect(markdown).toContain('## To clarify')
    expect(markdown).toContain('## Clarification message')
    expect(markdown).toContain('Hello, is the reflection individual or group?')
    expect(markdown).toContain('Coursework stays in the browser tab.')
  })

  it('localizes step text and the clarification message', () => {
    const markdown = planToMarkdown(plan(), { language: 'tl' })

    expect(markdown).toContain('Buksan ang brief')
    expect(markdown).toContain('Hi, individual or group ba ang reflection?')
    expect(markdown).not.toContain('Read the first paragraph only.')
  })

  it('can omit the clarification message and skips a lone "Steps" heading', () => {
    const markdown = planToMarkdown(plan(), { includeClarification: false })
    const ungrouped = planToMarkdown(plan({ steps: [step({ group: undefined })], taskGroups: [] }), {})

    expect(markdown).not.toContain('## Clarification message')
    expect(ungrouped).toContain('- [ ] **Open the brief**')
    expect(ungrouped).not.toContain('### Steps')
  })

  it('survives a stored plan with missing newer sections', () => {
    const legacy = {
      ...plan(),
      confirmedRequirements: undefined,
      uncertainties: undefined,
      notes: undefined,
      clarificationMessage: undefined,
    } as unknown as Plan

    expect(() => planToMarkdown(legacy)).not.toThrow()
    expect(planToMarkdown(legacy)).toContain('## Checklist')
  })
})

describe('file names and text selection', () => {
  it('slugs the title per format', () => {
    expect(planFileName(plan(), 'json')).toBe('hakbang-reflection-essay-on-rizal.json')
    expect(planFileName(plan({ title: '  ?!  ' }), 'markdown')).toBe('hakbang-plan.md')
  })

  it('dispatches text by format', () => {
    expect(planToText(plan(), 'json')).toBe(planToJson(plan()))
    expect(planToText(plan(), 'markdown')).toBe(planToMarkdown(plan()))
  })

  it('throws a clear error outside a browser', () => {
    expect(() => downloadPlan(plan(), 'json')).toThrow('Downloads need a browser.')
  })
})
