import React, { useMemo } from 'react';
import { textVide } from 'text-vide';

export const PIPER_VOICES = [
  { id: 'en_US-hfc_female-medium', label: 'US Female · HFC (Medium)' },
  { id: 'en_US-amy-medium', label: 'US Female · Amy (Medium)' },
  { id: 'en_US-lessac-medium', label: 'US Female · Lessac (Medium)' },
  { id: 'en_US-kristin-medium', label: 'US Female · Kristin (Medium)' },
  { id: 'en_US-ryan-medium', label: 'US Male · Ryan (Medium)' },
  { id: 'en_US-joe-medium', label: 'US Male · Joe (Medium)' },
  { id: 'en_GB-alba-medium', label: 'UK Female · Alba (Medium)' },
  { id: 'en_GB-alan-medium', label: 'UK Male · Alan (Medium)' },
];

export const DEFAULT_PREFS = {
  dark: false,
  fontScale: 100,
  space: false,
  focus: false,
  bionic: false,
  bionicFixation: 3,
  bionicSaccade: 1,
  bionicOpacity: 0.7,
  ttsEnabled: true,
  ttsEngine: 'piper',
  piperVoice: 'en_US-hfc_female-medium',
  browserVoice: '',
  ttsSpeed: 1,
};

export function loadPrefs(fallback = {}) {
  try {
    const raw = JSON.parse(localStorage.getItem('neurolab.reading')) || fallback;
    const fontScale = Number(raw.fontScale) || (raw.large ? 120 : DEFAULT_PREFS.fontScale);
    return { ...DEFAULT_PREFS, ...raw, fontScale };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(
      'neurolab.reading',
      JSON.stringify({
        dark: !!prefs.dark,
        fontScale: Number(prefs.fontScale) || 100,
        space: !!prefs.space,
        focus: !!prefs.focus,
        bionic: !!prefs.bionic,
        bionicFixation: Number(prefs.bionicFixation) || 3,
        bionicSaccade: Number(prefs.bionicSaccade) || 1,
        bionicOpacity: Number(prefs.bionicOpacity) || 0.7,
        ttsEnabled: prefs.ttsEnabled !== false,
        ttsEngine: prefs.ttsEngine === 'browser' ? 'browser' : 'piper',
        piperVoice: prefs.piperVoice || DEFAULT_PREFS.piperVoice,
        browserVoice: prefs.browserVoice || '',
        ttsSpeed: Number(prefs.ttsSpeed) || 1,
      })
    );
  } catch {}
}

/**
 * Renders text with dynamic Bionic Reading fixation, saccade interval, and tail opacity.
 */
export function BionicText({
  text,
  enabled = false,
  fixation = 3,
  saccade = 1,
  tailOpacity = 0.7,
}) {
  const tokens = useMemo(() => {
    if (!enabled || !text) return null;
    const raw = String(text);
    const fixationPoint = Math.min(5, Math.max(1, 6 - (Number(fixation) || 3)));
    const step = Math.max(1, Number(saccade) || 1);
    const parts = raw.split(/(\s+)/);
    let wordIndex = 0;

    return parts.map((part, idx) => {
      if (!part || /^\s+$/.test(part)) {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }
      const shouldHighlight = wordIndex % step === 0;
      wordIndex += 1;
      if (!shouldHighlight) {
        return (
          <span key={idx} className="bionicTail">
            {part}
          </span>
        );
      }
      const marked = textVide(part, {
        fixationPoint,
        sep: ['\u0001', '\u0002'],
        ignoreHtmlTag: false,
        ignoreHtmlEntity: false,
      });
      if (!marked.includes('\u0001')) {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }
      const segments = marked.split('\u0001').flatMap((chunk, j) => {
        if (j === 0) return chunk ? [{ text: chunk, bold: false }] : [];
        const [bold, rest = ''] = chunk.split('\u0002');
        const out = [];
        if (bold) out.push({ text: bold, bold: true });
        if (rest) out.push({ text: rest, bold: false });
        return out;
      });
      return (
        <React.Fragment key={idx}>
          {segments.map((seg, j) =>
            seg.bold ? (
              <strong key={j} className="bionic">
                {seg.text}
              </strong>
            ) : (
              <span key={j} className="bionicTail">
                {seg.text}
              </span>
            )
          )}
        </React.Fragment>
      );
    });
  }, [text, enabled, fixation, saccade]);

  if (!enabled || !text) return <>{text}</>;
  return (
    <span className="bionicWrap" style={{ '--bionic-tail': tailOpacity }}>
      {tokens}
    </span>
  );
}
