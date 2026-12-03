import type { ClarificationMessage, Language, Phase, Plan, PlanKind, PlanStep } from '../types'
import { addDays, daysBetween, startOfDay, toISO } from './date'

const MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
}

const GROUP_BY_PHASE: Record<Phase, string> = {
  clarify: 'Clarify',
  gather: 'Research & Reading',
  make: 'Drafting',
  check: 'Review',
  submit: 'Submission',
  exam: 'Quiz Prep',
}

interface UncertaintyText {
  en: string
  fil: string
  tl: string
}

interface DateHit {
  date: Date
  index: number
  raw: string
  context: string
}

interface Details {
  words?: number
  sources?: number
  format?: string
  pages?: number
  group: boolean
  presentationMinutes?: number
}

interface Deadline {
  date: Date
  found: boolean
  past: boolean
}

export interface BuildPlanResult {
  plan: Plan
}

function uid(): string {
  return globalThis.crypto?.randomUUID?.() ?? `step-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function safeDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month, day)
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null
  return date
}

function withYear(month: number, day: number, year: number | undefined, now: Date): Date | null {
  let date = safeDate(year ?? now.getFullYear(), month, day)
  if (!date) return null
  if (year === undefined) {
    const today = startOfDay(now)
    if (date.getTime() < today.getTime() - 30 * 86_400_000) {
      date = safeDate(now.getFullYear() + 1, month, day)
    }
  }
  return date
}

function collectDateHits(text: string, now: Date): DateHit[] {
  const hits: DateHit[] = []
  const monthPattern =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?/gi

  for (const match of text.matchAll(monthPattern)) {
    const month = MONTHS[match[1].slice(0, 3).toLowerCase()]
    const day = Number(match[2])
    const year = match[3] ? Number(match[3]) : undefined
    const date = withYear(month, day, year, now)
    if (!date || match.index === undefined) continue
    hits.push({
      date,
      index: match.index,
      raw: match[0],
      context: text.slice(Math.max(0, match.index - 80), match.index + match[0].length + 80),
    })
  }

  const isoPattern = /\b(20\d{2})-(\d{2})-(\d{2})\b/g
  for (const match of text.matchAll(isoPattern)) {
    const date = safeDate(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    if (!date || match.index === undefined) continue
    if (date.getTime() < startOfDay(now).getTime() - 30 * 86_400_000) continue
    hits.push({
      date,
      index: match.index,
      raw: match[0],
      context: text.slice(Math.max(0, match.index - 80), match.index + match[0].length + 80),
    })
  }

  const numericPattern = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g
  for (const match of text.matchAll(numericPattern)) {
    if (match.index === undefined) continue
    const context = text.slice(Math.max(0, match.index - 60), match.index + match[0].length + 60)
    if (!/\b(due|deadline|submit|turn in|by|on or before|quiz|exam|test)\b/i.test(context)) continue
    const month = Number(match[1]) - 1
    const day = Number(match[2])
    let year = match[3] ? Number(match[3]) : undefined
    if (year !== undefined && year < 100) year += 2000
    const date = withYear(month, day, year, now)
    if (!date) continue
    hits.push({ date, index: match.index, raw: match[0], context })
  }

  const relativePattern = /\bin\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(day|days|week|weeks)\b/gi
  for (const match of text.matchAll(relativePattern)) {
    if (match.index === undefined) continue
    const amount = Number(match[1]) || NUMBER_WORDS[match[1].toLowerCase()] || 1
    const days = match[2].toLowerCase().startsWith('week') ? amount * 7 : amount
    hits.push({
      date: addDays(startOfDay(now), days),
      index: match.index,
      raw: match[0],
      context: text.slice(Math.max(0, match.index - 70), match.index + match[0].length + 70),
    })
  }

  const weekdayPattern =
    /\b(?:due|deadline|submit|by)\s+(?:on\s+)?(this\s+|next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi
  for (const match of text.matchAll(weekdayPattern)) {
    if (match.index === undefined) continue
    const target = WEEKDAYS[match[2].toLowerCase()]
    let delta = (target - now.getDay() + 7) % 7
    if (delta === 0 || match[1]?.toLowerCase().trim() === 'next') delta += 7
    hits.push({
      date: addDays(startOfDay(now), delta),
      index: match.index,
      raw: match[0],
      context: text.slice(Math.max(0, match.index - 70), match.index + match[0].length + 70),
    })
  }

  if (/\btomorrow\b/i.test(text)) {
    const index = text.toLowerCase().indexOf('tomorrow')
    hits.push({
      date: addDays(startOfDay(now), 1),
      index,
      raw: 'tomorrow',
      context: text.slice(Math.max(0, index - 60), index + 70),
    })
  }

  return hits
}

export function detectKind(text: string): PlanKind {
  const t = text.toLowerCase()
  if (/\b(presentation|slide deck|slides|deck|report to the class|panel discussion)\b/.test(t)) {
    return 'presentation'
  }
  if (/\b(problem set|homework|exercises|worksheet|problem \d+)\b/.test(t)) {
    return 'problemset'
  }
  if (/\b(paper|essay|research|case study|thesis|term paper|reflection paper)\b/.test(t)) {
    return 'essay'
  }
  if (/\b(exam|quiz|midterm|final test|final exam)\b/.test(t)) {
    return 'exam'
  }
  return 'project'
}

export function findDeadline(text: string, now: Date, kind: PlanKind): Deadline {
  const today = startOfDay(now)
  const hits = collectDateHits(text, now)

  if (hits.length === 0) {
    return { date: addDays(today, 14), found: false, past: false }
  }

  const scored = hits.map((hit) => {
    const context = hit.context.toLowerCase()
    const near = text
      .slice(Math.max(0, hit.index - 30), hit.index + hit.raw.length + 30)
      .toLowerCase()
    let score = 0
    if (/\b(due|deadline|submit|turn in|on or before|pass)\b/.test(context)) score += 6
    if (/\b(due|deadline)\b/.test(near)) score += 4
    if (/\b(quiz|exam|test|midterm|final)\b/.test(near) && kind !== 'exam') score -= 6
    if (hit.date.getTime() >= today.getTime()) score += 1
    return { ...hit, score }
  })

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return b.date.getTime() - a.date.getTime()
  })

  const best = scored[0]
  if (best.score <= 0) {
    return { date: addDays(today, 14), found: false, past: false }
  }
  const past = best.date.getTime() < today.getTime()
  if (past) {
    return { date: addDays(today, 7), found: true, past: true }
  }
  return { date: startOfDay(best.date), found: true, past: false }
}

export function findExamDate(text: string, now: Date): Date | null {
  const hits = collectDateHits(text, now)
  const today = startOfDay(now)
  for (const hit of hits) {
    const near = text
      .slice(Math.max(0, hit.index - 90), hit.index + hit.raw.length + 90)
      .toLowerCase()
    if (/\b(quiz|exam|midterm|test|final)\b/.test(near) && hit.date.getTime() > today.getTime()) {
      return startOfDay(hit.date)
    }
  }
  return null
}

function parseDetails(text: string): Details {
  const wordsMatch = text.match(/\b(\d[\d,]{0,4})\s*[-–]?\s*(?:words?|salita)\b/i)
  const sourcesMatch =
    text.match(/\b(\d{1,2})\s*(?:sources?|references?|citations?)\b/i) ??
    text.match(/\b(?:at least|minimum(?: of)?)\s+(\d{1,2})\s+(?:sources?|references?)\b/i)
  const formatMatch = text.match(/\b(APA|MLA|Chicago|IEEE|Harvard)\b(?:\s*(\d))?/i)
  const pagesMatch = text.match(/\b(\d{1,3})\s*(?:pages?|pahina)\b/i)
  const presentationMatch = text.match(/\b(\d{1,2})\s*(?:minutes?|mins?)\b/i)

  return {
    words: wordsMatch ? Number(wordsMatch[1].replace(/,/g, '')) : undefined,
    sources: sourcesMatch ? Number(sourcesMatch[1]) : undefined,
    format: formatMatch ? `${formatMatch[1].toUpperCase()}${formatMatch[2] ? ` ${formatMatch[2]}` : ''}` : undefined,
    pages: pagesMatch ? Number(pagesMatch[1]) : undefined,
    group: /\b(group|team|partner|members)\b/i.test(text),
    presentationMinutes: presentationMatch ? Number(presentationMatch[1]) : undefined,
  }
}

function requirementLine(details: Details): string {
  const parts: string[] = []
  if (details.words) parts.push(`${details.words.toLocaleString('en-US')} words`)
  if (details.pages) parts.push(`${details.pages} pages`)
  if (details.sources) parts.push(`${details.sources} sources`)
  if (details.format) parts.push(details.format)
  if (details.presentationMinutes) parts.push(`${details.presentationMinutes} min talk`)
  return parts.length ? `Target: ${parts.join(' · ')}.` : ''
}

function cleanLine(line: string): string {
  return line
    .replace(/^[#>*–—\s-]+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/\s+/g, ' ')
    .replace(/[.;:,]+$/, '')
    .trim()
}

function extractTitle(text: string, kind: PlanKind): string {
  const lines = text
    .split('\n')
    .map(cleanLine)
    .filter((line) => line.length >= 6 && line.length <= 110)
    .filter((line) => !/^(due|deadline|submit|write|use|there is|note|instructions?)\b/i.test(line))

  const keyed = lines.find((line) =>
    /(paper|essay|project|presentation|problem set|assignment|report|portfolio|case study|exam|quiz)\b/i.test(line),
  )
  const chosen = keyed ?? lines[0]
  if (chosen) return chosen.length > 92 ? `${chosen.slice(0, 89).trim()}…` : chosen

  const labels: Record<PlanKind, string> = {
    essay: 'Writing plan',
    presentation: 'Presentation plan',
    problemset: 'Problem set plan',
    exam: 'Exam prep plan',
    project: 'Project plan',
  }
  return labels[kind]
}

interface StepInput {
  phase: Phase
  titleEn: string
  titleFil?: string
  titleTl: string
  detailEn: string
  detailFil?: string
  detailTl: string
  minutes: number
  date: string
  first?: boolean
  time?: string
  group?: string
  priority?: number
}

function makeStep(input: StepInput): PlanStep {
  return {
    id: uid(),
    titleEn: input.titleEn,
    titleFil: input.titleFil ?? input.titleTl,
    titleTl: input.titleTl,
    detailEn: input.detailEn,
    detailFil: input.detailFil ?? input.detailTl,
    detailTl: input.detailTl,
    minutes: input.minutes,
    date: input.date,
    time: input.time ?? '18:00',
    phase: input.phase,
    done: false,
    started: false,
    first: input.first,
    generated: true,
    group: input.group ?? GROUP_BY_PHASE[input.phase],
    priority: input.priority,
  }
}

function essaySteps(at: (fraction: number) => string, details: Details): PlanStep[] {
  const target = requirementLine(details)
  const sourceCount = details.sources ?? 3
  const draftMinutes = details.words
    ? Math.min(90, Math.max(35, Math.round(details.words / 18 / 5) * 5))
    : details.pages
      ? Math.min(90, Math.max(35, details.pages * 15))
      : 60

  return [
    makeStep({
      phase: 'clarify',
      titleEn: 'Open the brief and mark the real deadline',
      titleFil: 'Buksan ang brief at markahan ang tunay na deadline',
      titleTl: 'Buksan ang brief at markahan ang totoong deadline',
      detailEn: `Write down the deadline, format, word count, and what “done” means. Nothing else. ${target}`.trim(),
      detailFil: `Isulat ang deadline, format, bilang ng salita, at kung ano ang ibig sabihin ng “tapos na.” Wala nang iba. ${target}`.trim(),
      detailTl: `Isulat ang deadline, format, word count, at kung ano ang ibig sabihin ng “tapos na.” Wala nang iba. ${target}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Write the one-sentence goal',
      titleFil: 'Isulat ang layunin sa isang pangungusap',
      titleTl: 'Isulat ang goal sa isang sentence',
      detailEn: 'Finish this line: “This paper needs to show that ___.” If you cannot, re-read only the brief.',
      detailFil: 'Tapusin ang linyang ito: “Kailangang ipakita ng papel na ito na ___.” Kung hindi mo kaya, basahin muli ang brief.',
      detailTl: 'Tapusin ang linyang ito: “Kailangang ipakita ng papel na ito na ___.” Kung hindi kaya, basahin ulit ang brief.',
      minutes: 10,
      date: at(0.06),
    }),
    makeStep({
      phase: 'gather',
      titleEn: `Collect ${sourceCount} sources without reading them fully`,
      titleFil: `Ipunin ang ${sourceCount} sources nang hindi binabasa nang buo`,
      titleTl: `Ipunin ang ${sourceCount} sources nang hindi binabasa nang buo`,
      detailEn: `Save ${sourceCount} sources. Read only the abstract and one paragraph each. Stop when you have enough.`,
      detailFil: `I-save ang ${sourceCount} sources. Basahin lamang ang abstract at isang talata sa bawat isa. Tumigil kapag sapat na.`,
      detailTl: `I-save ang ${sourceCount} sources. Basahin lang ang abstract at isang paragraph bawat isa. Tigil kapag sapat na.`,
      minutes: Math.min(45, Math.max(20, sourceCount * 5)),
      date: at(0.2),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Build a rough three-part outline',
      titleFil: 'Gumawa ng magaspang na outline na may tatlong bahagi',
      titleTl: 'Gumawa ng rough na outline na tatlong bahagi',
      detailEn: 'Intro, evidence, and your reflection. One line each. Ugly is fine.',
      detailFil: 'Panimula, ebidensya, at repleksyon. Isang linya bawat isa. Okay lang kahit magulo.',
      detailTl: 'Intro, ebidensya, at repleksyon. Isang linya bawat isa. Okay lang kahit magulo.',
      minutes: 25,
      date: at(0.36),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Write the ugly first draft',
      titleFil: 'Isulat ang unang draft kahit magulo',
      titleTl: 'Isulat ang pangit na first draft',
      detailEn: `Write from start to end. No editing until the last sentence.${details.words ? ` Aim for ${details.words.toLocaleString('en-US')} words.` : ''}`,
      detailFil: `Isulat mula simula hanggang dulo. Bawal mag-edit hanggang sa huling pangungusap.${details.words ? ` Target: ${details.words.toLocaleString('en-US')} salita.` : ''}`,
      detailTl: `Isulat mula simula hanggang dulo. Bawal mag-edit hanggang huling sentence.${details.words ? ` Target: ${details.words.toLocaleString('en-US')} words.` : ''}`,
      minutes: draftMinutes,
      date: at(0.58),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Check it against the brief',
      titleFil: 'I-check ito laban sa brief',
      titleTl: 'I-check laban sa brief',
      detailEn: `Word count, ${sourceCount} sources, ${details.format ?? 'required format'}, reflection. Fix the biggest gap first.`,
      detailFil: `Bilang ng salita, ${sourceCount} sources, ${details.format ?? 'required format'}, repleksyon. Unahin ang pinakamalaking kulang.`,
      detailTl: `Word count, ${sourceCount} sources, ${details.format ?? 'required format'}, repleksyon. Unahin ang pinakamalaking kulang.`,
      minutes: 25,
      date: at(0.82),
    }),
    makeStep({
      phase: 'submit',
      titleEn: 'Submit early and keep the receipt',
      titleFil: 'I-submit nang maaga at itago ang resibo',
      titleTl: 'I-submit nang maaga at itago ang resibo',
      detailEn: 'Turn it in, then screenshot the confirmation. Do not keep editing after submitting.',
      detailFil: 'I-submit, pagkatapos i-screenshot ang confirmation. Huwag nang mag-edit pagkatapos.',
      detailTl: 'I-submit, tapos i-screenshot ang confirmation. Huwag nang mag-edit pagkatapos.',
      minutes: 10,
      date: at(1),
      time: '09:00',
    }),
  ]
}

