import type {
  ClarificationMessage,
  Language,
  Phase,
  Plan,
  PlanAttachment,
  PlanKind,
  PlanStep,
} from '../types'
import { buildPlan } from './planner'

export const MAX_INPUT_CHARS = 20_000
export const MAX_ATTACHMENTS = 4
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const MAX_TOTAL_TEXT_CHARS = 20_000
export const MAX_TASK_GROUPS = 12
export const DEFAULT_TIMEOUT_MS = 20_000
export const MODELS_TIMEOUT_MS = 8_000
export const MODEL_ID_PATTERN = /^[a-zA-Z0-9._:/-]{1,100}$/
const DEFAULT_API_BASE = ''
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/i
const LOOPBACK_URL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i

const VALID_KINDS = new Set<PlanKind>(['essay', 'presentation', 'problemset', 'exam', 'project'])
const VALID_PHASES = new Set<Phase>(['clarify', 'gather', 'make', 'check', 'submit', 'exam'])
const VALID_CONFIDENCE = new Set<Plan['confidence']>(['high', 'medium', 'low'])
const VALID_LANGUAGES = new Set<Language>(['en', 'fil', 'tl'])

const GROUP_BY_PHASE: Record<Phase, string> = {
  clarify: 'Clarify',
  gather: 'Research & Reading',
  make: 'Drafting',
  check: 'Review',
  submit: 'Submission',
  exam: 'Quiz Prep',
}

const ALLOWED_PLAN_KEYS = new Set([
  'version',
  'title',
  'kind',
  'dueDate',
  'createdAt',
  'language',
  'confidence',
  'steps',
  'notes',
  'detected',
  'confirmedRequirements',
  'uncertainties',
  'clarificationMessage',
  'taskGroups',
])

const ALLOWED_STEP_KEYS = new Set([
  'id',
  'titleEn',
  'titleFil',
  'titleTl',
  'detailEn',
  'detailFil',
  'detailTl',
  'minutes',
  'date',
  'time',
  'phase',
  'done',
  'started',
  'first',
  'generated',
  'group',
  'priority',
])

const ALLOWED_DETECTED_KEYS = new Set(['words', 'sources', 'format', 'examDate'])
const ALLOWED_CLARIFICATION_KEYS = new Set(['en', 'fil', 'tl'])

// Safeguard: reject clinical/diagnostic keys or shaming/diagnostic language anywhere in the plan.
const FORBIDDEN_KEY_PATTERN =
  /diagnos|adhd|autis|disorder|screen|clinical|symptom|impairment|severity|prognos|medicat|gpa|riskscore/i

const FORBIDDEN_TEXT_PATTERN =
  /\b(adhd|autism|autistic|diagnos(?:is|ed|tic|e)|clinical\s+(?:assessment|judgment|score|evaluation)|screening\s+score|disorder|lazy|procrastinat(?:or|ing\s+again))\b/i

const GUESS_NOTE_DEFAULT = 'Time estimates are guesses, not deadlines. Edit any step to fit your day.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasForbiddenKeys(obj: Record<string, unknown>, allowed: Set<string>): boolean {
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEY_PATTERN.test(key) || !allowed.has(key)) return true
  }
  return false
}

function stripControlChars(input: string): string {
  let out = ''
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i)
    out += code < 32 || code === 127 ? ' ' : input[i]
  }
  return out
}

export function sanitizeText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const cleaned = stripControlChars(value)
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return null
  if (FORBIDDEN_TEXT_PATTERN.test(cleaned)) return null
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trim() : cleaned
}

function sanitizeTextList(value: unknown, maxItems: number, maxLength: number): string[] | null {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length > maxItems) return null
  const out: string[] = []
  for (const item of value) {
    const cleaned = sanitizeText(item, maxLength)
    if (!cleaned) return null
    out.push(cleaned)
  }
  return out
}

export function isValidISODate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}

function isValidTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

function parsePositiveInt(value: unknown, max: number): number | undefined | null {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) return null
  if (value < 1 || value > max) return null
  return value
}

