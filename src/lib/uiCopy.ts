import type { Language } from '../types'

export interface UiCopy {
  skipToMain: string
  tabPlan: string
  tabReminders: string
  reading: string
  closeReading: string
  focus: string
  exitFocus: string
  focusedToday: (minutes: number) => string
  greeting: (hour: number) => string
  // Input screen
  heroLead: string
  heroAccent: string
  heroSub: string
  dropTitle: string
  uploadBtn: string
  readingFiles: string
  uploadHint: string
  uploadLimit: (max: number) => string
  briefLabel: string
  briefPlaceholder: string
  trySample: string
  minCharsHint: (remaining: number) => string
  shortcutHint: string
  advancedModel: string
  modelLabel: string
  modelOffline: string
  modelLive: (provider: string) => string
  buildBtn: string
  buildingBtn: string
  cancelBtn: string
  privacyNote: string
  beliefs: Array<[string, string]>
  // Plan screen
  newPlan: string
  confirmNewPlan: string
  confirmClearAction: string
  exportLabel: string
  exportIcs: string
  exportJson: string
  exportMd: string
  exportDone: string
  exportAllDone: string
  syncGcal: string
  syncingGcal: string
  openGcal: string
  duePrefix: string
  totalAbout: (duration: string) => string
  tasksDone: (done: number, total: number) => string
  draftOffline: string
  aiPlan: string
  estimatesNote: string
  progress: string
  progressZero: string
  progressMid: string
  progressDone: string
  worthKnowing: string
  clarity: string
  clarityCounts: (confirmed: number, toAsk: number) => string
  confirmedReqs: string
  noConfirmed: string
  worthClarifying: string
  nothingMissing: string
  instructorMsg: string
  copyMsg: string
  copied: string
  copyFallback: string
  taskListTitle: string
  taskListHeading: string
  addTask: string
  undoRemoved: (title: string) => string
  undo: string
  allDoneStrong: string
  allDoneSub: string
  sessionOnlyNote: string
  // First step / active focus
  startHere: string
  nowFocusing: string
  priorityOf: (priority: number, total: number) => string
  markDone: string
  doneForNow: string
  nextTask: string
  permissionFirst: string
  permissionActive: string
  permissionDone: string
  timerStart: string
  timerPause: string
  timerResume: string
  timerAgain: string
  timerDone: string
  timerReady: string
  timerRunning: string
  timerUp: string
  timerNoteDefault: string
  timerNoteUp: string
  timerNoteDone: string
  // Step card & add step
  loadStep: string
  loadedStep: string
  editTaskName: string
  editDetails: string
  editDate: string
  editMinutes: string
  saveTask: string
  addOwnStep: string
  stepNamePlaceholder: string
  stepDetailPlaceholder: string
  addStepBtn: string
  errTitle: string
  errDate: string
}

