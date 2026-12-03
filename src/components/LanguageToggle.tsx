import type { Language } from '../types'

interface LanguageToggleProps {
  value: Language
  onChange: (language: Language) => void
  compact?: boolean
}

const LABELS: Record<Language, { full: string; short: string; title: string }> = {
  en: { full: 'English', short: 'EN', title: 'Use English' },
  fil: { full: 'Filipino', short: 'FIL', title: 'Use Filipino' },
  tl: { full: 'Taglish', short: 'TL', title: 'Use Taglish' },
}

export function LanguageToggle({ value, onChange, compact = false }: LanguageToggleProps) {
  return (
    <div className={`segmented${compact ? ' segmented--compact' : ''}`} role="group" aria-label="Language">
      {(Object.keys(LABELS) as Language[]).map((language) => (
        <button
          key={language}
          type="button"
          aria-pressed={value === language}
          aria-label={LABELS[language].title}
          title={LABELS[language].title}
          onClick={() => onChange(language)}
        >
          {compact ? LABELS[language].short : LABELS[language].full}
        </button>
      ))}
    </div>
  )
}
