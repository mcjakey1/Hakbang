import type { Language, PlanAttachment } from '../../src/types.ts'
import { PLAN_SYSTEM_PROMPT, buildUserPrompt } from './prompt.ts'

export interface ProviderRequest {
  text: string
  language: Language
  now: Date
  signal: AbortSignal
  attachments?: PlanAttachment[]
  model?: string
}

export interface ProviderModel {
  id: string
  type?: string
}

export interface PlanProvider {
  readonly name: string
  readonly model: string
  readonly configured: boolean
  generateRawJson(req: ProviderRequest): Promise<unknown>
  listModels?(signal: AbortSignal): Promise<ProviderModel[]>
}

export class ProviderHttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ProviderHttpError'
    this.status = status
  }
}

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  const candidate = fenced ? fenced[1] : trimmed
  try {
    return JSON.parse(candidate)
  } catch {
    // Models sometimes add a sentence before or after the JSON object.
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1))
    }
    throw new Error('Provider returned invalid JSON')
  }
}

function imageAttachments(attachments: PlanAttachment[] | undefined): PlanAttachment[] {
  return (attachments ?? []).filter((attachment) => attachment.kind === 'image')
}

export function normalizeProviderModels(raw: unknown): ProviderModel[] {
  let items: unknown[] = []
  if (Array.isArray(raw)) {
    items = raw
  } else if (typeof raw === 'object' && raw !== null) {
    const record = raw as Record<string, unknown>
    if (Array.isArray(record.data)) items = record.data
    else if (Array.isArray(record.models)) items = record.models
  }

  const models: ProviderModel[] = []
  const seen = new Set<string>()
  for (const item of items) {
    let id = ''
    let type: string | undefined
    if (typeof item === 'string') {
      id = item
    } else if (typeof item === 'object' && item !== null) {
      const record = item as Record<string, unknown>
      const candidate = record.id ?? record.model ?? record.name
      if (typeof candidate === 'string') id = candidate
      if (typeof record.type === 'string') type = record.type
    }
    const clean = id.trim()
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    models.push(type ? { id: clean, type } : { id: clean })
  }
  return models
}

function geminiParts(
  text: string,
  language: Language,
  now: Date,
  attachments: PlanAttachment[] | undefined,
): unknown[] {
  const images = imageAttachments(attachments)
  const parts: unknown[] = [{ text: buildUserPrompt(text, language, now, images.length) }]
  for (const attachment of images) {
    const comma = attachment.content.indexOf(',')
    const data = comma >= 0 ? attachment.content.slice(comma + 1) : attachment.content
    parts.push({
      inlineData: {
        mimeType: attachment.mimeType || 'image/png',
        data,
      },
    })
  }
  return parts
}

