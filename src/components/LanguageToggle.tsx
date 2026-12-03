import type { Language } from '../types'

interface LanguageToggleProps {
  value: Language
  onChange: (language: Language) => void
  compact?: boolean
}

export function LanguageToggle({ value, onChange, compact = false }: LanguageToggleProps) {
  return (
    <div className={`segmented${compact ? ' segmented--compact' : ''}`} role="group" aria-label="Plan language">
      <button
        type="button"
        aria-pressed={value === 'en'}
        onClick={() => onChange('en')}
        title="Write the plan in English"
      >
        English
      </button>
      <button
        type="button"
        aria-pressed={value === 'tl'}
        onClick={() => onChange('tl')}
        title="Write the plan in Taglish"
      >
        Taglish
      </button>
    </div>
  )
}
