import type { Plan } from '../types'

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function foldLine(line: string): string {
  if (line.length <= 74) return line
  let rest = line
  const parts: string[] = []
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74))
    rest = rest.slice(74)
  }
  parts.push(rest)
  return parts.join('\r\n ')
}

function localStamp(isoDate: string, time: string): string {
  return `${isoDate.replace(/-/g, '')}T${time.replace(':', '')}00`
}

function utcStamp(date: Date): string {
  return `${date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`
}

export function buildICS(plan: Plan): string {
  const now = utcStamp(new Date())
  const language = plan.language
  const note =
    language === 'fil'
      ? 'Ang oras ay tantiya lamang, hindi deadline. I-edit o laktawan kung hindi tugma sa araw mo.'
      : language === 'tl'
        ? 'Ang time estimate ay guess lang, hindi deadline. I-edit o i-skip kung hindi swak sa araw mo.'
        : 'Time estimate is a guess, not a deadline. Edit or skip this step if it does not fit.'
  const events = plan.steps
    .filter((step) => !step.done)
    .map((step) => {
      const title =
        language === 'en' ? step.titleEn : language === 'fil' ? step.titleFil ?? step.titleTl : step.titleTl
      const detail =
        language === 'en' ? step.detailEn : language === 'fil' ? step.detailFil ?? step.detailTl : step.detailTl
      const lines = [
        'BEGIN:VEVENT',
        `UID:${step.id}@hakbang.local`,
        `DTSTAMP:${now}`,
        `DTSTART;TZID=Asia/Manila:${localStamp(step.date, step.time)}`,
        `DURATION:PT${step.minutes}M`,
        `SUMMARY:${escapeText(`Hakbang · ${title}`)}`,
        `DESCRIPTION:${escapeText(`${detail}\n\n${note}`)}`,
        'END:VEVENT',
      ]
      return lines.map(foldLine).join('\r\n')
    })

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hakbang//Student plan//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`Hakbang — ${plan.title}`)}`,
    'X-WR-TIMEZONE:Asia/Manila',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n')
}

export function downloadPlan(plan: Plan): boolean {
  if (!plan.steps.some((step) => !step.done)) return false
  const blob = new Blob([buildICS(plan)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const slug = plan.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
  link.href = url
  link.download = `${slug || 'hakbang-plan'}.ics`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
  return true
}