function presentationSteps(at: (fraction: number) => string, details: Details, group: boolean): PlanStep[] {
  const steps = [
    makeStep({
      phase: 'clarify',
      titleEn: 'Open the brief and mark what the audience must remember',
      titleFil: 'Buksan ang brief at markahan ang dapat matandaan ng audience',
      titleTl: 'Buksan ang brief at markahan ang dapat matandaan ng audience',
      detailEn: `Write the deadline, time limit, and required format. ${requirementLine(details)}`.trim(),
      detailFil: `Isulat ang deadline, time limit, at required format. ${requirementLine(details)}`.trim(),
      detailTl: `Isulat ang deadline, time limit, at required format. ${requirementLine(details)}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Write the one-sentence point',
      titleFil: 'Isulat ang pangunahing punto sa isang pangungusap',
      titleTl: 'Isulat ang punto sa isang sentence',
      detailEn: 'If the audience remembers one thing, what is it? Put it at the top of your notes.',
      detailFil: 'Kung isang bagay lang ang matatandaan ng audience, ano ito? Ilagay sa taas ng notes mo.',
      detailTl: 'Kung isang bagay lang ang matatandaan ng audience, ano ito? Ilagay sa taas ng notes mo.',
      minutes: 10,
      date: at(0.06),
    }),
    makeStep({
      phase: 'gather',
      titleEn: 'Choose three pieces of evidence',
      titleFil: 'Pumili ng tatlong piraso ng ebidensya',
      titleTl: 'Pumili ng tatlong ebidensya',
      detailEn: 'One example, one number, and one story is enough. Do not build a wall of text.',
      detailFil: 'Isang halimbawa, isang numero, at isang kwento ay sapat na. Huwag gawing pader ng teksto.',
      detailTl: 'Isang example, isang numero, at isang kwento ay sapat na. Huwag gawing pader ng text.',
      minutes: 20,
      date: at(0.18),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Make the slide skeleton',
      titleFil: 'Gumawa ng skeleton ng slides',
      titleTl: 'Gawin ang skeleton ng slides',
      detailEn: 'One idea per slide. Start with the title, three evidence slides, and a closing ask.',
      detailFil: 'Isang ideya bawat slide. Simulan sa title, tatlong evidence slides, at closing ask.',
      detailTl: 'Isang idea bawat slide. Simulan sa title, tatlong evidence slides, at closing ask.',
      minutes: 25,
      date: at(0.34),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Put one idea on each slide',
      titleFil: 'Isang ideya lamang sa bawat slide',
      titleTl: 'Isang idea lang sa bawat slide',
      detailEn: 'Short text, one visual, no paragraphs. Make the rough version first.',
      detailFil: 'Maikling teksto, isang visual, walang paragraphs. Gawin muna ang magaspang na bersyon.',
      detailTl: 'Maikling text, isang visual, walang paragraphs. Gawin muna ang rough version.',
      minutes: 40,
      date: at(0.54),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Write what you will actually say',
      titleFil: 'Isulat ang aktwal na sasabihin mo',
      titleTl: 'Isulat ang aktwal na sasabihin mo',
      detailEn: 'Speaker notes in full sentences. This is not the slide text.',
      detailFil: 'Speaker notes sa buong pangungusap. Hindi ito ang teksto sa slide.',
      detailTl: 'Speaker notes sa buong sentences. Hindi ito ang text sa slide.',
      minutes: 30,
      date: at(0.72),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Rehearse out loud once',
      titleFil: 'Mag-rehearse nang malakas nang isang beses',
      titleTl: 'Mag-rehearse nang malakas isang beses',
      detailEn: 'Time it. Cut anything that makes you stumble. Rehearse the first thirty seconds twice.',
      detailFil: 'I-time ito. Alisin ang anumang nagpapatali sa iyo. I-rehearse ang unang tatlumpung segundo nang dalawang beses.',
      detailTl: 'I-time. Tanggalin ang nagpapatali sa iyo. I-rehearse ang unang tatlumpung segundo nang dalawang beses.',
      minutes: 25,
      date: at(0.88),
    }),
    makeStep({
      phase: 'submit',
      titleEn: 'Upload the file and keep a copy',
      titleFil: 'I-upload ang file at magtabi ng kopya',
      titleTl: 'I-upload ang file at magtabi ng kopya',
      detailEn: 'Submit the slides, then save a backup to your drive. Screenshot the confirmation.',
      detailFil: 'I-submit ang slides, pagkatapos mag-save ng backup sa drive mo. I-screenshot ang confirmation.',
      detailTl: 'I-submit ang slides, tapos mag-save ng backup sa drive mo. I-screenshot ang confirmation.',
      minutes: 10,
      date: at(1),
      time: '09:00',
    }),
  ]

  if (group) {
    steps.splice(2, 0, makeStep({
      phase: 'gather',
      titleEn: 'Ask your group one clear question',
      titleFil: 'Magtanong sa grupo nang malinaw',
      titleTl: 'Magtanong sa group nang malinaw',
      detailEn: 'Who is doing what, and when are you meeting? Put the answer in the group chat.',
      detailFil: 'Sino ang gagawa ng ano, at kailan kayo magkikita? Ilagay ang sagot sa group chat.',
      detailTl: 'Sino ang gagawa ng ano, at kailan kayo magkikita? Ilagay ang sagot sa group chat.',
      minutes: 10,
      date: at(0.12),
    }))
  }

  return steps
}

function problemSetSteps(at: (fraction: number) => string, details: Details): PlanStep[] {
  const count = details.pages ? details.pages * 3 : 8
  return [
    makeStep({
      phase: 'clarify',
      titleEn: 'Open the problem set and mark the deadline',
      titleFil: 'Buksan ang problem set at markahan ang deadline',
      titleTl: 'Buksan ang problem set at markahan ang deadline',
      detailEn: `Count the problems and what each one asks for. ${requirementLine(details)}`.trim(),
      detailFil: `Bilangin ang mga problema at alamin ang hinihingi ng bawat isa. ${requirementLine(details)}`.trim(),
      detailTl: `Bilangin ang problems at alamin ang hinihingi ng bawat isa. ${requirementLine(details)}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'gather',
      titleEn: 'List the formulas and rules you need',
      titleFil: 'Ilista ang mga formula at patakaran na kailangan',
      titleTl: 'Ilista ang formulas at rules na kailangan',
      detailEn: 'One page, no solving yet. If a formula is missing, mark it.',
      detailFil: 'Isang pahina, wala pang pagsagot. Kung may kulang na formula, markahan ito.',
      detailTl: 'Isang page, wala pang solving. Kung may kulang na formula, markahan ito.',
      minutes: 10,
      date: at(0.08),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Solve the three easiest problems first',
      titleFil: 'Unahin ang tatlong pinakamadaling problema',
      titleTl: 'Unahin ang tatlong pinakamadaling problem',
      detailEn: 'Easy wins build momentum. Show every step so you can check it later.',
      detailFil: 'Ang madaling simula ang nagbibigay ng momentum. Isulat ang bawat hakbang para ma-check mo mamaya.',
      detailTl: 'Ang madaling simula ang nagpapagaan. Isulat ang bawat step para ma-check later.',
      minutes: 20,
      date: at(0.26),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Attempt the hard ones without erasing',
      titleFil: 'Subukan ang mahihirap nang hindi binubura',
      titleTl: 'Subukan ang mahirap nang hindi binubura',
      detailEn: `Try ${Math.max(1, Math.ceil(count / 2))} harder problems. Write what you know, then stop at the exact point where you get stuck.`,
      detailFil: `Subukan ang ${Math.max(1, Math.ceil(count / 2))} mahirap na problema. Isulat ang alam mo, pagkatapos tumigil sa eksaktong punto kung saan ka natigil.`,
      detailTl: `Subukan ang ${Math.max(1, Math.ceil(count / 2))} mahirap na problem. Isulat ang alam mo, tapos tigil sa eksaktong punto kung saan ka natigil.`,
      minutes: 35,
      date: at(0.52),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Check one answer against the method',
      titleFil: 'I-check ang isang sagot laban sa method',
      titleTl: 'I-check ang isang sagot laban sa method',
      detailEn: 'Redo one problem from scratch. If you get the same answer, your method is probably right.',
      detailFil: 'Ulitin ang isang problema mula sa simula. Kung pareho ang sagot, malamang tama ang method mo.',
      detailTl: 'Ulitin ang isang problem mula sa simula. Kung pareho ang sagot, malamang tama ang method mo.',
      minutes: 20,
      date: at(0.76),
    }),
    makeStep({
      phase: 'submit',
      titleEn: 'Submit and keep your worked solutions',
      titleFil: 'I-submit at itago ang mga solution mo',
      titleTl: 'I-submit at itago ang solutions mo',
      detailEn: 'Screenshot the confirmation and keep your scratch work. It helps in the next quiz.',
      detailFil: 'I-screenshot ang confirmation at itago ang scratch work. Makakatulong ito sa susunod na quiz.',
      detailTl: 'I-screenshot ang confirmation at itago ang scratch work. Makakatulong sa susunod na quiz.',
      minutes: 10,
      date: at(1),
      time: '09:00',
    }),
  ]
}

