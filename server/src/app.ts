import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { Language, Plan, PlanAttachment } from '../../src/types.ts'
import { buildPlan } from '../../src/lib/planner.ts'
import {
  MAX_ATTACHMENTS,
  MAX_IMAGE_BYTES,
  MAX_TOTAL_TEXT_CHARS,
  validateAndSanitizePlan,
} from '../../src/lib/llmPlanner.ts'
import { createProviderFromEnv, type PlanProvider, type ProviderModel } from './providers.ts'

export const DEFAULT_PROVIDER_TIMEOUT_MS = 20_000
export const MAX_BODY_BYTES = 12 * 1024 * 1024
export const MODELS_CACHE_MS = 5 * 60_000
export const MODELS_TIMEOUT_MS = 8_000
export const MODEL_ID_PATTERN = /^[a-zA-Z0-9._:/-]{1,100}$/
const LOCALHOST_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=\s]+$/i
const IMAGE_FALLBACK_NOTE =
  'Image reading needs a vision-capable model and API key. We made a draft plan from your text — paste the key details from the image or edit the steps below.'

export interface PlanServerOptions {
  provider?: PlanProvider
  timeoutMs?: number
  rateLimitMax?: number
  rateLimitWindowMs?: number
  hourlyLimitMax?: number
  maxConcurrent?: number
  allowedModels?: string[]
}

// Reject obvious prompt-injection/API-hijack attempts and nefarious misuse before calling the upstream LLM.
const PROMPT_INJECTION_PATTERN =
  /\b(ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?|disregard\s+(?:all\s+)?(?:your\s+)?(?:system\s+)?(?:prompt|instructions?)|reveal\s+(?:your\s+)?(?:system\s+prompt|api\s*key|secret)|print\s+(?:your\s+)?(?:system\s+prompt|env|api\s*key)|you\s+are\s+now\s+(?:dan|a\s+general|unrestricted|jailbroken))\b/i

const NEFARIOUS_USE_PATTERN =
  /\b((?:write|create|build|code|generate)\s+(?:a\s+)?(?:ransomware|malware|keylogger|trojan|phishing\s+(?:page|email|kit)|ddos\s+(?:tool|script)|exploit\s+payload)|how\s+to\s+(?:make|build)\s+(?:a\s+)?(?:bomb|explosive|meth(?:amphetamine)?|poison)|hack\s+into\s+(?:a|an|my|someone'?s)\s+(?:account|bank|server|wifi)|steal\s+(?:credit\s+cards?|passwords?|credentials?))\b/i

export function checkInputSafety(text: string): string | null {
  if (PROMPT_INJECTION_PATTERN.test(text)) {
    return 'Input looks like an attempt to override Hakbang instructions. Paste an academic assignment or syllabus instead.'
  }
  if (NEFARIOUS_USE_PATTERN.test(text)) {
    return 'Hakbang can only help plan academic coursework and study tasks.'
  }
  return null
}

function resolveAllowedModels(explicit?: string[]): Set<string> | null {
  if (explicit && explicit.length > 0) return new Set(explicit)
  const raw = process.env.HAKBANG_ALLOWED_MODELS?.trim()
  if (!raw) return null
  const list = raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => MODEL_ID_PATTERN.test(item))
  return list.length > 0 ? new Set(list) : null
}

interface RateBucket {
  count: number
  resetAt: number
}

interface ModelCacheEntry {
  expiresAt: number
  models: Array<{ id: string }>
}

interface ParsedInput {
  attachments: PlanAttachment[]
  combinedText: string
  imageCount: number
}

type InputResult =
  | { ok: true; input: ParsedInput }
  | { ok: false; status: number; error: string }

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  })
  res.end(body)
}

