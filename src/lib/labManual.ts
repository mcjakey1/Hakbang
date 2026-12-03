import type { Language } from '../types'

export type LabLanguage = Language | 'ceb'

export interface LabTask {
  text: string
  source: string
  ref: string
  context?: string
}

export interface LabGuide {
  id?: string
  title: string
  materials: string[]
  objectives: string[]
  deliverables: string[]
  tasks: LabTask[]
}

export const SAMPLE_LAB_GUIDE: LabGuide = {
  title: 'Meet the microscope',
  materials: ['Microscope diagram (on screen)', 'Sheet of paper', 'Pencil'],
  objectives: [
    'Identify the main parts of a compound microscope (eyepiece, arm, stage, objective lenses, and base).',
    'Translate a reference diagram into a clearly labeled observational sketch.',
  ],
  deliverables: [
    'A sheet of paper titled “Microscope observations” containing your microscope sketch.',
    'Accurate labels on your sketch for the eyepiece, arm, stage, and base.',
    'Circled areas on your sketch marking any parts to clarify with your instructor.',
  ],
  tasks: [
    {
      text: 'Place the microscope diagram and a sheet of paper in front of you.',
      source: 'Place the microscope diagram and a sheet of paper in front of you.',
      ref: 'Prepare your workspace · 1',
    },
    {
      text: 'Write “Microscope observations” at the top of your paper.',
      source: 'Write “Microscope observations” at the top of your paper.',
      ref: 'Prepare your workspace · 2',
    },
    {
      text: 'Locate the eyepiece at the top of the diagram.',
      source: 'Locate the eyepiece at the top of the diagram.',
      ref: 'Explore the microscope · 1',
    },
    {
      text: 'Trace the curved arm from the body of the microscope to its base.',
      source: 'Trace the curved arm from the body of the microscope to its base.',
      ref: 'Explore the microscope · 2',
    },
    {
      text: 'Find the flat stage below the objective lenses.',
      source: 'Find the flat stage below the objective lenses.',
      ref: 'Explore the microscope · 3',
    },
    {
      text: 'Sketch the microscope on your paper.',
      source: 'Sketch the microscope on your paper.',
      ref: 'Record your observations · 1',
    },
    {
      text: 'Label the eyepiece, arm, stage, and base on your sketch.',
      source: 'Label the eyepiece, arm, stage, and base on your sketch.',
      ref: 'Record your observations · 2',
    },
    {
      text: 'Compare your sketch with the diagram and circle any part you want to ask your instructor about.',
      source: 'Compare your sketch with the diagram and circle any part you want to ask your instructor about.',
      ref: 'Record your observations · 3',
    },
  ],
}

const SAMPLE_TRANSLATIONS: Partial<Record<LabLanguage, LabGuide>> = {
  fil: {
    title: 'Kilalanin ang mikroskopyo',
    materials: ['Dayagram ng mikroskopyo (sa screen)', 'Piraso ng papel', 'Lapis'],
    objectives: [
      'Matukoy ang mga pangunahing bahagi ng compound microscope (eyepiece, braso, stage, objective lenses, at base).',
      'Maisalin ang reference diagram sa isang malinaw at may-label na guhit.',
    ],
    deliverables: [
      'Piraso ng papel na may pamagat na “Mga obserbasyon sa mikroskopyo” at guhit ng mikroskopyo.',
      'Mga tamang label sa guhit para sa eyepiece, braso, stage, at base.',
      'Mga binilugang bahagi sa guhit na nais mong itanong sa iyong guro.',
    ],
    tasks: [
      'Ilagay ang dayagram ng mikroskopyo at ang piraso ng papel sa iyong harapan.',
      'Isulat ang “Mga obserbasyon sa mikroskopyo” sa itaas ng iyong papel.',
      'Hanapin ang eyepiece sa itaas ng dayagram.',
      'Sundan ang kurbadong braso mula sa katawan ng mikroskopyo pababa sa base nito.',
      'Hanapin ang patag na stage sa ilalim ng mga objective lens.',
      'Iguhit ang mikroskopyo sa iyong papel.',
      'Lagyan ng label ang eyepiece, braso, stage, at base sa iyong guhit.',
      'Ihambing ang iyong guhit sa dayagram at bilugan ang anumang bahagi na gusto mong itanong sa iyong guro.',
    ].map((text, i) => ({
      ...SAMPLE_LAB_GUIDE.tasks[i],
      text,
    })),
  },
  ceb: {
    title: 'Ilha ang mikroskopyo',
    materials: ['Dayagram sa mikroskopyo (sa screen)', 'Usa ka papel', 'Lapis'],
    objectives: [
      'Mailhan ang mga nag-unang bahin sa compound microscope (eyepiece, bukton, stage, objective lenses, ug base).',
      'Mahubad ang reference diagram ngadto sa klaro ug may-ngalan nga drowing.',
    ],
    deliverables: [
      'Usa ka papel nga may ulohan nga “Mga obserbasyon sa mikroskopyo” ug drowing sa mikroskopyo.',
      'Mga hustong ngalan sa drowing alang sa eyepiece, bukton, stage, ug base.',
      'Mga gilingin nga bahin sa drowing nga gusto nimong ipangutana sa imong magtutudlo.',
    ],
    tasks: [
      'Ibutang ang dayagram sa mikroskopyo ug usa ka papel sa imong atubangan.',
      'Isulat ang “Mga obserbasyon sa mikroskopyo” sa ibabaw sa imong papel.',
      'Pangitaa ang eyepiece sa ibabaw sa dayagram.',
      'Sunda ang kurbadong bukton gikan sa lawas sa mikroskopyo paingon sa base niini.',
      'Pangitaa ang patag nga stage sa ubos sa mga objective lens.',
      'Idrowing ang mikroskopyo sa imong papel.',
      'Butangi og ngalan ang eyepiece, bukton, stage, ug base sa imong drowing.',
      'Itandi ang imong drowing sa dayagram ug lingini ang bisan unsang bahin nga gusto nimong ipangutana sa imong magtutudlo.',
    ].map((text, i) => ({
      ...SAMPLE_LAB_GUIDE.tasks[i],
      text,
    })),
  },
}

