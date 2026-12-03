import { useEffect, useId, useRef, useState } from 'react'
import type { Language } from '../types'
import {
  DEFAULT_READING_PREFS,
  FONT_SCALES,
  LINE_SPACINGS,
  applyReadingPrefs,
  loadReadingPrefs,
  readingPrefsLabels,
  saveReadingPrefs,
  stepFontScale,
  type ReaderFont,
  type ReadingPrefs,
} from '../lib/readingPrefs'
import styles from './ReadingPrefsBar.module.css'

export interface ReadingPrefsBarProps {
  language?: Language
  onChange?: (prefs: ReadingPrefs) => void
}

/**
 * Self-contained reading comfort toolbar. Mount once; it loads, applies, and
 * persists prefs itself. `onChange` is only a notification hook.
 */
export function ReadingPrefsBar({ language = 'en', onChange }: ReadingPrefsBarProps) {
  const labels = readingPrefsLabels(language)
  const [prefs, setPrefs] = useState<ReadingPrefs>(loadReadingPrefs)
  const baseId = useId()
  const onChangeRef = useRef(onChange)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    applyReadingPrefs(prefs)
    saveReadingPrefs(prefs)
    onChangeRef.current?.(prefs)
  }, [prefs])

  function update(patch: Partial<ReadingPrefs>) {
    setPrefs((current) => ({ ...current, ...patch }))
  }

  return (
    <section className={styles.bar} aria-label={labels.title}>
      <h2 className={styles.title}>{labels.title}</h2>

      <div className={styles.group} role="group" aria-labelledby={`${baseId}-size`}>
        <span className={styles.label} id={`${baseId}-size`}>
          {labels.textSize}
        </span>
        <div className={styles.stepper}>
          <button
            type="button"
            className={styles.stepButton}
            onClick={() => update({ fontScale: stepFontScale(prefs.fontScale, -1) })}
            disabled={prefs.fontScale <= FONT_SCALES[0]}
            aria-label={labels.smaller}
          >
            A−
          </button>
          <output className={styles.scale} aria-live="polite">
            {Math.round(prefs.fontScale * 100)}%
          </output>
          <button
            type="button"
            className={styles.stepButton}
            onClick={() => update({ fontScale: stepFontScale(prefs.fontScale, 1) })}
            disabled={prefs.fontScale >= FONT_SCALES[FONT_SCALES.length - 1]}
            aria-label={labels.larger}
          >
            A+
          </button>
        </div>
      </div>

      <label className={styles.group}>
        <span className={styles.label}>{labels.lineSpacing}</span>
        <select
          className={styles.select}
          value={prefs.lineSpacing}
          onChange={(event) => update({ lineSpacing: Number(event.target.value) })}
        >
          {LINE_SPACINGS.map((spacing) => (
            <option key={spacing} value={spacing}>
              {spacing}×
            </option>
          ))}
        </select>
      </label>

      <label className={styles.group}>
        <span className={styles.label}>{labels.font}</span>
        <select
          className={styles.select}
          value={prefs.font}
          onChange={(event) => update({ font: event.target.value as ReaderFont })}
        >
          <option value="default">{labels.fontDefault}</option>
          <option value="dyslexic">{labels.fontDyslexic}</option>
          <option value="calm">{labels.fontCalm}</option>
        </select>
      </label>

      <label className={styles.group}>
        <span className={styles.label}>{labels.contrast}</span>
        <select
          className={styles.select}
          value={prefs.contrast}
          onChange={(event) => update({ contrast: event.target.value === 'calm' ? 'calm' : 'standard' })}
        >
          <option value="standard">{labels.contrastStandard}</option>
          <option value="calm">{labels.contrastCalm}</option>
        </select>
      </label>

      <label className={styles.check}>
        <input
          type="checkbox"
          checked={prefs.reduceMotion}
          onChange={(event) => update({ reduceMotion: event.target.checked })}
        />
        <span>{labels.reduceMotion}</span>
      </label>

      <button type="button" className={styles.reset} onClick={() => update(DEFAULT_READING_PREFS)}>
        {labels.reset}
      </button>
    </section>
  )
}
