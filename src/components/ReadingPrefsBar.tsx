import { useEffect, useId, useRef, useState } from 'react'
import type { Language } from '../types'
import {
  DEFAULT_ASSIST_PREFS,
  DEFAULT_READING_PREFS,
  FONT_SCALES,
  LINE_SPACINGS,
  applyReadingPrefs,
  loadAssistPrefs,
  loadReadingPrefs,
  readingPrefsLabels,
  saveAssistPrefs,
  saveReadingPrefs,
  stepFontScale,
  type AssistPrefs,
  type ReaderFont,
  type ReadingPrefs,
  type TtsEngine,
} from '../lib/readingPrefs'
import styles from './ReadingPrefsBar.module.css'

export interface ReadingPrefsBarProps {
  language?: Language
  onLanguageChange?: (language: Language) => void
  surface?: 'calm' | 'ambient'
  onSurfaceChange?: (surface: 'calm' | 'ambient') => void
  onChange?: (prefs: ReadingPrefs) => void
  onAssistChange?: (assist: AssistPrefs) => void
}

/**
 * Self-contained reading comfort toolbar. Mount once; it loads, applies, and
 * persists prefs itself. `onChange` is only a notification hook.
 */
export function ReadingPrefsBar({
  language = 'en',
  onLanguageChange,
  surface = 'calm',
  onSurfaceChange,
  onChange,
  onAssistChange,
}: ReadingPrefsBarProps) {
  const labels = readingPrefsLabels(language)
  const [prefs, setPrefs] = useState<ReadingPrefs>(loadReadingPrefs)
  const [assist, setAssist] = useState<AssistPrefs>(loadAssistPrefs)
  const [bionicAdv, setBionicAdv] = useState(false)
  const [ttsAdv, setTtsAdv] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const baseId = useId()
  const onChangeRef = useRef(onChange)
  const onAssistRef = useRef(onAssistChange)

  useEffect(() => {
    onChangeRef.current = onChange
    onAssistRef.current = onAssistChange
  }, [onChange, onAssistChange])

  useEffect(() => {
    applyReadingPrefs(prefs)
    saveReadingPrefs(prefs)
    onChangeRef.current?.(prefs)
  }, [prefs])

  useEffect(() => {
    saveAssistPrefs(assist)
    onAssistRef.current?.(assist)
  }, [assist])

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const load = () => setVoices(window.speechSynthesis.getVoices())
    load()
    window.speechSynthesis.addEventListener?.('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load)
  }, [])

  function update(patch: Partial<ReadingPrefs>) {
    setPrefs((current) => ({ ...current, ...patch }))
  }

  function updateAssist(patch: Partial<AssistPrefs>) {
    setAssist((current) => ({ ...current, ...patch }))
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
        <span className={styles.label}>Language</span>
        <select
          className={styles.select}
          value={assist.labLanguage === 'ceb' ? 'ceb' : language}
          onChange={(event) => {
            const val = event.target.value
            if (val === 'ceb') {
              updateAssist({ labLanguage: 'ceb' })
            } else {
              updateAssist({ labLanguage: 'auto' })
              onLanguageChange?.(val as Language)
            }
          }}
        >
          <option value="en">English</option>
          <option value="fil">Filipino</option>
          <option value="tl">Taglish</option>
          <option value="ceb">Bisaya (Lab)</option>
        </select>
      </label>

      {onSurfaceChange && (
        <label className={styles.group}>
          <span className={styles.label}>Background</span>
          <select
            className={styles.select}
            value={surface}
            onChange={(event) => onSurfaceChange(event.target.value === 'ambient' ? 'ambient' : 'calm')}
          >
            <option value="calm">Calm Paper</option>
            <option value="ambient">Ambient</option>
          </select>
        </label>
      )}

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

      <div className={styles.divider} />

      <div className={styles.assistRow}>
        <label className={styles.switchRow}>
          <span>Bionic reading</span>
          <input
            type="checkbox"
            role="switch"
            className={styles.switch}
            checked={assist.bionic}
            onChange={(event) => updateAssist({ bionic: event.target.checked })}
          />
        </label>
        {assist.bionic && (
          <button type="button" className={styles.advBtn} onClick={() => setBionicAdv((v) => !v)}>
            {bionicAdv ? 'Hide advanced' : 'Advanced'}
          </button>
        )}
      </div>
      {assist.bionic && bionicAdv && (
        <div className={styles.advBox}>
          <label className={styles.rangeLabel}>
            <span>Fixation: {assist.bionicFixation}/5</span>
            <input
              type="range"
              min="1"
              max="5"
              step="1"
              value={assist.bionicFixation}
              onChange={(e) => updateAssist({ bionicFixation: Number(e.target.value) })}
            />
          </label>
          <label className={styles.rangeLabel}>
            <span>Saccade: every {assist.bionicSaccade}w</span>
            <input
              type="range"
              min="1"
              max="3"
              step="1"
              value={assist.bionicSaccade}
              onChange={(e) => updateAssist({ bionicSaccade: Number(e.target.value) })}
            />
          </label>
          <label className={styles.rangeLabel}>
            <span>Tail opacity: {Math.round(assist.bionicOpacity * 100)}%</span>
            <input
              type="range"
              min="0.4"
              max="1"
              step="0.05"
              value={assist.bionicOpacity}
              onChange={(e) => updateAssist({ bionicOpacity: Number(e.target.value) })}
            />
          </label>
        </div>
      )}

      <div className={styles.assistRow}>
        <label className={styles.switchRow}>
          <span>Read aloud</span>
          <input
            type="checkbox"
            role="switch"
            className={styles.switch}
            checked={assist.ttsEnabled}
            onChange={(event) => updateAssist({ ttsEnabled: event.target.checked })}
          />
        </label>
        {assist.ttsEnabled && (
          <button type="button" className={styles.advBtn} onClick={() => setTtsAdv((v) => !v)}>
            {ttsAdv ? 'Hide advanced' : 'Advanced'}
          </button>
        )}
      </div>
      {assist.ttsEnabled && ttsAdv && (
        <div className={styles.advBox}>
          <label className={styles.group}>
            <span className={styles.label}>Engine</span>
            <select
              className={styles.select}
              value={assist.ttsEngine}
              onChange={(e) => updateAssist({ ttsEngine: e.target.value as TtsEngine })}
            >
              <option value="browser">Browser Built-in</option>
              <option value="fastapi">FastAPI GPU (Qwen3 / Orpheus)</option>
            </select>
          </label>
          {assist.ttsEngine === 'browser' ? (
            <label className={styles.group}>
              <span className={styles.label}>Voice</span>
              <select
                className={styles.select}
                value={assist.browserVoice}
                onChange={(e) => updateAssist({ browserVoice: e.target.value })}
              >
                <option value="">Auto</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className={styles.group}>
              <span className={styles.label}>Server URL</span>
              <input
                type="url"
                className={styles.select}
                value={assist.fastapiUrl}
                onChange={(e) => updateAssist({ fastapiUrl: e.target.value })}
              />
            </label>
          )}
          <label className={styles.rangeLabel}>
            <span>Speed: {assist.ttsSpeed.toFixed(2)}×</span>
            <input
              type="range"
              min="0.75"
              max="1.5"
              step="0.05"
              value={assist.ttsSpeed}
              onChange={(e) => updateAssist({ ttsSpeed: Number(e.target.value) })}
            />
          </label>
        </div>
      )}

      <button
        type="button"
        className={styles.reset}
        onClick={() => {
          update(DEFAULT_READING_PREFS)
          updateAssist(DEFAULT_ASSIST_PREFS)
        }}
      >
        {labels.reset}
      </button>
    </section>
  )
}