const clean = (s: string) => s.trim().replace(/\s+/g, ' ')

export function deriveDeliverables(tasks: LabTask[], objectives: string[]): string[] {
  const actionRe =
    /\b(sketch|draw|label|write|record|compare|circle|measure|observe|calculate|plot|graph|table|answer|submit|prepare|describe|identify|list|photograph)\b/i
  const out: string[] = []
  for (const t of tasks) {
    if (actionRe.test(t.text) && out.length < 5) {
      const item = t.text.replace(/\.$/, '')
      if (!out.includes(item)) out.push(item)
    }
  }
  if (!out.length && objectives.length) {
    return objectives.slice(0, 3).map((o) => `Evidence of: ${o.replace(/\.$/, '')}`)
  }
  return out
}

export function parseLabManualText(rawText: string, fallbackTitle = 'Uploaded lab activity'): LabGuide {
  const materials: string[] = []
  const tasks: LabTask[] = []
  const objectives: string[] = []
  const deliverables: string[] = []

  let title = fallbackTitle
  let titleContinuation = false
  let mode: '' | 'materials' | 'tasks' | 'objectives' | 'deliverables' = ''
  let lastWasBullet = false
  let group = ''
  const bullet = /^(?:[•●▪◦*–-]|\d+[.)])\s*/
  const sectionHeading =
    /^(?:materials(?:\s+(?:and|&)\s+(?:equipment|reagents))?|equipment(?:\s+(?:and|&)\s+materials)?|supplies|procedures?|steps?|method(?:s|ology)?|instructions?|protocol|(?:learning\s+)?objectives?|deliverables?|outputs?|requirements?|submissions?|guide questions|assessment|data analysis|results|observations|questions|discussion|references|skills training|background|treatment conditions|safety(?: precautions)?|warnings)\s*:?$/i

  const lines = rawText.split(/\r?\n/)
  for (const [idx, raw] of lines.entries()) {
    const s = clean(raw.replace(/^#{1,6}\s+/, ''))
    if (!s) continue
    if (
      /^(?:page \d+ of \d+|official business|experiment no\. and title)$/i.test(s) ||
      /^Mapúa University.*School of Health Sciences$/i.test(s)
    )
      continue
    if (/^(?:experiment|exercise|activity|lab)\s+\d+\s*[:.\-–]/i.test(s) && title === fallbackTitle) {
      title = s
      titleContinuation = true
      continue
    }
    if (titleContinuation && !/:/.test(s) && !sectionHeading.test(s) && title.length < 180) {
      title = `${title} ${s}`
      continue
    }
    titleContinuation = false
    if (
      /^(?:materials(?:\s+(?:and|&)\s+(?:equipment|reagents))?|equipment(?:\s+(?:and|&)\s+materials)?|supplies)\s*:?$/i.test(
        s,
      )
    ) {
      mode = 'materials'
      lastWasBullet = false
      continue
    }
    if (/^(?:procedures?|steps?|method(?:s|ology)?|instructions?|protocol)\s*:?$/i.test(s)) {
      mode = 'tasks'
      lastWasBullet = false
      continue
    }
    if (/^(?:learning\s+)?objectives?\s*:?$/i.test(s)) {
      mode = 'objectives'
      lastWasBullet = false
      continue
    }
    if (
      /^(?:deliverables?|outputs?|requirements?|submissions?|guide questions|assessment|data analysis|results|observations)\s*:?$/i.test(
        s,
      )
    ) {
      mode = 'deliverables'
      lastWasBullet = false
      continue
    }
    if (/^(?:questions|discussion|references|skills training|background|treatment conditions|safety(?: precautions)?|warnings)\s*:?$/i.test(s)) {
      mode = ''
      continue
    }
    if (!mode) continue

    const explicit = bullet.test(s)
    const part = s.replace(bullet, '').trim()
    if (!part) continue

    if (mode === 'materials' || mode === 'objectives' || mode === 'deliverables') {
      const target = mode === 'materials' ? materials : mode === 'objectives' ? objectives : deliverables
      if (!explicit && lastWasBullet && target.length) target[target.length - 1] += ` ${part}`
      else target.push(part)
      lastWasBullet = explicit || lastWasBullet
      continue
    }

    const numbered = /^\d+[.)]/.test(s)
    if (numbered) group = `Procedure ${s.match(/^\d+/)?.[0] ?? ''}`
    if (explicit || !lastWasBullet || !tasks.length) {
      tasks.push({
        text: part,
        source: s,
        ref: `Line ${idx + 1}${group ? ` · ${group}` : ''}`,
      })
    } else {
      const prev = tasks[tasks.length - 1]
      prev.text += ` ${part}`
      prev.source += ` ${s}`
    }
    lastWasBullet = explicit || lastWasBullet
  }

  if (!tasks.length) {
    throw new Error('Could not find numbered or bulleted procedure steps in this manual.')
  }
  const finalMaterials = materials.length ? materials : ['Lab manual & notebook']
  const finalDeliverables = deliverables.length ? deliverables : deriveDeliverables(tasks, objectives)
  return { title, materials: finalMaterials, objectives, deliverables: finalDeliverables, tasks }
}