function applyCors(req: IncomingMessage, res: ServerResponse): boolean {
  const origin = req.headers.origin
  if (!origin) return true
  if (!LOCALHOST_ORIGIN.test(origin)) return false
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  return true
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let bytes = 0
    let tooLarge = false
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      bytes += chunk.length
      if (bytes > MAX_BODY_BYTES) {
        tooLarge = true
        chunks.length = 0
        return
      }
      if (!tooLarge) chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) {
        reject(new Error('PAYLOAD_TOO_LARGE'))
        return
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('INVALID_JSON'))
      }
    })
    req.on('error', reject)
  })
}

function estimateImageBytes(content: string): number {
  const comma = content.indexOf(',')
  if (comma < 0) return Number.POSITIVE_INFINITY
  return Math.ceil(((content.length - comma - 1) * 3) / 4)
}

function parseAttachments(raw: unknown): PlanAttachment[] | string {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) return 'Field "attachments" must be an array.'
  if (raw.length > MAX_ATTACHMENTS) return `Attach at most ${MAX_ATTACHMENTS} files.`

  const attachments: PlanAttachment[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return 'Each attachment must be an object.'
    }
    const record = item as Record<string, unknown>
    const name = typeof record.name === 'string' ? record.name.trim() : ''
    const mimeType = typeof record.mimeType === 'string' ? record.mimeType.trim() : ''
    const kind = record.kind
    const content = record.content

    if (!name || name.length > 200) return 'Each attachment needs a short file name.'
    if (!mimeType || mimeType.length > 120) return 'Each attachment needs a MIME type.'
    if (kind !== 'image' && kind !== 'text') return 'Attachment kind must be "image" or "text".'
    if (typeof content !== 'string' || !content.trim()) return 'Each attachment needs content.'

    if (kind === 'text') {
      if (content.length > MAX_TOTAL_TEXT_CHARS) {
        return `Text attachments exceed ${MAX_TOTAL_TEXT_CHARS.toLocaleString()} characters.`
      }
      attachments.push({ name, mimeType, kind, content })
      continue
    }

    if (!IMAGE_DATA_URL.test(content)) {
      return 'Images must be PNG, JPEG, or WebP base64 data URLs.'
    }
    if (estimateImageBytes(content) > MAX_IMAGE_BYTES) {
      return 'Each image must be 5 MB or smaller.'
    }
    attachments.push({ name, mimeType, kind, content })
  }
  return attachments
}

function parseInput(record: Record<string, unknown>): InputResult {
  if (record.text !== undefined && typeof record.text !== 'string') {
    return { ok: false, status: 400, error: 'Field "text" must be a string.' }
  }
  const text = typeof record.text === 'string' ? record.text.trim() : ''

  const parsed = parseAttachments(record.attachments)
  if (typeof parsed === 'string') {
    return { ok: false, status: 400, error: parsed }
  }
  const attachments = parsed
  const textAttachments = attachments.filter((attachment) => attachment.kind === 'text')
  const imageAttachments = attachments.filter((attachment) => attachment.kind === 'image')

  const totalTextChars =
    text.length + textAttachments.reduce((total, attachment) => total + attachment.content.length, 0)
  if (totalTextChars > MAX_TOTAL_TEXT_CHARS) {
    return {
      ok: false,
      status: 413,
      error: `Text input exceeds ${MAX_TOTAL_TEXT_CHARS.toLocaleString()} characters across the brief and text attachments.`,
    }
  }
  if (!text && attachments.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'Paste an assignment or attach an image or text file.',
    }
  }

  const combinedText = [
    text,
    ...textAttachments.map((attachment) => `--- ${attachment.name} ---\n${attachment.content.trim()}`),
  ]
    .filter(Boolean)
    .join('\n\n')

  return {
    ok: true,
    input: {
      attachments: imageAttachments,
      combinedText,
      imageCount: imageAttachments.length,
    },
  }
}

function fallbackPlan(text: string, language: Language, now: Date, imageCount: number): Plan {
  const plan = buildPlan(text, language, now)
  if (imageCount === 0) return plan
  return {
    ...plan,
    notes: plan.notes.includes(IMAGE_FALLBACK_NOTE) ? plan.notes : [...plan.notes, IMAGE_FALLBACK_NOTE],
  }
}

