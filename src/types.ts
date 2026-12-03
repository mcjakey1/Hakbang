export type Language = 'en' | 'fil' | 'tl'

export type PlanKind = 'essay' | 'presentation' | 'problemset' | 'exam' | 'project'

export type Phase = 'clarify' | 'gather' | 'make' | 'check' | 'submit' | 'exam'

export type AttachmentKind = 'image' | 'text'

export interface PlanAttachment {
  name: string
  mimeType: string
  kind: AttachmentKind
  /** For images: a base64 data URL. For text: extracted plain text. */
  content: string
}

export interface ClarificationMessage {
  en: string
  fil: string
  tl: string
}

export interface PlanStep {
  id: string
  titleEn: string
  titleFil?: string
  titleTl: string
  detailEn: string
  detailFil?: string
  detailTl: string
  minutes: number
  date: string
  time: string
  phase: Phase
  done: boolean
  started: boolean
  first?: boolean
  generated?: boolean
  /** Parent task group, e.g. "Research & Reading", "Drafting", "Quiz Prep". */
  group?: string
  /** 1-based AI priority. The learner can reorder steps later. */
  priority?: number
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
  /** Concrete facts explicitly stated in the brief or uploaded files. */
  confirmedRequirements: string[]
  /** Missing or ambiguous items the learner should clarify. */
  uncertainties: string[]
  /** Ready-to-send clarification message in all three supported languages. */
  clarificationMessage: ClarificationMessage
  /** Unique group labels in first-seen order. */
  taskGroups?: string[]
}