function defaultClarification(title: string): ClarificationMessage {
  return {
    en: `Hi Professor,\n\nI want to confirm that I understood the requirements for “${title}.” Could you let me know if I missed anything?\n\nThank you.`,
    fil: `Magandang araw po,\n\nGusto ko lang po siguraduhin na naintindihan ko ang mga requirement para sa “${title}.” Maaari po bang sabihin kung may nakalimutan ako?\n\nMaraming salamat po.`,
    tl: `Hi po,\n\nGusto ko lang i-confirm kung tama ang pagkakaintindi ko sa requirements para sa “${title}.” Pwede po bang sabihin kung may namiss ako?\n\nThank you po.`,
  }
}

function sanitizeMultilineText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.replace(/\r\n?/g, '\n')
  let out = ''
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i)
    if (normalized[i] === '\n') out += '\n'
    else out += code < 32 || code === 127 ? ' ' : normalized[i]
  }
  const cleaned = out
    .replace(/<[^>]*>/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!cleaned) return null
  if (FORBIDDEN_TEXT_PATTERN.test(cleaned)) return null
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trim() : cleaned
}

function sanitizeClarification(value: unknown, title: string): ClarificationMessage | null {
  if (value === undefined || value === null) return defaultClarification(title)
  if (!isRecord(value) || hasForbiddenKeys(value, ALLOWED_CLARIFICATION_KEYS)) return null
  const en = sanitizeMultilineText(value.en, 1400)
  const fil = sanitizeMultilineText(value.fil, 1400)
  const tl = sanitizeMultilineText(value.tl, 1400)
  if (!en || !fil || !tl) return null
  return { en, fil, tl }
}