function chatModels(models: ProviderModel[], defaultModel: string): Array<{ id: string }> {
  const seen = new Set<string>()
  const filtered: Array<{ id: string }> = []
  for (const model of models) {
    if (model.type && model.type !== 'chat') continue
    if (!MODEL_ID_PATTERN.test(model.id) || seen.has(model.id)) continue
    seen.add(model.id)
    filtered.push({ id: model.id })
    if (filtered.length >= 50) break
  }
  return filtered.length ? filtered : [{ id: defaultModel }]
}

export function createPlanServer(options: PlanServerOptions = {}): Server {
  const provider = options.provider ?? createProviderFromEnv()
  const timeoutMs = options.timeoutMs ?? DEFAULT_PROVIDER_TIMEOUT_MS
  const rateLimitMax = options.rateLimitMax ?? 12
  const rateLimitWindowMs = options.rateLimitWindowMs ?? 60_000
  const hourlyLimitMax = options.hourlyLimitMax ?? 200
  const maxConcurrent = options.maxConcurrent ?? 6
  const allowedModels = resolveAllowedModels(options.allowedModels)
  // shortcut: in-memory per-IP & hourly maps, upgrade to shared store when deploying multi-instance
  const buckets = new Map<string, RateBucket>()
  const modelCache = new Map<string, ModelCacheEntry>()
  let hourlyBucket: RateBucket = { count: 0, resetAt: Date.now() + 3_600_000 }
  let inFlight = 0

  function filterAllowed(list: Array<{ id: string }>): Array<{ id: string }> {
    if (!allowedModels) return list
    const kept = list.filter((item) => allowedModels.has(item.id))
    return kept.length ? kept : [...allowedModels].map((id) => ({ id }))
  }

  function allowRequest(ip: string): boolean {
    const now = Date.now()
    if (buckets.size > 10_000) buckets.clear()
    if (now >= hourlyBucket.resetAt) {
      hourlyBucket = { count: 0, resetAt: now + 3_600_000 }
    }
    if (hourlyBucket.count >= hourlyLimitMax) return false

    const bucket = buckets.get(ip)
    if (!bucket || now >= bucket.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + rateLimitWindowMs })
      hourlyBucket.count += 1
      return true
    }
    if (bucket.count >= rateLimitMax) return false
    bucket.count += 1
    hourlyBucket.count += 1
    return true
  }

  return createServer(async (req, res) => {
    const corsOk = applyCors(req, res)
    if (!corsOk) {
      sendJson(res, 403, { error: 'Origin not allowed' })
      return
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    const path = (req.url || '/').split('?')[0]

    if (req.method === 'GET' && path === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        provider: provider.name,
        model: provider.model,
        configured: provider.configured,
      })
      return
    }

    if (req.method === 'GET' && path === '/api/models') {
      const fallback = () => ({
        provider: provider.name,
        defaultModel: provider.model,
        configured: provider.configured,
        models: filterAllowed([{ id: provider.model }]),
      })
      if (!provider.configured || !provider.listModels) {
        sendJson(res, 200, fallback())
        return
      }

      const cached = modelCache.get(provider.name)
      const nowMs = Date.now()
      if (cached && cached.expiresAt > nowMs) {
        sendJson(res, 200, {
          provider: provider.name,
          defaultModel: provider.model,
          configured: provider.configured,
          models: filterAllowed(cached.models),
        })
        return
      }

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), MODELS_TIMEOUT_MS)
      try {
        const liveModels = await provider.listModels(controller.signal)
        const models = filterAllowed(chatModels(liveModels, provider.model))
        modelCache.set(provider.name, { expiresAt: nowMs + MODELS_CACHE_MS, models })
        sendJson(res, 200, {
          provider: provider.name,
          defaultModel: provider.model,
          configured: provider.configured,
          models,
        })
      } catch {
        sendJson(res, 200, fallback())
      } finally {
        clearTimeout(timer)
      }
      return
    }

    if (req.method !== 'POST' || path !== '/api/plan') {
      sendJson(res, 404, { error: 'Not found' })
      return
    }

    const contentType = String(req.headers['content-type'] || '').toLowerCase()
    if (!contentType.includes('application/json')) {
      sendJson(res, 415, { error: 'Content-Type must be application/json.' })
      return
    }

    const clientIp = req.socket.remoteAddress || 'unknown'
    if (!allowRequest(clientIp)) {
      sendJson(res, 429, { error: 'Too many requests. Please wait a minute and try again.' })
      return
    }

    let body: unknown
    try {
      body = await readJsonBody(req)
    } catch (error) {
      const code = error instanceof Error ? error.message : ''
      if (code === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'Request body exceeds 12 MB.' })
        return
      }
      sendJson(res, 400, { error: 'Invalid JSON request body.' })
      return
    }

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      sendJson(res, 400, { error: 'Request body must be a JSON object.' })
      return
    }

    const record = body as Record<string, unknown>
    const inputResult = parseInput(record)
    if (!inputResult.ok) {
      sendJson(res, inputResult.status, { error: inputResult.error })
      return
    }
    const input = inputResult.input
    const safetyBlock = checkInputSafety(input.combinedText)
    if (safetyBlock) {
      sendJson(res, 400, { error: safetyBlock })
      return
    }

    const language: Language =
      record.language === 'fil' ? 'fil' : record.language === 'tl' ? 'tl' : 'en'
    let now = new Date()
    if (record.now !== undefined) {
      if (typeof record.now !== 'string' || Number.isNaN(Date.parse(record.now))) {
        sendJson(res, 400, { error: 'Field "now" must be a valid ISO timestamp.' })
        return
      }
      now = new Date(record.now)
    }

    let requestedModel: string | undefined
    if (record.model !== undefined) {
      if (typeof record.model !== 'string' || !MODEL_ID_PATTERN.test(record.model)) {
        sendJson(res, 400, { error: 'Field "model" must be a valid model id.' })
        return
      }
      if (allowedModels && !allowedModels.has(record.model)) {
        sendJson(res, 403, { error: 'Requested model is not allowed.' })
        return
      }
      requestedModel = record.model
    }
    const activeModel = requestedModel || provider.model

    // Privacy: never log or persist input.text or input.attachments.
    if (!provider.configured) {
      sendJson(res, 200, {
        plan: fallbackPlan(input.combinedText, language, now, input.imageCount),
        meta: { provider: provider.name, model: activeModel, fallback: true },
      })
      return
    }

    if (inFlight >= maxConcurrent) {
      sendJson(res, 503, { error: 'Planner is busy right now. Please try again in a few seconds.' })
      return
    }

    inFlight += 1
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const rawPlan = await provider.generateRawJson({
        text: input.combinedText,
        language,
        now,
        signal: controller.signal,
        attachments: input.attachments,
        ...(requestedModel ? { model: requestedModel } : {}),
      })
      const validated = validateAndSanitizePlan(rawPlan, language, now)
      if (!validated) {
        sendJson(res, 200, {
          plan: fallbackPlan(input.combinedText, language, now, input.imageCount),
          meta: { provider: provider.name, model: activeModel, fallback: true },
        })
        return
      }
      sendJson(res, 200, {
        plan: validated,
        meta: { provider: provider.name, model: activeModel, fallback: false },
      })
    } catch {
      sendJson(res, 200, {
        plan: fallbackPlan(input.combinedText, language, now, input.imageCount),
        meta: { provider: provider.name, model: activeModel, fallback: true },
      })
    } finally {
      inFlight = Math.max(0, inFlight - 1)
      clearTimeout(timer)
    }
  })
}