function examSteps(at: (fraction: number) => string, details: Details): PlanStep[] {
  return [
    makeStep({
      phase: 'clarify',
      titleEn: 'List every topic on the exam',
      titleFil: 'Ilista ang lahat ng topic sa exam',
      titleTl: 'Ilista ang lahat ng topic sa exam',
      detailEn: `Use the syllabus or review sheet. ${requirementLine(details)}`.trim(),
      detailFil: `Gamitin ang syllabus o review sheet. ${requirementLine(details)}`.trim(),
      detailTl: `Gamitin ang syllabus o review sheet. ${requirementLine(details)}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Mark each topic green, yellow, or red',
      titleFil: 'Markahan ang bawat topic ng green, yellow, o red',
      titleTl: 'Markahan ang bawat topic ng green, yellow, o red',
      detailEn: 'Green means you can explain it. Yellow means you need a pass. Red means start early.',
      detailFil: 'Green kapag kaya mong ipaliwanag. Yellow kapag kailangan ng isang pass. Red kapag dapat simulan agad.',
      detailTl: 'Green kapag kaya mong ipaliwanag. Yellow kapag kailangan ng isang pass. Red kapag dapat simulan agad.',
      minutes: 12,
      date: at(0.1),
    }),
    makeStep({
      phase: 'gather',
      titleEn: 'Review the yellow topics first',
      titleFil: 'Unahin ang mga yellow topic',
      titleTl: 'Unahin ang yellow topics',
      detailEn: 'Read the notes, then close them and write what you remember. Do not only re-read.',
      detailFil: 'Basahin ang notes, pagkatapos isara at isulat ang natatandaan mo. Huwag puro re-read.',
      detailTl: 'Basahin ang notes, tapos isara at isulat ang natatandaan. Huwag puro re-read.',
      minutes: 30,
      date: at(0.28),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Do practice questions without notes',
      titleFil: 'Sumagot ng practice questions nang walang notes',
      titleTl: 'Mag-practice questions na walang notes',
      detailEn: 'One timed set. Mark anything you guessed, even if you got it right.',
      detailFil: 'Isang timed set. Markahan ang anumang hinulaan mo, kahit tama.',
      detailTl: 'Isang timed set. Markahan ang hinulaan mo, kahit tama.',
      minutes: 40,
      date: at(0.52),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Review only what you got wrong',
      titleFil: 'I-review lamang ang mga mali mo',
      titleTl: 'Review lang ang mali mo',
      detailEn: 'Write the correction in your own words. One line per mistake.',
      detailFil: 'Isulat ang correction sa sariling salita. Isang linya bawat mali.',
      detailTl: 'Isulat ang correction sa sariling salita. Isang linya bawat mali.',
      minutes: 25,
      date: at(0.78),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Do a final fifteen-minute recall',
      titleFil: 'Gumawa ng huling labinlimang minutong recall',
      titleTl: 'Gumawa ng huling labinlimang minutong recall',
      detailEn: 'Close everything and say the main ideas out loud. Stop there.',
      detailFil: 'Isara ang lahat at sabihin nang malakas ang mga pangunahing ideya. Tumigil doon.',
      detailTl: 'Isara lahat at sabihin nang malakas ang main ideas. Tigil doon.',
      minutes: 15,
      date: at(0.95),
    }),
  ]
}

function projectSteps(at: (fraction: number) => string, details: Details): PlanStep[] {
  return [
    makeStep({
      phase: 'clarify',
      titleEn: 'Open the brief and mark what “done” looks like',
      titleFil: 'Buksan ang brief at markahan kung ano ang itsura ng “tapos”',
      titleTl: 'Buksan ang brief at markahan ang itsura ng “tapos”',
      detailEn: `Write the deadline, required output, and one example of a finished version. ${requirementLine(details)}`.trim(),
      detailFil: `Isulat ang deadline, required output, at isang halimbawa ng tapos na bersyon. ${requirementLine(details)}`.trim(),
      detailTl: `Isulat ang deadline, required output, at isang example ng tapos na version. ${requirementLine(details)}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Describe the smallest finished version',
      titleFil: 'Ilarawan ang pinakamaliit na tapos na bersyon',
      titleTl: 'Ilarawan ang pinakamaliit na tapos na version',
      detailEn: 'What is the least you could submit that still meets the brief? Write it in two lines.',
      detailFil: 'Ano ang pinakamaliit na maaari mong i-submit na pasok pa rin sa brief? Isulat sa dalawang linya.',
      detailTl: 'Ano ang pinakamaliit na pwede mong i-submit na pasok pa rin sa brief? Isulat sa dalawang linya.',
      minutes: 12,
      date: at(0.08),
    }),
    makeStep({
      phase: 'gather',
      titleEn: 'Gather the files and materials you need',
      titleFil: 'Ipunin ang mga file at materyales na kailangan',
      titleTl: 'Ipunin ang files at materials na kailangan',
      detailEn: 'Put everything in one folder. Note what is still missing.',
      detailFil: 'Ilagay ang lahat sa isang folder. Ilista ang kulang pa.',
      detailTl: 'Ilagay lahat sa isang folder. Ilista ang kulang pa.',
      minutes: 20,
      date: at(0.22),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Build the rough version end to end',
      titleFil: 'Gawin ang magaspang na bersyon mula simula hanggang dulo',
      titleTl: 'Gawin ang rough version mula simula hanggang dulo',
      detailEn: 'Do not perfect one part. Make the whole thing exist first.',
      detailFil: 'Huwag perpektuhin ang isang bahagi. Gawin munang buo ang lahat.',
      detailTl: 'Huwag perpektuhin ang isang parte. Gawin munang buo ang lahat.',
      minutes: 40,
      date: at(0.42),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Make the main part good',
      titleFil: 'Pagandahin ang pangunahing bahagi',
      titleTl: 'Pagandahin ang pinakamahalagang parte',
      detailEn: 'Pick the one part your teacher will look at first. Improve only that.',
      detailFil: 'Piliin ang bahaging unang titingnan ng teacher. Iyon lamang ang ayusin.',
      detailTl: 'Piliin ang parteng unang titingnan ng teacher. Iyon lang ang ayusin.',
      minutes: 45,
      date: at(0.64),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Check it against the brief',
      titleFil: 'I-check ito laban sa brief',
      titleTl: 'I-check laban sa brief',
      detailEn: 'Read the requirements one by one. Fix the biggest gap first.',
      detailFil: 'Basahin ang mga requirement isa-isa. Unahin ang pinakamalaking kulang.',
      detailTl: 'Basahin ang requirements isa-isa. Unahin ang pinakamalaking kulang.',
      minutes: 25,
      date: at(0.86),
    }),
    makeStep({
      phase: 'submit',
      titleEn: 'Submit early and keep the receipt',
      titleFil: 'I-submit nang maaga at itago ang resibo',
      titleTl: 'I-submit nang maaga at itago ang resibo',
      detailEn: 'Turn it in, then screenshot the confirmation. Do not keep editing after submitting.',
      detailFil: 'I-submit, pagkatapos i-screenshot ang confirmation. Huwag nang mag-edit pagkatapos.',
      detailTl: 'I-submit, tapos i-screenshot ang confirmation. Huwag nang mag-edit pagkatapos.',
      minutes: 10,
      date: at(1),
      time: '09:00',
    }),
  ]
}

