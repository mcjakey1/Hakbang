import { useRef, useState } from 'react'
import { ArrowRight, FileText, ShieldCheck, Sparkles } from 'lucide-react'
import type { Language } from '../types'
import { getSamples } from '../lib/samples'
import { LanguageToggle } from './LanguageToggle'

interface InputScreenProps {
  language: Language
  onLanguageChange: (language: Language) => void
  onBuild: (text: string) => void
  busy: boolean
  error: string
}

export function InputScreen({ language, onLanguageChange, onBuild, busy, error }: InputScreenProps) {
  const [text, setText] = useState('')
  const [activeSample, setActiveSample] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const samples = getSamples()
  const canBuild = text.trim().length >= 24 && !busy

  function applySample(id: string) {
    const sample = samples.find((item) => item.id === id)
    if (!sample) return
    setText(sample.text)
    setActiveSample(id)
    textareaRef.current?.focus()
  }

  return (
    <main className="input-screen">
      <div className="hero-grid">
        <section className="hero-copy" aria-labelledby="hero-title">
          <p className="eyebrow">
            <span className="eyebrow__dot" />
            Track 01 · Learning support
          </p>
          <h1 id="hero-title">
            Start the assignment with <em>one small step.</em>
          </h1>
          <p className="hero-lede">
            Paste a syllabus line, an assignment brief, or a group-chat instruction. Hakbang turns it into a dated
            path, honest guesses at the time, and a first step you can do in ten minutes.
          </p>

          <ol className="hero-steps" aria-label="How Hakbang works">
            <li>
              <span className="hero-steps__number">01</span>
              <div>
                <strong>Paste the messy version.</strong>
                <p>Keep the deadline, the vague verbs, all of it.</p>
              </div>
            </li>
            <li>
              <span className="hero-steps__number">02</span>
              <div>
                <strong>Get a plan you can edit.</strong>
                <p>Every step has a date and a time guess. Delete what does not fit.</p>
              </div>
            </li>
            <li>
              <span className="hero-steps__number">03</span>
              <div>
                <strong>Do the first ten minutes.</strong>
                <p>One tiny start. No need to finish the whole thing today.</p>
              </div>
            </li>
          </ol>

          <p className="hero-privacy">
            <ShieldCheck size={16} aria-hidden="true" />
            No account. No diagnosis. Your text stays in this browser tab.
          </p>
        </section>

        <section className="paste-card" aria-labelledby="paste-title">
          <div className="paste-card__head">
            <div>
              <p className="card-kicker">One task, one plan</p>
              <h2 id="paste-title">Drop the brief here</h2>
            </div>
            <span className="paste-card__icon" aria-hidden="true">
              <FileText size={20} />
            </span>
          </div>

          <label className="sr-only" htmlFor="brief">
            Paste your assignment or syllabus text
          </label>
          <textarea
            id="brief"
            ref={textareaRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setActiveSample(null)
            }}
            placeholder={`For example:\n\nResearch paper on commuting\nDue: December 17 at 11:59 PM\n1,500 words, 5 sources, APA 7…`}
            spellCheck
            aria-describedby="brief-note"
          />

          <div className="sample-row">
            <span className="sample-row__label">
              <Sparkles size={14} aria-hidden="true" />
              Try a sample
            </span>
            <div className="sample-chips">
              {samples.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className="sample-chip"
                  aria-pressed={activeSample === sample.id}
                  onClick={() => applySample(sample.id)}
                  title={sample.blurb}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="paste-card__language">
            <span id="plan-language-label">Plan language</span>
            <LanguageToggle value={language} onChange={onLanguageChange} compact />
          </div>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          <button type="button" className="build-button" disabled={!canBuild} onClick={() => onBuild(text)}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" />
                Reading the brief…
              </>
            ) : (
              <>
                Build my plan
                <ArrowRight size={19} aria-hidden="true" />
              </>
            )}
          </button>

          <p className="paste-card__note" id="brief-note">
            We will find the deadline. You can fix every step after.
          </p>
        </section>
      </div>

      <footer className="input-footer">
        <p>Estimates are guesses. The plan is yours. The deadline is still the teacher’s.</p>
        <p>Built for the NeuroBuild AI Challenge · Mapúa University</p>
      </footer>
    </main>
  )
}
