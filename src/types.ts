export type Language = 'en' | 'tl'

export type PlanKind = 'essay' | 'presentation' | 'problemset' | 'exam' | 'project'

export type Phase = 'clarify' | 'gather' | 'make' | 'check' | 'submit' | 'exam'

export interface PlanStep {
  id: string
  titleEn: string
  titleTl: string
  detailEn: string
  detailTl: string
  minutes: number
  date: string
  time: string
  phase: Phase
  done: boolean
  started: boolean
  first?: boolean
  generated?: boolean
}

export interface Plan {
  version: 1
  title: string
  kind: PlanKind
  dueDate: string
  createdAt: string
  language: Language
  confidence: 'high' | 'medium' | 'low'
  steps: PlanStep[]
  notes: string[]
  detected: {
    words?: number
    sources?: number
    format?: string
    examDate?: string
  }
}
