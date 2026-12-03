import React, { useMemo } from 'react'
import { textVide } from 'text-vide'

export interface BionicTextProps {
  text: string
  enabled?: boolean
  fixation?: number
  saccade?: number
  tailOpacity?: number
}

interface TextRun {
  text: string
  kind: 'space' | 'bold' | 'tail' | 'plain'
}

function tokenizeBionic(text: string, fixation: number, saccade: number): TextRun[] {
  const fixationPoint = Math.min(5, Math.max(1, 6 - (Number(fixation) || 3)))
  const step = Math.max(1, Number(saccade) || 1)
  const parts = String(text).split(/(\s+)/)
  const runs: TextRun[] = []
  let wordIndex = 0

  for (const part of parts) {
    if (!part) continue
    if (/^\s+$/.test(part)) {
      runs.push({ text: part, kind: 'space' })
      continue
    }
    const shouldHighlight = wordIndex % step === 0
    wordIndex += 1
    if (!shouldHighlight) {
      runs.push({ text: part, kind: 'tail' })
      continue
    }
    const marked = textVide(part, {
      fixationPoint,
      sep: ['\u0001', '\u0002'],
      ignoreHtmlTag: false,
      ignoreHtmlEntity: false,
    })
    if (!marked.includes('\u0001')) {
      runs.push({ text: part, kind: 'plain' })
      continue
    }
    for (const [j, chunk] of marked.split('\u0001').entries()) {
      if (j === 0) {
        if (chunk) runs.push({ text: chunk, kind: 'tail' })
        continue
      }
      const [bold, rest = ''] = chunk.split('\u0002')
      if (bold) runs.push({ text: bold, kind: 'bold' })
      if (rest) runs.push({ text: rest, kind: 'tail' })
    }
  }
  return runs
}

export function BionicText({
  text,
  enabled = false,
  fixation = 3,
  saccade = 1,
  tailOpacity = 0.7,
}: BionicTextProps) {
  const runs = useMemo(() => {
    if (!enabled || !text) return null
    return tokenizeBionic(text, fixation, saccade)
  }, [text, enabled, fixation, saccade])

  if (!enabled || !text || !runs) return <>{text}</>
  return (
    <>
      {runs.map((run, idx) =>
        run.kind === 'bold' ? (
          <strong key={idx} style={{ fontWeight: 750 }}>
            {run.text}
          </strong>
        ) : run.kind === 'tail' ? (
          <span key={idx} style={{ opacity: tailOpacity }}>
            {run.text}
          </span>
        ) : (
          <React.Fragment key={idx}>{run.text}</React.Fragment>
        ),
      )}
    </>
  )
}
