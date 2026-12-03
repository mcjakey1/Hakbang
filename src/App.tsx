import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, FlaskConical, Focus, ListTodo, Minimize2, SlidersHorizontal, X } from 'lucide-react'
import type { Language, Plan } from './types'
import { InputScreen } from './components/InputScreen'
import { LabBenchTab } from './components/LabBenchTab'
import { PlanScreen } from './components/PlanScreen'
import { Logo } from './components/Logo'
import { ReminderToast, RemindersTab } from './components/RemindersTab'
import { ReadingPrefsBar } from './components/ReadingPrefsBar'
import { resetGoogleCalendarSession } from './lib/calendar'
import { applyReadingPrefs, loadAssistPrefs, loadReadingPrefs, type AssistPrefs } from './lib/readingPrefs'
import { type LabGuide, SAMPLE_LAB_GUIDE } from './lib/labManual'
import { useReminders } from './lib/reminders'
import { uiCopy } from './lib/uiCopy'

const PLAN_KEY = 'hakbang.plan.v1'
const PLAN_META_KEY = 'hakbang.planMeta.v1'
const LANGUAGE_KEY = 'hakbang.language'
const FOCUSED_KEY = 'hakbang.focusedMinutes.v1'

type PlanMeta = {
  fallback: boolean
  provider?: string
  model?: string
}

function normalizePlan(plan: Plan): Plan {
  const ordered = [...plan.steps].sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))
  const priorityById = new Map(ordered.map((step, index) => [step.id, index + 1]))
  return {
    ...plan,
    confirmedRequirements: plan.confirmedRequirements ?? [],
    uncertainties: plan.uncertainties ?? [],
    clarificationMessage: plan.clarificationMessage ?? { en: '', fil: '', tl: '' },
    taskGroups: plan.taskGroups ?? [],
    steps: plan.steps.map((step, index) => ({
      ...step,
      priority: priorityById.get(step.id) ?? index + 1,
    })),
  }
}

function loadPlan(): Plan | null {
  try {
    const raw = sessionStorage.getItem(PLAN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Plan
    if (parsed?.version !== 1 || !Array.isArray(parsed.steps)) return null
    return normalizePlan(parsed)
  } catch {
    return null
  }
}

function loadPlanMeta(): PlanMeta | null {
  try {
    const raw = sessionStorage.getItem(PLAN_META_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PlanMeta
    return typeof parsed?.fallback === 'boolean' ? parsed : null
  } catch {
    return null
  }
}

function loadLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY)
    return saved === 'fil' || saved === 'tl' ? saved : 'en'
  } catch {
    return 'en'
  }
}

function loadFocusedMinutes(): number {
  try {
    const value = Number(sessionStorage.getItem(FOCUSED_KEY))
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
  } catch {
    return 0
  }
}

