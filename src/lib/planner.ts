import type { Language, Phase, Plan, PlanKind, PlanStep } from '../types'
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
  titleTl: string
  detailEn: string
  detailTl: string
  minutes: number
  date: string
  first?: boolean
  time?: string
}

function makeStep(input: StepInput): PlanStep {
  return {
    id: uid(),
    titleEn: input.titleEn,
    titleTl: input.titleTl,
    detailEn: input.detailEn,
    detailTl: input.detailTl,
    minutes: input.minutes,
    date: input.date,
    time: input.time ?? '18:00',
    phase: input.phase,
    done: false,
    started: false,
    first: input.first,
    generated: true,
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
      titleTl: 'Buksan ang brief at markahan ang totoong deadline',
      detailEn: `Write down the deadline, format, word count, and what “done” means. Nothing else. ${target}`.trim(),
      detailTl: `Isulat ang deadline, format, word count, at kung ano ang ibig sabihin ng “tapos na.” Wala nang iba. ${target}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Write the one-sentence goal',
      titleTl: 'Isulat ang goal sa isang sentence',
      detailEn: 'Finish this line: “This paper needs to show that ___.” If you cannot, re-read only the brief.',
      detailTl: 'Tapusin ang linyang ito: “Kailangang ipakita ng papel na ito na ___.” Kung hindi kaya, basahin ulit ang brief.',
      minutes: 10,
      date: at(0.06),
    }),
    makeStep({
      phase: 'gather',
      titleEn: `Collect ${sourceCount} sources without reading them fully`,
      titleTl: `Ipunin ang ${sourceCount} sources nang hindi binabasa nang buo`,
      detailEn: `Save ${sourceCount} sources. Read only the abstract and one paragraph each. Stop when you have enough.`,
      detailTl: `I-save ang ${sourceCount} sources. Basahin lang ang abstract at isang paragraph bawat isa. Tigil kapag sapat na.`,
      minutes: Math.min(45, Math.max(20, sourceCount * 5)),
      date: at(0.2),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Build a rough three-part outline',
      titleTl: 'Gumawa ng rough na outline na tatlong bahagi',
      detailEn: 'Intro, evidence, and your reflection. One line each. Ugly is fine.',
      detailTl: 'Intro, ebidensya, at repleksyon. Isang linya bawat isa. Okay lang kahit magulo.',
      minutes: 25,
      date: at(0.36),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Write the ugly first draft',
      titleTl: 'Isulat ang pangit na first draft',
      detailEn: `Write from start to end. No editing until the last sentence.${details.words ? ` Aim for ${details.words.toLocaleString('en-US')} words.` : ''}`,
      detailTl: `Isulat mula simula hanggang dulo. Bawal mag-edit hanggang huling sentence.${details.words ? ` Target: ${details.words.toLocaleString('en-US')} words.` : ''}`,
      minutes: draftMinutes,
      date: at(0.58),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Check it against the brief',
      titleTl: 'I-check laban sa brief',
      detailEn: `Word count, ${sourceCount} sources, ${details.format ?? 'required format'}, reflection. Fix the biggest gap first.`,
      detailTl: `Word count, ${sourceCount} sources, ${details.format ?? 'required format'}, repleksyon. Unahin ang pinakamalaking kulang.`,
      minutes: 25,
      date: at(0.82),
    }),
    makeStep({
      phase: 'submit',
      titleEn: 'Submit early and keep the receipt',
      titleTl: 'I-submit nang maaga at itago ang resibo',
      detailEn: 'Turn it in, then screenshot the confirmation. Do not keep editing after submitting.',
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
      titleTl: 'Buksan ang brief at markahan ang dapat matandaan ng audience',
      detailEn: `Write the deadline, time limit, and required format. ${requirementLine(details)}`.trim(),
      detailTl: `Isulat ang deadline, time limit, at required format. ${requirementLine(details)}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Write the one-sentence point',
      titleTl: 'Isulat ang punto sa isang sentence',
      detailEn: 'If the audience remembers one thing, what is it? Put it at the top of your notes.',
      detailTl: 'Kung isang bagay lang ang matatandaan ng audience, ano ito? Ilagay sa taas ng notes mo.',
      minutes: 10,
      date: at(0.06),
    }),
    makeStep({
      phase: 'gather',
      titleEn: 'Choose three pieces of evidence',
      titleTl: 'Pumili ng tatlong ebidensya',
      detailEn: 'One example, one number, and one story is enough. Do not build a wall of text.',
      detailTl: 'Isang example, isang numero, at isang kwento ay sapat na. Huwag gawing pader ng text.',
      minutes: 20,
      date: at(0.18),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Make the slide skeleton',
      titleTl: 'Gawin ang skeleton ng slides',
      detailEn: 'One idea per slide. Start with the title, three evidence slides, and a closing ask.',
      detailTl: 'Isang idea bawat slide. Simulan sa title, tatlong evidence slides, at closing ask.',
      minutes: 25,
      date: at(0.34),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Put one idea on each slide',
      titleTl: 'Isang idea lang sa bawat slide',
      detailEn: 'Short text, one visual, no paragraphs. Make the rough version first.',
      detailTl: 'Maikling text, isang visual, walang paragraphs. Gawin muna ang rough version.',
      minutes: 40,
      date: at(0.54),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Write what you will actually say',
      titleTl: 'Isulat ang aktwal na sasabihin mo',
      detailEn: 'Speaker notes in full sentences. This is not the slide text.',
      detailTl: 'Speaker notes sa buong sentences. Hindi ito ang text sa slide.',
      minutes: 30,
      date: at(0.72),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Rehearse out loud once',
      titleTl: 'Mag-rehearse nang malakas isang beses',
      detailEn: 'Time it. Cut anything that makes you stumble. Rehearse the first thirty seconds twice.',
      detailTl: 'I-time. Tanggalin ang nagpapatali sa iyo. I-rehearse ang unang tatlumpung segundo nang dalawang beses.',
      minutes: 25,
      date: at(0.88),
    }),
    makeStep({
      phase: 'submit',
      titleEn: 'Upload the file and keep a copy',
      titleTl: 'I-upload ang file at magtabi ng kopya',
      detailEn: 'Submit the slides, then save a backup to your drive. Screenshot the confirmation.',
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
      titleTl: 'Magtanong sa group nang malinaw',
      detailEn: 'Who is doing what, and when are you meeting? Put the answer in the group chat.',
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
      titleTl: 'Buksan ang problem set at markahan ang deadline',
      detailEn: `Count the problems and what each one asks for. ${requirementLine(details)}`.trim(),
      detailTl: `Bilangin ang problems at alamin ang hinihingi ng bawat isa. ${requirementLine(details)}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'gather',
      titleEn: 'List the formulas and rules you need',
      titleTl: 'Ilista ang formulas at rules na kailangan',
      detailEn: 'One page, no solving yet. If a formula is missing, mark it.',
      detailTl: 'Isang page, wala pang solving. Kung may kulang na formula, markahan ito.',
      minutes: 10,
      date: at(0.08),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Solve the three easiest problems first',
      titleTl: 'Unahin ang tatlong pinakamadaling problem',
      detailEn: 'Easy wins build momentum. Show every step so you can check it later.',
      detailTl: 'Ang madaling simula ang nagpapagaan. Isulat ang bawat step para ma-check later.',
      minutes: 20,
      date: at(0.26),
    }),
    makeStep({
      phase: 'make',
      titleEn: `Attempt the hard ones without erasing`,
      titleTl: 'Subukan ang mahirap nang hindi binubura',
      detailEn: `Try ${Math.max(1, Math.ceil(count / 2))} harder problems. Write what you know, then stop at the exact point where you get stuck.`,
      detailTl: `Subukan ang ${Math.max(1, Math.ceil(count / 2))} mahirap na problem. Isulat ang alam mo, tapos tigil sa eksaktong punto kung saan ka natigil.`,
      minutes: 35,
      date: at(0.52),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Check one answer against the method',
      titleTl: 'I-check ang isang sagot laban sa method',
      detailEn: 'Redo one problem from scratch. If you get the same answer, your method is probably right.',
      detailTl: 'Ulitin ang isang problem mula sa simula. Kung pareho ang sagot, malamang tama ang method mo.',
      minutes: 20,
      date: at(0.76),
    }),
    makeStep({
      phase: 'submit',
      titleEn: 'Submit and keep your worked solutions',
      titleTl: 'I-submit at itago ang solutions mo',
      detailEn: 'Screenshot the confirmation and keep your scratch work. It helps in the next quiz.',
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
      titleTl: 'Ilista ang lahat ng topic sa exam',
      detailEn: `Use the syllabus or review sheet. ${requirementLine(details)}`.trim(),
      detailTl: `Gamitin ang syllabus o review sheet. ${requirementLine(details)}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Mark each topic green, yellow, or red',
      titleTl: 'Markahan ang bawat topic ng green, yellow, o red',
      detailEn: 'Green means you can explain it. Yellow means you need a pass. Red means start early.',
      detailTl: 'Green kapag kaya mong ipaliwanag. Yellow kapag kailangan ng isang pass. Red kapag dapat simulan agad.',
      minutes: 12,
      date: at(0.1),
    }),
    makeStep({
      phase: 'gather',
      titleEn: 'Review the yellow topics first',
      titleTl: 'Unahin ang yellow topics',
      detailEn: 'Read the notes, then close them and write what you remember. Do not only re-read.',
      detailTl: 'Basahin ang notes, tapos isara at isulat ang natatandaan. Huwag puro re-read.',
      minutes: 30,
      date: at(0.28),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Do practice questions without notes',
      titleTl: 'Mag-practice questions na walang notes',
      detailEn: 'One timed set. Mark anything you guessed, even if you got it right.',
      detailTl: 'Isang timed set. Markahan ang hinulaan mo, kahit tama.',
      minutes: 40,
      date: at(0.52),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Review only what you got wrong',
      titleTl: 'Review lang ang mali mo',
      detailEn: 'Write the correction in your own words. One line per mistake.',
      detailTl: 'Isulat ang correction sa sariling salita. Isang linya bawat mali.',
      minutes: 25,
      date: at(0.78),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Do a final fifteen-minute recall',
      titleTl: 'Gumawa ng huling labinlimang minutong recall',
      detailEn: 'Close everything and say the main ideas out loud. Stop there.',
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
      titleTl: 'Buksan ang brief at markahan ang itsura ng “tapos”',
      detailEn: `Write the deadline, required output, and one example of a finished version. ${requirementLine(details)}`.trim(),
      detailTl: `Isulat ang deadline, required output, at isang example ng tapos na version. ${requirementLine(details)}`.trim(),
      minutes: 8,
      date: at(0),
      first: true,
      time: '17:00',
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Describe the smallest finished version',
      titleTl: 'Ilarawan ang pinakamaliit na tapos na version',
      detailEn: 'What is the least you could submit that still meets the brief? Write it in two lines.',
      detailTl: 'Ano ang pinakamaliit na pwede mong i-submit na pasok pa rin sa brief? Isulat sa dalawang linya.',
      minutes: 12,
      date: at(0.08),
    }),
    makeStep({
      phase: 'gather',
      titleEn: 'Gather the files and materials you need',
      titleTl: 'Ipunin ang files at materials na kailangan',
      detailEn: 'Put everything in one folder. Note what is still missing.',
      detailTl: 'Ilagay lahat sa isang folder. Ilista ang kulang pa.',
      minutes: 20,
      date: at(0.22),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Build the rough version end to end',
      titleTl: 'Gawin ang rough version mula simula hanggang dulo',
      detailEn: 'Do not perfect one part. Make the whole thing exist first.',
      detailTl: 'Huwag perpektuhin ang isang parte. Gawin munang buo ang lahat.',
      minutes: 40,
      date: at(0.42),
    }),
    makeStep({
      phase: 'make',
      titleEn: 'Make the main part good',
      titleTl: 'Pagandahin ang pinakamahalagang parte',
      detailEn: 'Pick the one part your teacher will look at first. Improve only that.',
      detailTl: 'Piliin ang parteng unang titingnan ng teacher. Iyon lang ang ayusin.',
      minutes: 45,
      date: at(0.64),
    }),
    makeStep({
      phase: 'check',
      titleEn: 'Check it against the brief',
      titleTl: 'I-check laban sa brief',
      detailEn: 'Read the requirements one by one. Fix the biggest gap first.',
      detailTl: 'Basahin ang requirements isa-isa. Unahin ang pinakamalaking kulang.',
      minutes: 25,
      date: at(0.86),
    }),
    makeStep({
      phase: 'submit',
      titleEn: 'Submit early and keep the receipt',
      titleTl: 'I-submit nang maaga at itago ang resibo',
      detailEn: 'Turn it in, then screenshot the confirmation. Do not keep editing after submitting.',
      detailTl: 'I-submit, tapos i-screenshot ang confirmation. Huwag nang mag-edit pagkatapos.',
      minutes: 10,
      date: at(1),
      time: '09:00',
    }),
  ]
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
        titleTl: `Alamin ang hindi mo pa alam para sa ${examName}`,
        detailEn: 'Skim the topics, then mark the two you would fail right now. Study only those first.',
        detailTl: 'I-skim ang topics, tapos markahan ang dalawang pagbagsak ka ngayon. Iyon muna ang aralin.',
        minutes: 20,
        date: toISO(firstCheckpoint < today ? today : firstCheckpoint),
      }),
      makeStep({
        phase: 'exam',
        titleEn: `Do one practice round before the ${examName}`,
        titleTl: `Mag-isang practice round bago ang ${examName}`,
        detailEn: 'No notes. Then check the answers and write down one thing to review tomorrow.',
        detailTl: 'Walang notes. Tapos i-check ang answers at isulat ang isang bagay na ire-review bukas.',
        minutes: 30,
        date: toISO(secondCheckpoint < today ? today : secondCheckpoint),
      }),
      makeStep({
        phase: 'exam',
        titleEn: `${examName === 'quiz' ? 'Quiz' : 'Exam'} day: arrive early, close your notes`,
        titleTl: `${examName === 'quiz' ? 'Quiz' : 'Exam'} day: dumating nang maaga, isara ang notes`,
        detailEn: 'Pack what you need, eat something, and do not cram a new topic in the last ten minutes.',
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

  return {
    version: 1,
    title: extractTitle(text, kind),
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
  }
}
