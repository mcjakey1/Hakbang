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
  const events = plan.steps
    .filter((step) => !step.done)
    .map((step) => {
      const lines = [
        'BEGIN:VEVENT',
        `UID:${step.id}@hakbang.local`,
        `DTSTAMP:${now}`,
        `DTSTART:${localStamp(step.date, step.time)}`,
        `DURATION:PT${step.minutes}M`,
        `SUMMARY:${escapeText(`Hakbang · ${step.titleEn}`)}`,
        `DESCRIPTION:${escapeText(`${step.detailEn}\n\nTime estimate is a guess, not a deadline. Edit or skip this step if it does not fit.`)}`,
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
    ...events,
    'END:VCALENDAR',
  ].join('\r\n')
}

export function downloadPlan(plan: Plan): void {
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
}