export function validateAndSanitizePlan(
  raw: unknown,
  fallbackLanguage: Language,
  now = new Date(),
): Plan | null {
  if (!isRecord(raw)) return null
  if (hasForbiddenKeys(raw, ALLOWED_PLAN_KEYS)) return null
  if (raw.version !== 1) return null

  const title = sanitizeText(raw.title, 160)
  if (!title) return null

  if (typeof raw.kind !== 'string' || !VALID_KINDS.has(raw.kind as PlanKind)) return null
  const kind = raw.kind as PlanKind

  if (!isValidISODate(raw.dueDate)) return null
  const dueDate = raw.dueDate

  const language: Language =
    typeof raw.language === 'string' && VALID_LANGUAGES.has(raw.language as Language)
      ? (raw.language as Language)
      : fallbackLanguage

  if (typeof raw.confidence !== 'string' || !VALID_CONFIDENCE.has(raw.confidence as Plan['confidence'])) {
    return null
  }
  const confidence = raw.confidence as Plan['confidence']

  let createdAt = now.toISOString()
  if (raw.createdAt !== undefined) {
    if (typeof raw.createdAt !== 'string' || Number.isNaN(Date.parse(raw.createdAt))) return null
    createdAt = new Date(raw.createdAt).toISOString()
  }

  if (!Array.isArray(raw.steps) || raw.steps.length < 2 || raw.steps.length > 15) return null

  const seenIds = new Set<string>()
  const steps: PlanStep[] = []
  let firstCount = 0

  for (const [index, item] of raw.steps.entries()) {
    if (!isRecord(item) || hasForbiddenKeys(item, ALLOWED_STEP_KEYS)) return null

    const id = sanitizeText(item.id, 64)
    const titleEn = sanitizeText(item.titleEn, 140)
    const titleTl = sanitizeText(item.titleTl, 140)
    const detailEn = sanitizeText(item.detailEn, 500)
    const detailTl = sanitizeText(item.detailTl, 500)
    if (!id || !titleEn || !titleTl || !detailEn || !detailTl) return null
    if (seenIds.has(id)) return null
    seenIds.add(id)

    const titleFil = item.titleFil === undefined ? titleTl : sanitizeText(item.titleFil, 140)
    const detailFil = item.detailFil === undefined ? detailTl : sanitizeText(item.detailFil, 500)
    if (!titleFil || !detailFil) return null

    if (
      typeof item.minutes !== 'number' ||
      !Number.isFinite(item.minutes) ||
      !Number.isInteger(item.minutes) ||
      item.minutes < 1 ||
      item.minutes > 240
    ) {
      return null
    }

    if (!isValidISODate(item.date)) return null
    const time = item.time === undefined ? '18:00' : item.time
    if (!isValidTime(time)) return null

    if (typeof item.phase !== 'string' || !VALID_PHASES.has(item.phase as Phase)) return null
    if (item.done !== undefined && typeof item.done !== 'boolean') return null
    if (item.started !== undefined && typeof item.started !== 'boolean') return null
    if (item.first !== undefined && typeof item.first !== 'boolean') return null
    if (item.generated !== undefined && typeof item.generated !== 'boolean') return null

    const phase = item.phase as Phase
    const group = item.group === undefined ? GROUP_BY_PHASE[phase] : sanitizeText(item.group, 60)
    if (!group) return null

    const parsedPriority = parsePositiveInt(item.priority, 99)
    if (parsedPriority === null) return null
    const priority = parsedPriority ?? index + 1

    const isFirst = Boolean(item.first)
    if (isFirst) {
      firstCount += 1
      if (item.minutes > 10) return null
    }

    steps.push({
      id,
      titleEn,
      titleFil,
      titleTl,
      detailEn,
      detailFil,
      detailTl,
      minutes: item.minutes,
      date: item.date,
      time,
      phase,
      done: Boolean(item.done),
      started: Boolean(item.started),
      ...(isFirst ? { first: true } : {}),
      generated: item.generated ?? true,
      group,
      priority,
    })
  }

  // Require exactly one first step, placed first, and <= 10 minutes.
  if (firstCount !== 1 || !steps[0]?.first) return null

  const notes: string[] = []
  if (raw.notes !== undefined) {
    if (!Array.isArray(raw.notes)) return null
    for (const noteItem of raw.notes) {
      const cleaned = sanitizeText(noteItem, 280)
      if (!cleaned) return null
      notes.push(cleaned)
    }
  }
  if (!notes.some((note) => /\bguess(es)?\b|\bestimate/i.test(note))) {
    notes.unshift(GUESS_NOTE_DEFAULT)
  }

  const confirmedRequirements = sanitizeTextList(raw.confirmedRequirements, 20, 240)
  if (confirmedRequirements === null) return null
  const uncertainties = sanitizeTextList(raw.uncertainties, 12, 240)
  if (uncertainties === null) return null
  const clarificationMessage = sanitizeClarification(raw.clarificationMessage, title)
  if (!clarificationMessage) return null

  const detected: Plan['detected'] = {}
  if (raw.detected !== undefined) {
    if (!isRecord(raw.detected) || hasForbiddenKeys(raw.detected, ALLOWED_DETECTED_KEYS)) return null
    const words = parsePositiveInt(raw.detected.words, 100_000)
    const sources = parsePositiveInt(raw.detected.sources, 500)
    if (words === null || sources === null) return null
    if (words !== undefined) detected.words = words
    if (sources !== undefined) detected.sources = sources

    if (raw.detected.format !== undefined && raw.detected.format !== null) {
      const format = sanitizeText(raw.detected.format, 60)
      if (!format) return null
      detected.format = format
    }

    if (raw.detected.examDate !== undefined && raw.detected.examDate !== null) {
      if (!isValidISODate(raw.detected.examDate)) return null
      detected.examDate = raw.detected.examDate
    }
  }

  const providedGroups = sanitizeTextList(raw.taskGroups, MAX_TASK_GROUPS, 60)
  if (providedGroups === null) return null
  const stepGroups = steps
    .map((step) => step.group)
    .filter((group): group is string => Boolean(group))
  const taskGroups = [...new Set([...providedGroups, ...stepGroups])].slice(0, MAX_TASK_GROUPS)

  return {
    version: 1,
    title,
    kind,
    dueDate,
    createdAt,
    language,
    confidence,
    steps,
    notes,
    detected,
    confirmedRequirements,
    uncertainties,
    clarificationMessage,
    taskGroups,
  }
}

export interface LLMPlanOptions {
  endpoint?: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
  attachments?: PlanAttachment[]
  model?: string
  signal?: AbortSignal
}

export interface LLMPlanResult {
  plan: Plan
  fallback: boolean
  provider?: string
  model?: string
}

export interface AvailableModels {
  provider: string
  defaultModel: string
  configured: boolean
  models: Array<{ id: string }>
}

export function resolveApiBase(configured?: string, pageHostname?: string): string {
  const base = configured?.trim().replace(/\/+$/, '') || DEFAULT_API_BASE
  if (!base) return ''
  if (pageHostname && !LOOPBACK_HOST.test(pageHostname) && LOOPBACK_URL.test(base)) {
    return ''
  }
  return base
}

function apiBase(): string {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env
  const hostname = (globalThis as { location?: { hostname?: string } }).location?.hostname
  return resolveApiBase(env?.VITE_API_URL, hostname)
}

