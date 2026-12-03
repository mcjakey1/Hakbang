import { useCallback, useEffect, useState } from 'react'
import { Bell, Focus, Leaf, ListTodo, Minimize2, SlidersHorizontal, Sun, X } from 'lucide-react'
import type { Language, Plan } from './types'
import { InputScreen } from './components/InputScreen'
import { PlanScreen } from './components/PlanScreen'
import { Logo } from './components/Logo'
import { LanguageToggle } from './components/LanguageToggle'
import { ReminderToast, RemindersTab } from './components/RemindersTab'
import { ReadingPrefsBar } from './components/ReadingPrefsBar'
import { applyReadingPrefs, loadReadingPrefs } from './lib/readingPrefs'
import { useReminders } from './lib/reminders'

const PLAN_KEY = 'hakbang.plan.v1'
const PLAN_META_KEY = 'hakbang.planMeta.v1'
const LANGUAGE_KEY = 'hakbang.language'
const FOCUSED_KEY = 'hakbang.focusedMinutes.v1'
const SURFACE_KEY = 'hakbang.surface'

type PlanMeta = {
  fallback: boolean
  provider?: string
  model?: string
}

type Surface = 'calm' | 'ambient'

function normalizePlan(plan: Plan): Plan {
  return {
    ...plan,
    confirmedRequirements: plan.confirmedRequirements ?? [],
    uncertainties: plan.uncertainties ?? [],
    clarificationMessage: plan.clarificationMessage ?? { en: '', fil: '', tl: '' },
    taskGroups: plan.taskGroups ?? [],
    steps: plan.steps.map((step, index) => ({ ...step, priority: step.priority ?? index + 1 })),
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

function loadSurface(): Surface {
  try {
    return localStorage.getItem(SURFACE_KEY) === 'ambient' ? 'ambient' : 'calm'
  } catch {
    return 'calm'
  }
}

function greetingFor(hour: number, language: Language): string {
  const morning = hour >= 5 && hour < 12
  const afternoon = hour >= 12 && hour < 18
  if (language === 'fil') {
    if (morning) return 'Magandang umaga'
    if (afternoon) return 'Magandang hapon'
    return 'Magandang gabi'
  }
  if (language === 'tl') {
    if (morning) return 'Good morning'
    if (afternoon) return 'Good afternoon'
    return 'Good evening — gentle lang'
  }
  if (morning) return 'Good morning'
  if (afternoon) return 'Good afternoon'
  if (hour < 23) return 'Good evening'
  return 'Still awake?'
}

function clockLabel(date: Date): string {
  return new Intl.DateTimeFormat('en-PH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export default function App() {
  const [plan, setPlan] = useState<Plan | null>(loadPlan)
  const [planMeta, setPlanMeta] = useState<PlanMeta | null>(() => loadPlanMeta() ?? (loadPlan() ? { fallback: true } : null))
  const [tab, setTab] = useState<'plan' | 'reminders'>('plan')
  const [language, setLanguage] = useState<Language>(loadLanguage)
  const [surface, setSurface] = useState<Surface>(loadSurface)
  const [focusMode, setFocusMode] = useState(false)
  const [showReading, setShowReading] = useState(false)
  const [clock, setClock] = useState(() => new Date())
  const [focusedMinutes, setFocusedMinutes] = useState(loadFocusedMinutes)

  const bumpFocus = useCallback(() => setFocusedMinutes((minutes) => minutes + 1), [])
  const reminders = useReminders({ onFocusMinute: bumpFocus })

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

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
      localStorage.setItem(LANGUAGE_KEY, language)
    } catch {
      // Language choice is a convenience, not a requirement.
    }
  }, [language])

  useEffect(() => {
    try {
      sessionStorage.setItem(FOCUSED_KEY, String(focusedMinutes))
    } catch {
      // Focused minutes are session-only.
    }
  }, [focusedMinutes])

  useEffect(() => {
    try {
      localStorage.setItem(SURFACE_KEY, surface)
    } catch {
      // Surface choice is a convenience.
    }
  }, [surface])

  useEffect(() => {
    applyReadingPrefs(loadReadingPrefs())
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [tab, plan?.createdAt])

  function handlePlanReady(next: Plan, meta: PlanMeta) {
    setPlan(normalizePlan(next))
    setPlanMeta(meta)
    setLanguage(next.language)
    setTab('plan')
  }

  function handleNewPlan() {
    if (plan && !window.confirm('Start a new plan? This clears the current plan from this tab.')) return
    setPlan(null)
    setPlanMeta(null)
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
    <div className={`app surface-${surface}${focusMode ? ' app--focus' : ''}`}>
      <header className="momentum-header">
        <div className="momentum-header__left">
          <div className="brand">
            <Logo />
            <span className="brand__name">hakbang</span>
          </div>
          <nav className="app-tabs" aria-label="Workspace">
            <button type="button" aria-current={tab === 'plan' ? 'page' : undefined} onClick={() => setTab('plan')}>
              <ListTodo size={15} aria-hidden="true" />
              Plan
            </button>
            <button
              type="button"
              aria-current={tab === 'reminders' ? 'page' : undefined}
              onClick={() => setTab('reminders')}
            >
              <Bell size={15} aria-hidden="true" />
              Reminders
            </button>
          </nav>
        </div>

        <div className="clock-block">
          <time dateTime={clock.toISOString()} className="clock-block__time">
            {clockLabel(clock)}
          </time>
          <span className="clock-block__greeting">{greetingFor(clock.getHours(), language)}</span>
        </div>

        <div className="momentum-header__right">
          <span className="focus-counter" aria-live="polite">
            {focusedMinutes}m Focused Today
          </span>
          <button
            type="button"
            className={`tool-pill${showReading ? ' is-on' : ''}`}
            aria-expanded={showReading}
            aria-controls="reading-preferences"
            onClick={() => setShowReading((open) => !open)}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            Reading
          </button>
          {focusMode ? (
            <button type="button" className="tool-pill focus-exit" onClick={toggleFocus}>
              <Minimize2 size={15} aria-hidden="true" />
              Exit focus
            </button>
          ) : (
            <button
              type="button"
              className="tool-pill"
              onClick={toggleFocus}
              disabled={!plan}
              title={plan ? 'Show only the clock and active task timer' : 'Build a plan first'}
            >
              <Focus size={15} aria-hidden="true" />
              Focus
            </button>
          )}
          <button
            type="button"
            className={`tool-pill${surface === 'ambient' ? ' is-on' : ''}`}
            onClick={() => setSurface((current) => (current === 'calm' ? 'ambient' : 'calm'))}
            aria-pressed={surface === 'ambient'}
            title="Switch between Calm Paper and Ambient Nature"
          >
            {surface === 'calm' ? <Sun size={15} aria-hidden="true" /> : <Leaf size={15} aria-hidden="true" />}
            {surface === 'calm' ? 'Calm' : 'Ambient'}
          </button>
          <LanguageToggle value={language} onChange={handleLanguageChange} compact />
        </div>
      </header>

      {showReading ? (
        <div className="reading-popover" id="reading-preferences" role="dialog" aria-label="Reading comfort">
          <div className="reading-popover__head">
            <button type="button" className="icon-button" aria-label="Close reading comfort" onClick={() => setShowReading(false)}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <ReadingPrefsBar language={language} />
        </div>
      ) : null}

      <div className="tab-panel" hidden={tab !== 'plan'}>
        {plan ? (
          <PlanScreen
            plan={plan}
            fallback={planMeta?.fallback ?? true}
            provider={planMeta?.provider}
            model={planMeta?.model}
            onPlanChange={handlePlanChange}
            onNewPlan={handleNewPlan}
            onFocusMinute={bumpFocus}
          />
        ) : (
          <InputScreen
            language={language}
            onLanguageChange={handleLanguageChange}
            onPlanReady={handlePlanReady}
          />
        )}
      </div>

      <div className="tab-panel" hidden={tab !== 'reminders'}>
        <main className="reminders-screen">
          <RemindersTab language={language} state={reminders} />
        </main>
      </div>

      <ReminderToast language={language} state={reminders} />
    </div>
  )
}
