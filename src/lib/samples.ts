import { addDays } from './date'

export interface Sample {
  id: string
  label: string
  blurb: string
  text: string
}

function longDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function nextWeekday(date: Date): Date {
  const next = new Date(date)
  while (next.getDay() === 0 || next.getDay() === 6) next.setDate(next.getDate() + 1)
  return next
}

export function getSamples(now = new Date()): Sample[] {
  const due = addDays(now, 14)
  const quiz = addDays(now, 7)
  const presentation = nextWeekday(addDays(now, 10))
  const problemSet = addDays(now, 5)

  return [
    {
      id: 'paper',
      label: 'Research paper + quiz',
      blurb: 'Two deadlines, one messy brief',
      text: `Research paper: The everyday cost of commuting
Due: ${longDate(due)} at 11:59 PM

Write a 1,500-word research paper on how long commutes affect Filipino college students. Use at least 5 sources and follow APA 7 format. Include a short reflection on your own experience.

There is also a quiz on ${longDate(quiz)} covering Weeks 5-6. Review the readings before then.`,
    },
    {
      id: 'presentation',
      label: 'Group presentation',
      blurb: 'Ten minutes, four people',
      text: `Group presentation: A campus that works for every brain
Due: ${longDate(presentation)} — upload your slides before class

In groups of four, build a 10-minute presentation proposing one change to campus life. Use at least 3 sources and include one slide with a real student quote. Submit the slide deck and speaker notes.`,
    },
    {
      id: 'problem-set',
      label: 'Problem set',
      blurb: 'Eight problems, one week',
      text: `Problem set 4 — Linear functions
Due: ${longDate(problemSet)} at 5:00 PM

Solve the 8 problems at the end of Chapter 6. Show every step. Problems 6 and 8 are optional but will help with the quiz.`,
    },
  ]
}