const EN: UiCopy = {
  skipToMain: 'Skip to main content',
  tabPlan: 'Plan',
  tabReminders: 'Reminders',
  reading: 'Reading',
  closeReading: 'Close reading comfort',
  focus: 'Focus',
  exitFocus: 'Exit focus',
  focusedToday: (m) => `${m}m focused`,
  greeting: (hour) => {
    if (hour >= 5 && hour < 12) return 'Good morning'
    if (hour >= 12 && hour < 18) return 'Good afternoon'
    if (hour < 23) return 'Good evening'
    return 'Late night — take it easy'
  },
  heroLead: 'What are we',
  heroAccent: 'making sense of?',
  heroSub:
    'Paste a messy brief, drop a screenshot, or upload a syllabus to separate confirmed requirements from questions worth asking—and start with one small step.',
  dropTitle: 'Drop the brief here',
  uploadBtn: 'Add image, PDF, TXT, or MD',
  readingFiles: 'Reading files…',
  uploadHint: 'Drag and drop here, or paste a screenshot below.',
  uploadLimit: (max) => `Up to ${max} files · images resized locally`,
  briefLabel: 'Paste your assignment, syllabus, or group-chat instruction',
  briefPlaceholder:
    'For example:\n\nResearch paper on commuting\nDue: December 17 at 11:59 PM\n1,500 words, 5 sources, APA 7…',
  trySample: 'Try a sample',
  minCharsHint: (remaining) => `Add ${remaining} more character${remaining === 1 ? '' : 's'} or attach a file to build a plan.`,
  shortcutHint: 'Ctrl+Enter to build',
  advancedModel: 'AI model',
  modelLabel: 'Model',
  modelOffline: 'Offline draft mode (no live AI key configured).',
  modelLive: (provider) => `Live via ${provider || 'server'}`,
  buildBtn: 'Build my plan',
  buildingBtn: 'Reading the brief…',
  cancelBtn: 'Cancel',
  privacyNote: 'No account, no diagnosis. Files stay in this tab until you build a plan.',
  beliefs: [
    ['Facts first.', 'Confirmed requirements stay separate from guesses.'],
    ['One small step.', 'The first task takes under ten minutes.'],
    ['You stay the author.', 'Edit every task, estimate, and message.'],
  ],
  newPlan: 'New plan',
  confirmNewPlan: 'Clear this plan and start fresh?',
  confirmClearAction: 'Yes, start new',
  exportLabel: 'Export',
  exportIcs: 'Calendar (.ics)',
  exportJson: 'Plan (.json)',
  exportMd: 'Plan (.md)',
  exportDone: 'Downloaded',
  exportAllDone: 'All steps are done — nothing left to export to calendar.',
  syncGcal: 'Sync Google Calendar',
  syncingGcal: 'Syncing…',
  openGcal: 'Open Google Calendar',
  duePrefix: 'Due',
  totalAbout: (duration) => `~${duration} total`,
  tasksDone: (done, total) => `${done} of ${total} done`,
  draftOffline: 'Draft plan (offline)',
  aiPlan: 'AI plan',
  estimatesNote: 'Time estimates are rough guesses — edit any task to fit your day.',
  progress: 'Progress',
  progressZero: 'One task is enough to start.',
  progressMid: 'Small steps still count.',
  progressDone: 'The whole path is done.',
  worthKnowing: 'Worth knowing',
  clarity: 'Clarity & questions',
  clarityCounts: (c, a) => `${c} confirmed · ${a} to ask`,
  confirmedReqs: 'Confirmed requirements',
  noConfirmed: 'No concrete requirements found yet.',
  worthClarifying: 'Worth clarifying',
  nothingMissing: 'Nothing obvious missing. Still trust the brief.',
  instructorMsg: 'Message to your instructor',
  copyMsg: 'Copy message',
  copied: 'Copied',
  copyFallback: 'Select the message and copy it.',
  taskListTitle: 'All steps',
  taskListHeading: 'Small steps, in order',
  addTask: 'Add task',
  undoRemoved: (title) => `Removed “${title}”.`,
  undo: 'Undo',
  allDoneStrong: 'That is the whole path.',
  allDoneSub: 'Close the laptop. You did the thing.',
  sessionOnlyNote: 'Session-only. Closing this tab clears the plan.',
  startHere: 'Start here',
  nowFocusing: 'Active task',
  priorityOf: (p, t) => `Step ${p} of ${t}`,
  markDone: 'Mark task done',
  doneForNow: 'Marked done',
  nextTask: 'Next task',
  permissionFirst: 'Just this one step. You can stop right after.',
  permissionActive: 'One step at a time. Stop when the timer ends.',
  permissionDone: 'Nice work. Stop here or load the next step.',
  timerStart: 'Start',
  timerPause: 'Pause',
  timerResume: 'Resume',
  timerAgain: 'Go again',
  timerDone: 'Task done',
  timerReady: 'ready',
  timerRunning: 'in progress',
  timerUp: "time's up",
  timerNoteDefault: 'The timer is a nudge, not a rule.',
  timerNoteUp: 'Time is up. Keep going or stop — both count.',
  timerNoteDone: 'Done for now. The timer can wait.',
  loadStep: 'Load',
  loadedStep: 'Active',
  editTaskName: 'Task name',
  editDetails: 'Details',
  editDate: 'Date',
  editMinutes: 'Minutes',
  saveTask: 'Save task',
  addOwnStep: 'Add your own task',
  stepNamePlaceholder: 'Ask my group who has the slides',
  stepDetailPlaceholder: 'Anything that makes this easier to start.',
  addStepBtn: 'Add task',
  errTitle: 'Give the task a short name.',
  errDate: 'Pick a date.',
}