export function parseLabManuals(rawText: string, fallbackTitle = 'Uploaded lab activity'): LabGuide[] {
  const headerRe = /^(?:#{1,6}\s+)?(?:experiment|exercise|activity|lab)\s+\d+\s*[:.\-–]/i
  const lines = rawText.split(/\r?\n/)
  const chunks: string[] = []
  let current: string[] = []

  for (const line of lines) {
    if (headerRe.test(clean(line)) && current.some((l) => clean(l))) {
      chunks.push(current.join('\n'))
      current = [line]
    } else {
      current.push(line)
    }
  }
  if (current.some((l) => clean(l))) chunks.push(current.join('\n'))

  const guides: LabGuide[] = []
  for (const [idx, chunk] of chunks.entries()) {
    try {
      const parsed = parseLabManualText(chunk, chunks.length > 1 ? `${fallbackTitle} (${idx + 1})` : fallbackTitle)
      guides.push({ ...parsed, id: `${parsed.title}::${idx}` })
    } catch {
      // Skip sections without procedure steps.
    }
  }
  if (!guides.length) {
    const single = parseLabManualText(rawText, fallbackTitle)
    return [{ ...single, id: `${single.title}::0` }]
  }
  return guides
}

export function detectLabManuals(rawText: string, fallbackTitle = 'Uploaded lab activity'): LabGuide[] | null {
  const hasMaterials =
    /^(?:#{1,6}\s+)?(?:materials(?:\s+(?:and|&)\s+(?:equipment|reagents))?|equipment(?:\s+(?:and|&)\s+materials)?|supplies)\s*:?$/im.test(
      rawText,
    )
  const hasProcedure = /^(?:#{1,6}\s+)?(?:procedures?|steps?|method(?:s|ology)?|instructions?|protocol)\s*:?$/im.test(
    rawText,
  )
  const hasExperimentHeader = /^(?:#{1,6}\s+)?(?:experiment|exercise|activity|lab)\s+\d+\s*[:.\-–]/im.test(rawText)
  if (!hasProcedure || (!hasMaterials && !hasExperimentHeader)) return null
  try {
    return parseLabManuals(rawText, fallbackTitle)
  } catch {
    return null
  }
}

const translationCache = new Map<string, string>()

async function translateText(text: string, targetLang: 'tl' | 'ceb'): Promise<string> {
  if (!text) return text
  const key = `${targetLang}:${text}`
  const hit = translationCache.get(key)
  if (hit) return hit
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = (await res.json()) as { responseData?: { translatedText?: string } }
  const translated = data?.responseData?.translatedText || text
  translationCache.set(key, translated)
  return translated
}

export async function translateLabGuide(guide: LabGuide, lang: LabLanguage): Promise<LabGuide> {
  if (lang === 'en' || lang === 'tl') return guide
  if (guide === SAMPLE_LAB_GUIDE && SAMPLE_TRANSLATIONS[lang]) {
    return SAMPLE_TRANSLATIONS[lang] as LabGuide
  }
  const target = lang === 'fil' ? 'tl' : 'ceb'
  const [title, materials, objectives, deliverables, tasks] = await Promise.all([
    translateText(guide.title, target),
    Promise.all(guide.materials.map((m) => translateText(m, target))),
    Promise.all(guide.objectives.map((o) => translateText(o, target))),
    Promise.all(guide.deliverables.map((d) => translateText(d, target))),
    Promise.all(
      guide.tasks.map(async (t) => ({
        ...t,
        text: await translateText(t.text, target),
      })),
    ),
  ])
  return { ...guide, title, materials, objectives, deliverables, tasks }
}