function defaultEndpoint(): string {
  return `${apiBase()}/api/plan`
}

function defaultModelsEndpoint(): string {
  return `${apiBase()}/api/models`
}

function emptyModels(): AvailableModels {
  return { provider: 'unknown', defaultModel: '', configured: false, models: [] }
}

export async function fetchAvailableModels(
  endpoint?: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = MODELS_TIMEOUT_MS,
): Promise<AvailableModels> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(endpoint ?? defaultModelsEndpoint(), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return emptyModels()
    const payload: unknown = await response.json()
    if (!isRecord(payload)) return emptyModels()

    const provider = typeof payload.provider === 'string' ? payload.provider : 'unknown'
    const defaultModel =
      typeof payload.defaultModel === 'string' && MODEL_ID_PATTERN.test(payload.defaultModel)
        ? payload.defaultModel
        : ''
    const configured = payload.configured === true
    const models: Array<{ id: string }> = []
    const seen = new Set<string>()
    if (Array.isArray(payload.models)) {
      for (const item of payload.models) {
        const id = typeof item === 'string' ? item : isRecord(item) && typeof item.id === 'string' ? item.id : ''
        if (!id || !MODEL_ID_PATTERN.test(id) || seen.has(id)) continue
        seen.add(id)
        models.push({ id })
        if (models.length >= 100) break
      }
    }
    if (models.length === 0 && defaultModel) models.push({ id: defaultModel })
    return { provider, defaultModel, configured, models }
  } catch {
    return emptyModels()
  } finally {
    clearTimeout(timer)
  }
}

function textAttachmentChars(attachments: PlanAttachment[]): number {
  return attachments.reduce((total, attachment) => {
    return attachment.kind === 'text' ? total + attachment.content.length : total
  }, 0)
}

export async function generatePlanWithLLM(
  text: string,
  language: Language,
  now = new Date(),
  options: LLMPlanOptions = {},
): Promise<LLMPlanResult> {
  const attachments = options.attachments ?? []
  if (attachments.length > MAX_ATTACHMENTS) {
    throw new RangeError(`Attach at most ${MAX_ATTACHMENTS} files.`)
  }
  if (text.length + textAttachmentChars(attachments) > MAX_TOTAL_TEXT_CHARS) {
    throw new RangeError(`Input exceeds ${MAX_TOTAL_TEXT_CHARS.toLocaleString()} characters.`)
  }
  if (!text.trim() && attachments.length === 0) {
    throw new RangeError('Paste an assignment or attach an image or text file.')
  }
  if (options.model !== undefined && !MODEL_ID_PATTERN.test(options.model)) {
    throw new RangeError('Invalid model id.')
  }

  const fetchImpl = options.fetchImpl ?? fetch
  const endpoint = options.endpoint ?? defaultEndpoint()
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()
  if (options.signal?.aborted) {
    controller.abort()
  } else {
    options.signal?.addEventListener('abort', onExternalAbort, { once: true })
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        language,
        now: now.toISOString(),
        attachments,
        ...(options.model ? { model: options.model } : {}),
      }),
      signal: controller.signal,
    })

    if (response.status === 413) {
      throw new RangeError(`Input exceeds ${MAX_TOTAL_TEXT_CHARS.toLocaleString()} characters.`)
    }

    if (!response.ok) {
      return { plan: buildPlan(text, language, now), fallback: true }
    }

    const payload: unknown = await response.json()
    if (!isRecord(payload)) {
      return { plan: buildPlan(text, language, now), fallback: true }
    }

    const validated = validateAndSanitizePlan(payload.plan, language, now)
    if (!validated) {
      return { plan: buildPlan(text, language, now), fallback: true }
    }

    const meta = isRecord(payload.meta) ? payload.meta : undefined
    const fallback = meta?.fallback === true
    const provider = typeof meta?.provider === 'string' ? meta.provider : undefined
    const model = typeof meta?.model === 'string' ? meta.model : undefined

    return { plan: validated, fallback, provider, model }
  } catch (error) {
    if (error instanceof RangeError) throw error
    if (options.signal?.aborted) {
      throw new DOMException('Cancelled', 'AbortError')
    }
    return { plan: buildPlan(text, language, now), fallback: true }
  } finally {
    options.signal?.removeEventListener('abort', onExternalAbort)
    clearTimeout(timer)
  }
}
