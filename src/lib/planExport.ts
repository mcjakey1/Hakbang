import type { Language, Plan, PlanStep } from '../types'
import { formatDuration, formatShortDate } from './date'

/**
 * Portable plan export, inspired by PR #1's guide JSON download.
 * JSON keeps the full editable plan; Markdown is a printable checklist.
 */

export type PlanExportFormat = 'json' | 'markdown'

export interface PlanExportOptions {
  language?: Language
  includeClarification?: boolean
}

function firstFilled(...values: Array<string | undefined>): string {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim() ?? ''
}

export function stepTitle(step: PlanStep, language: Language): string {
  if (language === 'fil') return firstFilled(step.titleFil, step.titleEn)
  if (language === 'tl') return firstFilled(step.titleTl, step.titleEn)
  return firstFilled(step.titleEn, step.titleTl)
}

export function stepDetail(step: PlanStep, language: Language): string {
  if (language === 'fil') return firstFilled(step.detailFil, step.detailEn)
  if (language === 'tl') return firstFilled(step.detailTl, step.detailEn)
  return firstFilled(step.detailEn, step.detailTl)
}

/** JSON is the round-trip format: every field in src/types.ts is preserved. */
export function planToJson(plan: Plan): string {
  return JSON.stringify(plan, null, 2)
}

export function planToMarkdown(plan: Plan, options: PlanExportOptions = {}): string {
  const language = options.language ?? plan.language
  const requirements = plan.confirmedRequirements ?? []
  const uncertainties = plan.uncertainties ?? []
  const notes = plan.notes ?? []
  const detected = plan.detected ?? {}
  const lines: string[] = [`# ${plan.title}`, '']

  const meta = [`Due ${plan.dueDate}`, plan.kind, `confidence: ${plan.confidence}`]
  if (detected.words) meta.push(`${detected.words} words`)
  if (detected.sources) meta.push(`${detected.sources} sources`)
  lines.push(`_${meta.join(' · ')}_`, '')

  if (requirements.length) {
    lines.push('## Confirmed requirements', '')
    for (const requirement of requirements) lines.push(`- ${requirement}`)
    lines.push('')
  }

  if (uncertainties.length) {
    lines.push('## To clarify', '')
    for (const uncertainty of uncertainties) lines.push(`- ${uncertainty}`)
    lines.push('')
  }

  const groups = new Map<string, PlanStep[]>()
  for (const step of plan.steps) {
    const group = step.group?.trim() || 'Steps'
    const list = groups.get(group) ?? []
    list.push(step)
    groups.set(group, list)
  }
  const orderedGroups = [
    ...(plan.taskGroups ?? []).filter((group) => groups.has(group)),
    ...[...groups.keys()].filter((group) => !(plan.taskGroups ?? []).includes(group)),
  ]

  lines.push('## Checklist', '')
  for (const group of orderedGroups) {
    if (orderedGroups.length > 1 || group !== 'Steps') lines.push(`### ${group}`, '')
    for (const step of groups.get(group) ?? []) {
      const done = step.done ? 'x' : ' '
      const time = [formatShortDate(step.date, language), step.time, formatDuration(step.minutes)]
        .filter(Boolean)
        .join(' · ')
      lines.push(`- [${done}] **${stepTitle(step, language)}** — ${time}`)
      const detail = stepDetail(step, language)
      if (detail) lines.push(`  ${detail}`)
    }
    lines.push('')
  }

  if (notes.length) {
    lines.push('## Notes', '')
    for (const note of notes) lines.push(`- ${note}`)
    lines.push('')
  }

  if (options.includeClarification !== false) {
    const clarification = plan.clarificationMessage ?? { en: '', fil: '', tl: '' }
    const message = clarification[language] || clarification.en
    if (message.trim()) lines.push('## Clarification message', '', message.trim(), '')
  }

  lines.push('_Exported from Hakbang. Coursework stays in the browser tab._')

  return lines.join('\n')
}

export function planFileName(plan: Plan, format: PlanExportFormat): string {
  const slug = plan.title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
  return `hakbang-${slug || 'plan'}.${format === 'json' ? 'json' : 'md'}`
}

export function planToText(plan: Plan, format: PlanExportFormat, options: PlanExportOptions = {}): string {
  return format === 'json' ? planToJson(plan) : planToMarkdown(plan, options)
}

/** Browser-only download. Returns the file name for a confirmation message. */
export function downloadPlan(
  plan: Plan,
  format: PlanExportFormat,
  options: PlanExportOptions = {},
): string {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Downloads need a browser.')
  }
  const fileName = planFileName(plan, format)
  const blob = new Blob([planToText(plan, format, options)], {
    type: format === 'json' ? 'application/json' : 'text/markdown',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return fileName
}