const FIL: UiCopy = {
  skipToMain: 'Lumaktaw sa pangunahing nilalaman',
  tabPlan: 'Plano',
  tabReminders: 'Paalala',
  reading: 'Pagbasa',
  closeReading: 'Isara ang kaginhawahan sa pagbasa',
  focus: 'Pokus',
  exitFocus: 'Lumabas sa pokus',
  focusedToday: (m) => `${m}m nakapokus`,
  greeting: (hour) => {
    if (hour >= 5 && hour < 12) return 'Magandang umaga'
    if (hour >= 12 && hour < 18) return 'Magandang hapon'
    if (hour < 23) return 'Magandang gabi'
    return 'Gabi na — dahan-dahan lang'
  },
  heroLead: 'Ano ang',
  heroAccent: 'aayusin natin?',
  heroSub:
    'I-paste ang instruksyon, mag-drop ng screenshot, o mag-upload ng syllabus upang paghiwalayin ang tiyak na kailangan at ang dapat itanong—at magsimula sa isang maliit na hakbang.',
  dropTitle: 'Ilagay ang instruksyon dito',
  uploadBtn: 'Magdagdag ng larawan, PDF, TXT, o MD',
  readingFiles: 'Binabasa ang file…',
  uploadHint: 'I-drag at i-drop dito, o mag-paste ng screenshot sa ibaba.',
  uploadLimit: (max) => `Hanggang ${max} file · sa browser lang inaayos ang larawan`,
  briefLabel: 'I-paste ang assignment, syllabus, o instruksyon mula sa group chat',
  briefPlaceholder:
    'Halimbawa:\n\nResearch paper tungkol sa commuting\nDeadline: Disyembre 17, 11:59 PM\n1,500 salita, 5 sanggunian, APA 7…',
  trySample: 'Subukan ang halimbawa',
  minCharsHint: (remaining) => `Magdagdag pa ng ${remaining} karakter o mag-attach ng file para gumawa ng plano.`,
  shortcutHint: 'Ctrl+Enter para gumawa',
  advancedModel: 'Modelo ng AI',
  modelLabel: 'Modelo',
  modelOffline: 'Offline na draft (walang naka-configure na live AI key).',
  modelLive: (provider) => `Live mula sa ${provider || 'server'}`,
  buildBtn: 'Buuin ang plano ko',
  buildingBtn: 'Binabasa ang brief…',
  cancelBtn: 'Kanselahin',
  privacyNote: 'Walang account, walang diagnosis. Nasa tab lang ito hanggang buuin mo ang plano.',
  beliefs: [
    ['Tiyak muna.', 'Hiwalay ang nakasaad na detalye sa hula.'],
    ['Isang maliit na hakbang.', 'Wala pang sampung minuto ang unang gawain.'],
    ['Ikaw ang may kontrol.', 'I-edit ang bawat hakbang, oras, at mensahe.'],
  ],
  newPlan: 'Bagong plano',
  confirmNewPlan: 'Burahin ang planong ito at magsimula muli?',
  confirmClearAction: 'Oo, bagong plano',
  exportLabel: 'I-export',
  exportIcs: 'Kalendaryo (.ics)',
  exportJson: 'Plano (.json)',
  exportMd: 'Plano (.md)',
  exportDone: 'Na-download na',
  exportAllDone: 'Tapos na ang lahat ng hakbang — wala nang ie-export sa kalendaryo.',
  syncGcal: 'I-sync sa Google Calendar',
  syncingGcal: 'Nagsi-sync…',
  openGcal: 'Buksan ang Google Calendar',
  duePrefix: 'Deadline:',
  totalAbout: (duration) => `~${duration} kabuuan`,
  tasksDone: (done, total) => `${done} sa ${total} tapos`,
  draftOffline: 'Draft na plano (offline)',
  aiPlan: 'Planong AI',
  estimatesNote: 'Tantiya lamang ang mga oras — i-edit ang bawat hakbang ayon sa araw mo.',
  progress: 'Progreso',
  progressZero: 'Sapat na ang isang hakbang para magsimula.',
  progressMid: 'Bawat maliit na hakbang ay mahalaga.',
  progressDone: 'Tapos na ang buong plano.',
  worthKnowing: 'Mahalagang tandaan',
  clarity: 'Linaw at mga tanong',
  clarityCounts: (c, a) => `${c} tiyak · ${a} itatanong`,
  confirmedReqs: 'Mga tiyak na kailangan',
  noConfirmed: 'Wala pang nakitang tiyak na detalye.',
  worthClarifying: 'Dapat linawin',
  nothingMissing: 'Mukhang walang kulang. Tingnan pa rin ang orihinal na brief.',
  instructorMsg: 'Mensahe para sa guro',
  copyMsg: 'Kopyahin ang mensahe',
  copied: 'Nakopya na',
  copyFallback: 'Piliin ang mensahe at kopyahin ito.',
  taskListTitle: 'Lahat ng hakbang',
  taskListHeading: 'Maliliit na hakbang, sunod-sunod',
  addTask: 'Magdagdag ng hakbang',
  undoRemoved: (title) => `Inalis ang “${title}”.`,
  undo: 'Ibalik',
  allDoneStrong: 'Tapos mo na ang buong plano.',
  allDoneSub: 'Isara na ang laptop. Nagawa mo na.',
  sessionOnlyNote: 'Para sa tab lang na ito. Mabubura kapag isinara ang tab.',
  startHere: 'Magsimula rito',
  nowFocusing: 'Kasalukuyang hakbang',
  priorityOf: (p, t) => `Hakbang ${p} sa ${t}`,
  markDone: 'Markahang tapos',
  doneForNow: 'Tapos na',
  nextTask: 'Susunod na hakbang',
  permissionFirst: 'Itong isa lang muna. Puwede kang huminto pagkatapos.',
  permissionActive: 'Isa-isa lang. Huminto kapag natapos ang timer.',
  permissionDone: 'Magaling. Puwede ka nang huminto o lumipat sa susunod.',
  timerStart: 'Simulan',
  timerPause: 'I-pause',
  timerResume: 'Ituloy',
  timerAgain: 'Ulitin',
  timerDone: 'Tapos na',
  timerReady: 'handa',
  timerRunning: 'tumatakbo',
  timerUp: 'tapos na ang oras',
  timerNoteDefault: 'Gabay lang ang timer, hindi batas.',
  timerNoteUp: 'Tapos na ang oras. Magpatuloy o magpahinga — pareho itong tama.',
  timerNoteDone: 'Tapos na muna. Makapaghihintay ang timer.',
  loadStep: 'Piliin',
  loadedStep: 'Aktibo',
  editTaskName: 'Pangalan ng hakbang',
  editDetails: 'Detalye',
  editDate: 'Petsa',
  editMinutes: 'Minuto',
  saveTask: 'I-save',
  addOwnStep: 'Magdagdag ng sariling hakbang',
  stepNamePlaceholder: 'Tanungin ang grupo kung sino ang may slides',
  stepDetailPlaceholder: 'Anumang makakatulong para madaling simulan.',
  addStepBtn: 'Idagdag',
  errTitle: 'Bigyan ng maikling pangalan ang hakbang.',
  errDate: 'Pumili ng petsa.',
}