export function createGeminiProvider(
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  fetchImpl: typeof fetch = fetch,
): PlanProvider {
  const configured = Boolean(apiKey && apiKey.trim().length > 0)
  return {
    name: 'gemini',
    model,
    configured,
    async generateRawJson({
      text,
      language,
      now,
      signal,
      attachments,
      model: requestedModel,
    }: ProviderRequest): Promise<unknown> {
      if (!configured || !apiKey) {
        throw new Error('GEMINI_API_KEY is not configured')
      }
      const activeModel = requestedModel || model
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(activeModel)}:generateContent`
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: PLAN_SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: geminiParts(text, language, now, attachments) }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
        signal,
      })

      if (!response.ok) {
        throw new ProviderHttpError(response.status, `Gemini API failed with status ${response.status}`)
      }

      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      const content = data.candidates?.[0]?.content?.parts?.[0]?.text
      if (typeof content !== 'string' || !content.trim()) {
        throw new Error('Gemini API returned empty content')
      }
      return extractJsonObject(content)
    },
  }
}

interface OpenAICompatibleOptions {
  name: string
  apiKey: string | undefined
  model: string
  baseUrl: string
  missingConfigMessage: string
  fetchImpl?: typeof fetch
}

function createOpenAICompatibleProvider(options: OpenAICompatibleOptions): PlanProvider {
  const { name, apiKey, model, missingConfigMessage } = options
  const fetchImpl = options.fetchImpl ?? fetch
  const normalizedBase = options.baseUrl.replace(/\/+$/, '')
  const configured = Boolean(apiKey?.trim() && normalizedBase)

  return {
    name,
    model,
    configured,
    async generateRawJson({
      text,
      language,
      now,
      signal,
      attachments,
      model: requestedModel,
    }: ProviderRequest): Promise<unknown> {
      if (!configured || !apiKey) {
        throw new Error(missingConfigMessage)
      }

      const images = imageAttachments(attachments)
      const prompt = buildUserPrompt(text, language, now, images.length)
      const userContent =
        images.length > 0
          ? [
              { type: 'text', text: prompt },
              ...images.map((attachment) => ({
                type: 'image_url',
                image_url: { url: attachment.content },
              })),
            ]
          : prompt

      const response = await fetchImpl(`${normalizedBase}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: requestedModel || model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: PLAN_SYSTEM_PROMPT },
            { role: 'user', content: userContent },
          ],
        }),
        signal,
      })

      if (!response.ok) {
        throw new ProviderHttpError(response.status, `${name} API failed with status ${response.status}`)
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const content = data.choices?.[0]?.message?.content
      if (typeof content !== 'string' || !content.trim()) {
        throw new Error(`${name} API returned empty content`)
      }
      return extractJsonObject(content)
    },
    async listModels(signal: AbortSignal): Promise<ProviderModel[]> {
      if (!configured || !apiKey) {
        throw new Error(missingConfigMessage)
      }
      const response = await fetchImpl(`${normalizedBase}/models`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal,
      })
      if (!response.ok) {
        throw new ProviderHttpError(response.status, `${name} models failed with status ${response.status}`)
      }
      return normalizeProviderModels(await response.json())
    },
  }
}

export function createDeepSeekProvider(
  apiKey = process.env.DEEPSEEK_API_KEY,
  model = process.env.DEEPSEEK_MODEL || 'deepseek-chat',
  baseUrl = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1',
  fetchImpl: typeof fetch = fetch,
): PlanProvider {
  return createOpenAICompatibleProvider({
    name: 'deepseek',
    apiKey,
    model,
    baseUrl,
    missingConfigMessage: 'DEEPSEEK_API_KEY is not configured',
    fetchImpl,
  })
}

export function createNyoLabProvider(
  apiKey = process.env.NYOLAB_API_KEY,
  model = process.env.NYOLAB_MODEL || 'deepseek-v4.1-flash',
  baseUrl = process.env.NYOLAB_BASE_URL || '',
  fetchImpl: typeof fetch = fetch,
): PlanProvider {
  return createOpenAICompatibleProvider({
    name: 'nyolab',
    apiKey,
    model,
    baseUrl,
    missingConfigMessage: 'NYOLAB_API_KEY and NYOLAB_BASE_URL must both be configured',
    fetchImpl,
  })
}

export function createOpenAIProvider(
  apiKey = process.env.OPENAI_API_KEY,
  model = process.env.OPENAI_MODEL || 'gpt-4o-mini',
  baseUrl = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
  fetchImpl: typeof fetch = fetch,
): PlanProvider {
  return createOpenAICompatibleProvider({
    name: 'openai',
    apiKey,
    model,
    baseUrl,
    missingConfigMessage: 'OPENAI_API_KEY is not configured',
    fetchImpl,
  })
}

export function createProviderFromEnv(): PlanProvider {
  const preferred = (process.env.HAKBANG_LLM_PROVIDER || '').toLowerCase()
  if (preferred === 'nyolab') return createNyoLabProvider()
  if (preferred === 'deepseek') return createDeepSeekProvider()
  if (preferred === 'gemini') return createGeminiProvider()
  if (preferred === 'openai') return createOpenAIProvider()

  if (process.env.NYOLAB_API_KEY && process.env.NYOLAB_BASE_URL) return createNyoLabProvider()
  if (process.env.DEEPSEEK_API_KEY) return createDeepSeekProvider()
  if (process.env.GEMINI_API_KEY) return createGeminiProvider()
  if (process.env.OPENAI_API_KEY) return createOpenAIProvider()
  return createGeminiProvider(undefined)
}
