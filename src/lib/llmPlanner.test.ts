import { describe, expect, it } from 'vitest'
import {
  MAX_ATTACHMENTS,
  MAX_INPUT_CHARS,
  MAX_TOTAL_TEXT_CHARS,
  fetchAvailableModels,
  generatePlanWithLLM,
  resolveApiBase,
  validateAndSanitizePlan,
} from './llmPlanner'

const now = new Date('2026-12-03T00:00:00.000Z')

const brief = `Research paper: The everyday cost of commuting
Due: December 17, 2026 at 11:59 PM

Write a 1,500-word research paper on how long commutes affect Filipino college students. Use at least 5 sources and follow APA 7 format.

There is also a quiz on December 10 covering Weeks 5-6.`

function validApiResponse() {
  return {
    plan: {
      version: 1,
      title: 'The everyday cost of commuting',
      kind: 'essay',
      dueDate: '2026-12-17',
      createdAt: '2026-12-03T00:00:00.000Z',
      language: 'en',
      confidence: 'high',
      confirmedRequirements: ['1,500 words', '5 sources', 'APA 7 format'],
      uncertainties: ['The exact submission method is not stated.'],
      clarificationMessage: {
        en: 'Hi Professor, could you clarify the submission method? Thank you.',
        fil: 'Magandang araw po, maaari po bang linawin ang submission method? Salamat po.',
        tl: 'Hi po, pwede po bang i-clarify ang submission method? Thank you po.',
      },
      taskGroups: ['Clarify', 'Submission'],
      steps: [
        {
          id: 'step-1',
          titleEn: 'Open a blank doc and paste the prompt',
          titleFil: 'Magbukas ng blankong dokumento at i-paste ang prompt',
          titleTl: 'Magbukas ng blank doc at i-paste ang prompt',
          detailEn: 'Name the file and list the 3 key requirements.',
          detailFil: 'Pangalanan ang file at ilista ang 3 pangunahing requirement.',
          detailTl: 'Pangalanan ang file at ilista ang 3 key requirements.',
          minutes: 8,
          date: '2026-12-03',
          time: '18:00',
          phase: 'clarify',
          done: false,
          started: false,
          first: true,
          generated: true,
          group: 'Clarify',
          priority: 1,
        },
        {
          id: 'step-2',
          titleEn: 'Submit final paper with APA 7 references',
          titleFil: 'I-submit ang final na papel na may APA 7 references',
          titleTl: 'I-submit ang final paper na may APA 7 references',
          detailEn: 'Upload early and keep the receipt.',
          detailFil: 'Mag-upload nang maaga at itago ang resibo.',
          detailTl: 'Mag-upload nang maaga at itago ang resibo.',
          minutes: 10,
          date: '2026-12-17',
          time: '09:00',
          phase: 'submit',
          done: false,
          started: false,
          generated: true,
          group: 'Submission',
          priority: 2,
        },
      ],
      notes: ['Time estimates are guesses, not deadlines. Edit any step to fit your day.'],
      detected: {
        words: 1500,
        sources: 5,
        format: 'APA 7',
        examDate: '2026-12-10',
      },
    },
    meta: {
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      fallback: false,
    },
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('llmPlanner', () => {
  it('maps a valid API response to Plan with fallback=false', async () => {
    const result = await generatePlanWithLLM(brief, 'en', now, {
      fetchImpl: async () => jsonResponse(validApiResponse()),
    })

    expect(result.fallback).toBe(false)
    expect(result.provider).toBe('gemini')
    expect(result.plan.version).toBe(1)
    expect(result.plan.dueDate).toBe('2026-12-17')
    expect(result.plan.steps[0].first).toBe(true)
    expect(result.plan.steps[0].minutes).toBeLessThanOrEqual(10)
    expect(result.plan.steps.every((step) => /^\d{4}-\d{2}-\d{2}$/.test(step.date))).toBe(true)
  })

  it('falls back when response has malformed or missing fields', async () => {
    const result = await generatePlanWithLLM(brief, 'en', now, {
      fetchImpl: async () => jsonResponse({ plan: { version: 1, title: 'Broken' }, meta: { fallback: false } }),
    })

    expect(result.fallback).toBe(true)
    expect(result.plan.steps[0].first).toBe(true)
    expect(result.plan.steps[0].minutes).toBeLessThanOrEqual(10)
  })

  it('falls back on request timeout', async () => {
    const result = await generatePlanWithLLM(brief, 'en', now, {
      timeoutMs: 25,
      fetchImpl: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        }),
    })

    expect(result.fallback).toBe(true)
    expect(result.plan.dueDate).toBe('2026-12-17')
  })

  it('preserves fallback=true when backend reports missing API key fallback', async () => {
    const payload = validApiResponse()
    payload.meta.fallback = true
    const result = await generatePlanWithLLM(brief, 'en', now, {
      fetchImpl: async () => jsonResponse(payload),
    })

    expect(result.fallback).toBe(true)
    expect(result.plan.version).toBe(1)
  })

  it('falls back when backend is unreachable', async () => {
    const result = await generatePlanWithLLM(brief, 'tl', now, {
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch')
      },
    })

    expect(result.fallback).toBe(true)
    expect(result.plan.language).toBe('tl')
  })

  it('rejects diagnosis fields and diagnostic language', () => {
    const withField = { ...validApiResponse().plan, adhdScore: 0.8 }
    expect(validateAndSanitizePlan(withField, 'en', now)).toBeNull()

    const withDiagText = validApiResponse().plan
    withDiagText.notes = ['This suggests ADHD symptoms.']
    expect(validateAndSanitizePlan(withDiagText, 'en', now)).toBeNull()
  })

  it('rejects invalid ISO dates and first step over 10 minutes', () => {
    const badDate = validApiResponse().plan
    badDate.dueDate = '2026-02-30'
    expect(validateAndSanitizePlan(badDate, 'en', now)).toBeNull()

    const longFirst = validApiResponse().plan
    longFirst.steps[0].minutes = 15
    expect(validateAndSanitizePlan(longFirst, 'en', now)).toBeNull()
  })

  it('validates LINAW fields and defaults missing optional fields', () => {
    const plan = validApiResponse().plan
    expect(validateAndSanitizePlan(plan, 'en', now)).toMatchObject({
      confirmedRequirements: ['1,500 words', '5 sources', 'APA 7 format'],
      uncertainties: ['The exact submission method is not stated.'],
      taskGroups: ['Clarify', 'Submission'],
    })

    const trimmed = validApiResponse().plan
    delete (trimmed as Partial<typeof trimmed>).confirmedRequirements
    delete (trimmed as Partial<typeof trimmed>).uncertainties
    delete (trimmed as Partial<typeof trimmed>).clarificationMessage
    delete (trimmed as Partial<typeof trimmed>).taskGroups
    const result = validateAndSanitizePlan(trimmed, 'fil', now)
    expect(result?.confirmedRequirements).toEqual([])
    expect(result?.uncertainties).toEqual([])
    expect(result?.language).toBe('en')
    expect(result?.clarificationMessage.fil).toContain('Magandang araw')
    expect(result?.steps.every((step) => Boolean(step.titleFil) && Boolean(step.detailFil))).toBe(true)
  })

  it('rejects diagnostic language in LINAW fields', () => {
    const badRequirements = validApiResponse().plan
    badRequirements.confirmedRequirements = ['ADHD screening score']
    expect(validateAndSanitizePlan(badRequirements, 'en', now)).toBeNull()

    const badUncertainty = validApiResponse().plan
    badUncertainty.uncertainties = ['Check for autism symptoms']
    expect(validateAndSanitizePlan(badUncertainty, 'en', now)).toBeNull()

    const badClarification = validApiResponse().plan
    badClarification.clarificationMessage.en = 'My ADHD diagnosis makes this hard.'
    expect(validateAndSanitizePlan(badClarification, 'en', now)).toBeNull()
  })

  it('sends attachments with the request', async () => {
    let requestBody: Record<string, unknown> | undefined
    const result = await generatePlanWithLLM('', 'en', now, {
      attachments: [
        {
          name: 'brief.txt',
          mimeType: 'text/plain',
          kind: 'text',
          content: 'Due: December 17, 2026',
        },
      ],
      fetchImpl: async (_input, init) => {
        requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>
        return jsonResponse(validApiResponse())
      },
    })

    expect(result.fallback).toBe(false)
    const attachments = requestBody?.attachments
    expect(Array.isArray(attachments)).toBe(true)
    if (Array.isArray(attachments)) {
      expect(attachments.length).toBe(1)
    }
  })

  it('rejects too many attachments and text over the shared cap', async () => {
    const attachment = {
      name: 'notes.txt',
      mimeType: 'text/plain',
      kind: 'text' as const,
      content: 'brief',
    }

    await expect(
      generatePlanWithLLM('brief', 'en', now, {
        attachments: Array.from({ length: MAX_ATTACHMENTS + 1 }, (_, index) => ({
          ...attachment,
          name: `notes-${index}.txt`,
        })),
      }),
    ).rejects.toThrow(RangeError)

    await expect(
      generatePlanWithLLM('brief', 'en', now, {
        attachments: [{ ...attachment, content: 'x'.repeat(MAX_TOTAL_TEXT_CHARS) }],
      }),
    ).rejects.toThrow(RangeError)
  })

  it('sends a selected model and echoes the model in the result', async () => {
    let requestBody: Record<string, unknown> | undefined
    const payload = validApiResponse()
    payload.meta.model = 'deepseek-v4.1-flash'
    const result = await generatePlanWithLLM(brief, 'en', now, {
      model: 'deepseek-v4.1-flash',
      fetchImpl: async (_input, init) => {
        requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>
        return jsonResponse(payload)
      },
    })

    expect(result.model).toBe('deepseek-v4.1-flash')
    expect(requestBody?.model).toBe('deepseek-v4.1-flash')
  })

  it('rejects an invalid model id before fetching', async () => {
    await expect(
      generatePlanWithLLM(brief, 'en', now, {
        model: 'bad model!',
        fetchImpl: async () => jsonResponse(validApiResponse()),
      }),
    ).rejects.toThrow(RangeError)
  })

  it('fetches available models and filters invalid IDs', async () => {
    const result = await fetchAvailableModels('http://127.0.0.1:8787/api/models', async () =>
      jsonResponse({
        provider: 'nyolab',
        defaultModel: 'deepseek-v4.1-flash',
        configured: true,
        models: [{ id: 'deepseek-v4.1-flash' }, { id: 'bad model' }, 'deepseek-v4-pro'],
      }),
    )

    expect(result.provider).toBe('nyolab')
    expect(result.defaultModel).toBe('deepseek-v4.1-flash')
    expect(result.configured).toBe(true)
    expect(result.models).toEqual([{ id: 'deepseek-v4.1-flash' }, { id: 'deepseek-v4-pro' }])
  })

  it('returns an empty model list when the models endpoint fails', async () => {
    const result = await fetchAvailableModels('http://127.0.0.1:8787/api/models', async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(result).toEqual({ provider: 'unknown', defaultModel: '', configured: false, models: [] })
  })

  it('requires text or an attachment', async () => {
    await expect(
      generatePlanWithLLM('', 'en', now, {
        fetchImpl: async () => jsonResponse(validApiResponse()),
      }),
    ).rejects.toThrow(RangeError)
  })

  it('rejects input over the 20,000-character cap', async () => {
    await expect(
      generatePlanWithLLM('x'.repeat(MAX_INPUT_CHARS + 1), 'en', now, {
        fetchImpl: async () => jsonResponse(validApiResponse()),
      }),
    ).rejects.toThrow(RangeError)
  })

  it('uses same-origin /api proxy by default and ignores loopback VITE_API_URL on remote share hosts', async () => {
    let requestedUrl = ''
    await generatePlanWithLLM(brief, 'en', now, {
      fetchImpl: async (input) => {
        requestedUrl = String(input)
        return jsonResponse(validApiResponse())
      },
    })
    expect(requestedUrl).toBe('/api/plan')
    expect(resolveApiBase('', 'abc.lhr.life')).toBe('')
    expect(resolveApiBase('http://127.0.0.1:8787', 'abc.lhr.life')).toBe('')
    expect(resolveApiBase('http://127.0.0.1:8787/', '127.0.0.1')).toBe('http://127.0.0.1:8787')
    expect(resolveApiBase('https://api.hakbang.app/', 'abc.lhr.life')).toBe('https://api.hakbang.app')
  })

  it('preserves paragraph line breaks in clarificationMessage', () => {
    const plan = validApiResponse().plan
    plan.clarificationMessage.en = 'Hi Professor,\n\nCould you clarify the rubric?\n\nThank you.'
    const sanitized = validateAndSanitizePlan(plan, 'en', now)
    expect(sanitized?.clarificationMessage.en).toBe(
      'Hi Professor,\n\nCould you clarify the rubric?\n\nThank you.',
    )
  })
})