const TL: UiCopy = {
  skipToMain: 'Skip sa main content',
  tabPlan: 'Plan',
  tabReminders: 'Reminders',
  reading: 'Pagbasa',
  closeReading: 'Isara ang reading comfort',
  focus: 'Focus',
  exitFocus: 'Exit focus',
  focusedToday: (m) => `${m}m naka-focus`,
  greeting: (hour) => {
    if (hour >= 5 && hour < 12) return 'Good morning'
    if (hour >= 12 && hour < 18) return 'Good afternoon'
    if (hour < 23) return 'Good evening — gentle lang'
    return 'Gabi na — easy lang'
  },
  heroLead: 'Ano ang',
  heroAccent: 'aayusin natin?',
  heroSub:
    'I-paste ang messy na brief, mag-drop ng screenshot, o mag-upload ng syllabus para ma-separate ang confirmed requirements sa kailangan pang itanong—at mag-start sa isang maliit na step.',
  dropTitle: 'I-drop ang brief dito',
  uploadBtn: 'Mag-add ng image, PDF, TXT, o MD',
  readingFiles: 'Binabasa ang files…',
  uploadHint: 'I-drag at i-drop dito, o mag-paste ng screenshot sa ibaba.',
  uploadLimit: (max) => `Hanggang ${max} files · sa browser lang nire-resize ang images`,
  briefLabel: 'I-paste ang assignment, syllabus, o group-chat instruction',
  briefPlaceholder:
    'Halimbawa:\n\nResearch paper on commuting\nDue: December 17 at 11:59 PM\n1,500 words, 5 sources, APA 7…',
  trySample: 'Try a sample',
  minCharsHint: (remaining) => `Mag-add pa ng ${remaining} characters o mag-attach ng file para makagawa ng plan.`,
  shortcutHint: 'Ctrl+Enter para gumawa',
  advancedModel: 'AI model',
  modelLabel: 'Model',
  modelOffline: 'Offline draft mode (walang live AI key).',
  modelLive: (provider) => `Live via ${provider || 'server'}`,
  buildBtn: 'Gawin ang plan ko',
  buildingBtn: 'Binabasa ang brief…',
  cancelBtn: 'Cancel',
  privacyNote: 'Walang account, walang diagnosis. Sa tab lang na ito ang files hanggang i-build ang plan.',
  beliefs: [
    ['Facts muna.', 'Hiwalay ang confirmed requirements sa guesses.'],
    ['Isang maliit na step.', 'Under 10 minutes ang unang task.'],
    ['Ikaw ang may hawak.', 'Pwedeng i-edit ang bawat task, estimate, at message.'],
  ],
  newPlan: 'Bagong plan',
  confirmNewPlan: 'I-clear itong plan at mag-start ng bago?',
  confirmClearAction: 'Oo, bagong plan',
  exportLabel: 'Export',
  exportIcs: 'Calendar (.ics)',
  exportJson: 'Plan (.json)',
  exportMd: 'Plan (.md)',
  exportDone: 'Na-download na',
  exportAllDone: 'Tapos na lahat ng steps — wala nang ie-export sa calendar.',
  syncGcal: 'Sync Google Calendar',
  syncingGcal: 'Nagsi-sync…',
  openGcal: 'Open Google Calendar',
  duePrefix: 'Due:',
  totalAbout: (duration) => `~${duration} total`,
  tasksDone: (done, total) => `${done} of ${total} tapos`,
  draftOffline: 'Draft plan (offline)',
  aiPlan: 'AI plan',
  estimatesNote: 'Guesses lang ang time estimates — i-edit ang kahit anong task para swak sa araw mo.',
  progress: 'Progress',
  progressZero: 'Isang task lang, sapat na para mag-start.',
  progressMid: 'Counted pa rin ang maliliit na steps.',
  progressDone: 'Tapos na ang buong plan.',
  worthKnowing: 'Good to know',
  clarity: 'Clarity & mga tanong',
  clarityCounts: (c, a) => `${c} confirmed · ${a} itatanong`,
  confirmedReqs: 'Confirmed requirements',
  noConfirmed: 'Wala pang nakitang confirmed requirements.',
  worthClarifying: 'Okay na i-clarify',
  nothingMissing: 'Parang walang obvious na kulang. Double-check pa rin ang brief.',
  instructorMsg: 'Message para sa instructor',
  copyMsg: 'Copy message',
  copied: 'Copied',
  copyFallback: 'I-select ang message tapos i-copy.',
  taskListTitle: 'Lahat ng steps',
  taskListHeading: 'Maliliit na steps, in order',
  addTask: 'Add task',
  undoRemoved: (title) => `Inalis ang “${title}”.`,
  undo: 'Undo',
  allDoneStrong: 'Tapos na ang buong path.',
  allDoneSub: 'Pwede nang isara ang laptop. Nagawa mo na.',
  sessionOnlyNote: 'Session-only. Mawawala ang plan kapag sinara itong tab.',
  startHere: 'Start dito',
  nowFocusing: 'Active task',
  priorityOf: (p, t) => `Step ${p} of ${t}`,
  markDone: 'Mark task done',
  doneForNow: 'Tapos na',
  nextTask: 'Next task',
  permissionFirst: 'Ito lang muna. Pwede kang mag-stop pagkatapos.',
  permissionActive: 'Isa-isa lang. Pwede kang huminto pag nag-ring ang timer.',
  permissionDone: 'Nice one. Pwede kang mag-stop o mag-load ng next task.',
  timerStart: 'Start',
  timerPause: 'Pause',
  timerResume: 'Resume',
  timerAgain: 'Ulit',
  timerDone: 'Tapos na',
  timerReady: 'ready',
  timerRunning: 'ongoing',
  timerUp: 'tapos na ang timer',
  timerNoteDefault: 'Nudge lang ang timer, hindi strict rule.',
  timerNoteUp: 'Tapos na ang oras. Tuloy o pahinga — parehong counted.',
  timerNoteDone: 'Tapos na muna. Pwede nang magpahinga ang timer.',
  loadStep: 'Load',
  loadedStep: 'Active',
  editTaskName: 'Task name',
  editDetails: 'Details',
  editDate: 'Date',
  editMinutes: 'Minutes',
  saveTask: 'Save task',
  addOwnStep: 'Mag-add ng sariling task',
  stepNamePlaceholder: 'Tanungin ang group kung sino ang may slides',
  stepDetailPlaceholder: 'Kahit anong detail para mas madaling simulan.',
  addStepBtn: 'Add task',
  errTitle: 'Bigyan ng maikling pangalan ang task.',
  errDate: 'Pumili ng date.',
}

export function uiCopy(language: Language): UiCopy {
  if (language === 'fil') return FIL
  if (language === 'tl') return TL
  return EN
}