function clockLabel(date: Date): string {
  return new Intl.DateTimeFormat('en-PH', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

export default function App() {
  const [plan, setPlan] = useState<Plan | null>(loadPlan)
  const [planMeta, setPlanMeta] = useState<PlanMeta | null>(
    () => loadPlanMeta() ?? (loadPlan() ? { fallback: true } : null),
  )
  const [tab, setTab] = useState<'plan' | 'lab' | 'reminders'>('plan')
  const [language, setLanguage] = useState<Language>(loadLanguage)
  const [focusMode, setFocusMode] = useState(false)
  const [showReading, setShowReading] = useState(false)
  const [assistPrefs, setAssistPrefs] = useState<AssistPrefs>(loadAssistPrefs)
  const [labGuides, setLabGuides] = useState<LabGuide[]>([SAMPLE_LAB_GUIDE])
  const [labInitialView, setLabInitialView] = useState<'bench' | 'library'>('bench')
  const [labSessionKey, setLabSessionKey] = useState(0)
  const [clock, setClock] = useState(() => new Date())
  const [focusedMinutes, setFocusedMinutes] = useState(loadFocusedMinutes)

  const readingTriggerRef = useRef<HTMLButtonElement>(null)
  const readingPopoverRef = useRef<HTMLDivElement>(null)

  const copy = uiCopy(language)
  const bumpFocus = useCallback(() => setFocusedMinutes((minutes) => minutes + 1), [])
  const reminders = useReminders({ onFocusMinute: bumpFocus, language })

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    document.documentElement.lang = language === 'fil' ? 'fil' : language === 'tl' ? 'tl' : 'en'
    try {
      localStorage.setItem(LANGUAGE_KEY, language)
    } catch {
      // Language choice is a convenience, not a requirement.
    }
  }, [language])

  useEffect(() => {
    try {
      if (plan) sessionStorage.setItem(PLAN_KEY, JSON.stringify(plan))
      else sessionStorage.removeItem(PLAN_KEY)
    } catch {
      // A private window may block storage. The app still works in memory.
    }
  }, [plan])

  useEffect(() => {
    try {
      if (planMeta) sessionStorage.setItem(PLAN_META_KEY, JSON.stringify(planMeta))
      else sessionStorage.removeItem(PLAN_META_KEY)
    } catch {
      // Meta is helpful, not required.
    }
  }, [planMeta])

  useEffect(() => {
    try {
      sessionStorage.setItem(FOCUSED_KEY, String(focusedMinutes))
    } catch {
      // Focused minutes are session-only.
    }
  }, [focusedMinutes])

  useEffect(() => {
    applyReadingPrefs(loadReadingPrefs())
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [tab, plan?.createdAt])

  // Reading popover: move focus in, close on Escape or outside click, restore focus on close.
  useEffect(() => {
    if (!showReading) return
    const firstFocusable = readingPopoverRef.current?.querySelector<HTMLElement>(
      'button, select, input, [tabindex]:not([tabindex="-1"])',
    )
    firstFocusable?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setShowReading(false)
        readingTriggerRef.current?.focus()
      }
    }
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node | null
      if (!target) return
      if (readingPopoverRef.current?.contains(target) || readingTriggerRef.current?.contains(target)) return
      setShowReading(false)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [showReading])

  // Escape exits Focus Mode.
  useEffect(() => {
    if (!focusMode) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setFocusMode(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [focusMode])

  function handlePlanReady(next: Plan, meta: PlanMeta) {
    resetGoogleCalendarSession()
    setPlan(normalizePlan(next))
    setPlanMeta(meta)
    setLanguage(next.language)
    setTab('plan')
  }

  function handleClearPlan() {
    resetGoogleCalendarSession()
    setPlan(null)
    setPlanMeta(null)
    setFocusMode(false)
    setTab('plan')
    setShowReading(false)
  }

  function handlePlanChange(next: Plan) {
    setPlan(next)
    if (next.language !== language) setLanguage(next.language)
  }

  function handleLanguageChange(next: Language) {
    setLanguage(next)
    if (plan) setPlan({ ...plan, language: next })
  }

  function toggleFocus() {
    if (!plan) return
    if (!focusMode) {
      setTab('plan')
      setShowReading(false)
    }
    setFocusMode((active) => !active)
  }

  return (
    <div className={`app${focusMode ? ' app--focus' : ''}`}>
      <a className="skip-link" href="#main-content">
        {copy.skipToMain}
      </a>

      <header className="momentum-header">
        <div className="momentum-header__left">
          <div className="brand">
            <Logo />
            <span className="brand__name">hakbang</span>
          </div>
          <nav className="app-tabs" aria-label="Workspace">
            <button type="button" aria-current={tab === 'plan' ? 'page' : undefined} onClick={() => setTab('plan')}>
              <ListTodo size={15} aria-hidden="true" />
              {copy.tabPlan}
            </button>
            <button type="button" aria-current={tab === 'lab' ? 'page' : undefined} onClick={() => setTab('lab')}>
              <FlaskConical size={15} aria-hidden="true" />
              Lab
            </button>
            <button
              type="button"
              aria-current={tab === 'reminders' ? 'page' : undefined}
              onClick={() => setTab('reminders')}
            >
              <Bell size={15} aria-hidden="true" />
              {copy.tabReminders}
            </button>
          </nav>
        </div>

        <div className="clock-block">
          <time dateTime={clock.toISOString()} className="clock-block__time">
            {clockLabel(clock)}
          </time>
          <span className="clock-block__greeting">{copy.greeting(clock.getHours())}</span>
        </div>

        <div className="momentum-header__right">
          {focusedMinutes > 0 ? <span className="focus-counter">{copy.focusedToday(focusedMinutes)}</span> : null}
          <button
            ref={readingTriggerRef}
            type="button"
            className={`tool-pill${showReading ? ' is-on' : ''}`}
            aria-expanded={showReading}
            aria-controls="reading-preferences"
            onClick={() => setShowReading((open) => !open)}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            {copy.reading}
          </button>
          {plan ? (
            focusMode ? (
              <button type="button" className="tool-pill focus-exit" onClick={toggleFocus}>
                <Minimize2 size={15} aria-hidden="true" />
                {copy.exitFocus}
              </button>
            ) : (
              <button
                type="button"
                className="tool-pill"
                onClick={toggleFocus}
                title="Show only the clock and active task timer (Esc to exit)"
              >
                <Focus size={15} aria-hidden="true" />
                {copy.focus}
              </button>
            )
          ) : null}
        </div>
      </header>

      {showReading ? (
        <div
          ref={readingPopoverRef}
          className="reading-popover"
          id="reading-preferences"
          role="dialog"
          aria-label={copy.reading}
        >
          <div className="reading-popover__head">
            <button
              type="button"
              className="icon-button"
              aria-label={copy.closeReading}
              onClick={() => {
                setShowReading(false)
                readingTriggerRef.current?.focus()
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <ReadingPrefsBar
            language={language}
            onLanguageChange={handleLanguageChange}
            onAssistChange={setAssistPrefs}
          />
        </div>
      ) : null}

      <div className="tab-panel" id={tab === 'plan' ? 'main-content' : undefined} hidden={tab !== 'plan'}>
        {plan ? (
          <PlanScreen
            plan={plan}
            fallback={planMeta?.fallback ?? true}
            provider={planMeta?.provider}
            model={planMeta?.model}
            assistPrefs={assistPrefs}
            onPlanChange={handlePlanChange}
            onNewPlan={handleClearPlan}
            onFocusMinute={bumpFocus}
          />
        ) : (
          <InputScreen
            language={language}
            onPlanReady={handlePlanReady}
            onLabManualsReady={(nextGuides) => {
              setLabGuides(nextGuides)
              setLabInitialView(nextGuides.length > 1 ? 'library' : 'bench')
              setLabSessionKey((k) => k + 1)
              setTab('lab')
            }}
          />
        )}
      </div>

      <div className="tab-panel" id={tab === 'lab' ? 'main-content' : undefined} hidden={tab !== 'lab'}>
        <LabBenchTab
          key={labSessionKey}
          language={language}
          assistPrefs={assistPrefs}
          guides={labGuides}
          initialPage={labInitialView}
          onGuidesChange={setLabGuides}
        />
      </div>

      <div className="tab-panel" id={tab === 'reminders' ? 'main-content' : undefined} hidden={tab !== 'reminders'}>
        <main className="reminders-screen">
          <RemindersTab language={language} state={reminders} />
        </main>
      </div>

      {focusMode ? null : <ReminderToast language={language} state={reminders} />}
    </div>
  )
}
