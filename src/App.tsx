import { useEffect, useState } from 'react'
import type { Language, Plan } from './types'
import { buildPlan } from './lib/planner'
import { InputScreen } from './components/InputScreen'
import { PlanScreen } from './components/PlanScreen'
import { Logo } from './components/Logo'

const PLAN_KEY = 'hakbang.plan.v1'
const LANGUAGE_KEY = 'hakbang.language'

function loadPlan(): Plan | null {
  try {
    const raw = sessionStorage.getItem(PLAN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Plan
    if (parsed?.version !== 1 || !Array.isArray(parsed.steps)) return null
    return parsed
  } catch {
    return null
  }
}

function loadLanguage(): Language {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === 'tl' ? 'tl' : 'en'
  } catch {
    return 'en'
  }
}

export default function App() {
  const [plan, setPlan] = useState<Plan | null>(loadPlan)
  const [view, setView] = useState<'input' | 'plan'>(plan ? 'plan' : 'input')
  const [language, setLanguage] = useState<Language>(loadLanguage)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
      localStorage.setItem(LANGUAGE_KEY, language)
    } catch {
      // Language choice is a convenience, not a requirement.
    }
  }, [language])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [view])

  async function handleBuild(text: string) {
    setError('')
    setBusy(true)
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 420))
      const next = buildPlan(text, language)
      setPlan(next)
      setView('plan')
    } catch {
      setError('Something went wrong while reading that. Try a shorter paste.')
    } finally {
      setBusy(false)
    }
  }

  function handleNewPlan() {
    if (plan && !window.confirm('Start a new plan? This clears the current plan from this tab.')) return
    setPlan(null)
    setView('input')
    setError('')
  }

  function handlePlanChange(next: Plan) {
    setPlan(next)
    if (next.language !== language) setLanguage(next.language)
  }

  return (
    <div className="app">
      <header className="site-header">
        <div className="site-header__inner">
          <div className="brand">
            <Logo />
            <span className="brand__name">hakbang</span>
            <span className="brand__tag">student planner</span>
          </div>
          <p className="header-note">
            {view === 'plan' ? 'Saved only in this tab' : 'One task. One plan. One first step.'}
          </p>
        </div>
      </header>

      <div className="screen-fade" key={view}>
        {view === 'input' || !plan ? (
          <InputScreen
            language={language}
            onLanguageChange={setLanguage}
            onBuild={handleBuild}
            busy={busy}
            error={error}
          />
        ) : (
          <PlanScreen plan={plan} onPlanChange={handlePlanChange} onNewPlan={handleNewPlan} />
        )}
      </div>
    </div>
  )
}