function shortDate(date: Date): string {
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function buildConfirmedRequirements(
  details: Details,
  deadline: Deadline,
  exam: Date | null,
  text: string,
): string[] {
  const facts: string[] = []
  if (deadline.found && !deadline.past) facts.push(`Due ${shortDate(deadline.date)}`)
  if (details.words) facts.push(`${details.words.toLocaleString('en-US')} words`)
  if (details.pages) facts.push(`${details.pages} pages`)
  if (details.sources) facts.push(`${details.sources} sources`)
  if (details.format) facts.push(`${details.format} format`)
  if (details.presentationMinutes) facts.push(`${details.presentationMinutes}-minute presentation`)
  if (details.group) facts.push('Group work required')
  if (exam) facts.push(`${/\bquiz\b/i.test(text) ? 'Quiz' : 'Exam'} on ${shortDate(exam)}`)
  return facts
}

function collectUncertainties(
  text: string,
  kind: PlanKind,
  details: Details,
  deadline: Deadline,
  exam: Date | null,
): UncertaintyText[] {
  const items: UncertaintyText[] = []

  if (!deadline.found) {
    items.push({
      en: 'The exact deadline is not stated.',
      fil: 'Hindi malinaw ang eksaktong deadline.',
      tl: 'Hindi malinaw ang exact deadline.',
    })
  } else if (deadline.past) {
    items.push({
      en: 'The deadline in the text appears to have passed. Confirm the correct date.',
      fil: 'Mukhang nakalipas na ang deadline sa teksto. Kumpirmahin ang tamang petsa.',
      tl: 'Mukhang past na ang deadline sa text. Confirm ang tamang date.',
    })
  }

  if ((kind === 'essay' || kind === 'project') && !details.words && !details.pages) {
    items.push({
      en: 'The expected length or word count is not stated.',
      fil: 'Hindi nakasaad ang inaasahang haba o bilang ng salita.',
      tl: 'Hindi stated ang expected length o word count.',
    })
  }

  if ((kind === 'essay' || kind === 'presentation') && !details.format) {
    items.push({
      en: 'The required citation or submission format is not stated.',
      fil: 'Hindi nakasaad ang required citation o submission format.',
      tl: 'Hindi stated ang required citation o submission format.',
    })
  }

  if (!/\b(submit|submission|upload|turn in|pass|canvas|google classroom|email|dropbox)\b/i.test(text)) {
    items.push({
      en: 'The submission method or platform is not stated.',
      fil: 'Hindi nakasaad kung saan o paano isusumite.',
      tl: 'Hindi stated kung saan o paano i-submit.',
    })
  }

  if (details.group) {
    items.push({
      en: 'Group roles and meeting times are not stated.',
      fil: 'Hindi nakasaad ang mga role at oras ng pagpupulong ng grupo.',
      tl: 'Hindi stated ang group roles at meeting time.',
    })
  }

  if (exam && !/\b(cover|covers|coverage|topics?|chapters?|weeks?|modules?)\b/i.test(text)) {
    items.push({
      en: 'The exact coverage of the quiz or exam is not stated.',
      fil: 'Hindi malinaw ang eksaktong saklaw ng quiz o exam.',
      tl: 'Hindi clear ang exact coverage ng quiz o exam.',
    })
  }

  return items.slice(0, 4)
}

function buildClarification(title: string, items: UncertaintyText[]): ClarificationMessage {
  const chosen = items.slice(0, 3)
  if (chosen.length === 0) {
    return {
      en: `Hi Professor,\n\nI want to confirm that I understood the requirements for “${title}.” Could you let me know if I missed anything?\n\nThank you.`,
      fil: `Magandang araw po,\n\nGusto ko lang po siguraduhin na naintindihan ko ang mga requirement para sa “${title}.” Maaari po bang sabihin kung may nakalimutan ako?\n\nMaraming salamat po.`,
      tl: `Hi po,\n\nGusto ko lang i-confirm kung tama ang pagkakaintindi ko sa requirements para sa “${title}.” Pwede po bang sabihin kung may namiss ako?\n\nThank you po.`,
    }
  }

  const enList = chosen.map((item) => `• ${item.en}`).join('\n')
  const filList = chosen.map((item) => `• ${item.fil}`).join('\n')
  const tlList = chosen.map((item) => `• ${item.tl}`).join('\n')

  return {
    en: `Hi Professor,\n\nI want to make sure I understand the requirements for “${title}.” Could you please clarify:\n\n${enList}\n\nThank you.`,
    fil: `Magandang araw po,\n\nGusto ko lang po siguraduhin na naiintindihan ko ang mga requirement para sa “${title}.” Maaari po bang linawin ang mga sumusunod:\n\n${filList}\n\nMaraming salamat po.`,
    tl: `Hi po,\n\nGusto ko lang i-confirm kung tama ang pagka-intindi ko sa requirements para sa “${title}.” Pwede po bang i-clarify ang mga ito:\n\n${tlList}\n\nThank you po.`,
  }
}

export function buildPlan(raw: string, language: Language, now = new Date()): Plan {
  const text = raw.replace(/\r/g, '').trim()
  const today = startOfDay(now)
  const kind = detectKind(text)
  const details = parseDetails(text)
  const deadline = findDeadline(text, now, kind)
  const exam = findExamDate(text, now)
  const due = startOfDay(deadline.date)
  const span = Math.max(0, daysBetween(today, due))

  const at = (fraction: number) =>
    toISO(addDays(today, Math.min(span, Math.max(0, Math.round(span * fraction)))))

  let steps: PlanStep[]
  if (kind === 'essay') steps = essaySteps(at, details)
  else if (kind === 'presentation') steps = presentationSteps(at, details, details.group)
  else if (kind === 'problemset') steps = problemSetSteps(at, details)
  else if (kind === 'exam') steps = examSteps(at, details)
  else steps = projectSteps(at, details)

  if (exam && kind !== 'exam' && exam.getTime() !== due.getTime() && exam.getTime() > today.getTime()) {
    const examName = /\bquiz\b/i.test(text) ? 'quiz' : 'exam'
    const firstCheckpoint = addDays(exam, -3)
    const secondCheckpoint = addDays(exam, -1)
    steps.push(
      makeStep({
        phase: 'exam',
        titleEn: `Check what you do not know yet for the ${examName}`,
        titleFil: `Alamin ang hindi mo pa alam para sa ${examName}`,
        titleTl: `Alamin ang hindi mo pa alam para sa ${examName}`,
        detailEn: 'Skim the topics, then mark the two you would fail right now. Study only those first.',
        detailFil: 'I-skim ang mga topic, pagkatapos markahan ang dalawang pagbagsak ka ngayon. Iyon muna ang pag-aralan.',
        detailTl: 'I-skim ang topics, tapos markahan ang dalawang pagbagsak ka ngayon. Iyon muna ang aralin.',
        minutes: 20,
        date: toISO(firstCheckpoint < today ? today : firstCheckpoint),
      }),
      makeStep({
        phase: 'exam',
        titleEn: `Do one practice round before the ${examName}`,
        titleFil: `Mag-isang practice round bago ang ${examName}`,
        titleTl: `Mag-isang practice round bago ang ${examName}`,
        detailEn: 'No notes. Then check the answers and write down one thing to review tomorrow.',
        detailFil: 'Walang notes. Pagkatapos i-check ang answers at isulat ang isang bagay na ire-review bukas.',
        detailTl: 'Walang notes. Tapos i-check ang answers at isulat ang isang bagay na ire-review bukas.',
        minutes: 30,
        date: toISO(secondCheckpoint < today ? today : secondCheckpoint),
      }),
      makeStep({
        phase: 'exam',
        titleEn: `${examName === 'quiz' ? 'Quiz' : 'Exam'} day: arrive early, close your notes`,
        titleFil: `${examName === 'quiz' ? 'Araw ng quiz' : 'Araw ng exam'}: dumating nang maaga, isara ang notes`,
        titleTl: `${examName === 'quiz' ? 'Quiz' : 'Exam'} day: dumating nang maaga, isara ang notes`,
        detailEn: 'Pack what you need, eat something, and do not cram a new topic in the last ten minutes.',
        detailFil: 'Ihanda ang kailangan, kumain, at huwag mag-cram ng bagong topic sa huling sampung minuto.',
        detailTl: 'Ihanda ang kailangan, kumain, at huwag mag-cram ng bagong topic sa huling sampung minuto.',
        minutes: 10,
        date: toISO(exam),
      }),
    )
  }

  const notes: string[] = []
  notes.push('Time estimates are guesses, not deadlines. Edit any step to fit your day.')

  if (!deadline.found) {
    notes.push('No clear deadline found. This plan assumes two weeks — edit the step dates to match your class.')
  } else if (deadline.past) {
    notes.push('The date we found has already passed. This plan uses one week instead — edit the dates or ask about a late submission.')
  }

  const requirements = requirementLine(details)
  if (requirements) notes.push(`Found in the brief: ${requirements.replace(/^Target:\s*/, '').replace(/\.$/, '')}.`)

  if (exam && kind !== 'exam') {
    notes.push(
      `We spotted a ${/\bquiz\b/i.test(text) ? 'quiz' : 'exam'} on ${new Intl.DateTimeFormat('en-PH', {
        month: 'short',
        day: 'numeric',
      }).format(exam)} and added prep checkpoints.`,
    )
  }

  if (span > 0 && span <= 3) {
    notes.push('This is a short runway. Keep the steps small and ask early if you need more time.')
  }

  const title = extractTitle(text, kind)
  const confirmedRequirements = buildConfirmedRequirements(details, deadline, exam, text)
  const uncertaintyItems = collectUncertainties(text, kind, details, deadline, exam)
  const clarificationMessage = buildClarification(title, uncertaintyItems)
  const firstStep = steps.find((step) => step.first)
  const chronological = [...steps].sort(
    (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time),
  )
  steps = firstStep
    ? [firstStep, ...chronological.filter((step) => step.id !== firstStep.id)]
    : chronological
  steps = steps.map((step, index) => ({ ...step, priority: index + 1 }))
  const taskGroups = [...new Set(steps.map((step) => step.group).filter((group): group is string => Boolean(group)))]

  return {
    version: 1,
    title,
    kind,
    dueDate: toISO(due),
    createdAt: now.toISOString(),
    language,
    confidence: deadline.found && requirements ? 'high' : deadline.found ? 'medium' : 'low',
    steps,
    notes,
    detected: {
      words: details.words,
      sources: details.sources,
      format: details.format,
      examDate: exam ? toISO(exam) : undefined,
    },
    confirmedRequirements,
    uncertainties: uncertaintyItems.map((item) => item[language] || item.en),
    clarificationMessage,
    taskGroups,
  }
}
