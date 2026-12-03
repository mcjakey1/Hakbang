import type { PlanAttachment } from '../types'
import { MAX_ATTACHMENTS, MAX_IMAGE_BYTES, MAX_TOTAL_TEXT_CHARS } from './llmPlanner'

/**
 * Client-side attachment extraction. Files never leave the browser until the
 * learner presses "Build plan"; the server enforces the same caps again.
 */

export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024
export const MAX_IMAGE_EDGE = 1600
export const IMAGE_QUALITY = 0.85
export const MAX_PDF_PAGES = 200
export const PDF_MODULE_URL = '/vendor/pdf.min.mjs'
export const PDF_WORKER_URL = '/vendor/pdf.worker.min.mjs'

export type AttachmentFormat = 'image' | 'pdf' | 'text'

export type AttachmentErrorCode =
  | 'unsupported'
  | 'too-large'
  | 'empty'
  | 'pdf-too-many-pages'
  | 'pdf-unreadable'
  | 'read-failed'

export class AttachmentError extends Error {
  code: AttachmentErrorCode

  constructor(code: AttachmentErrorCode, message: string) {
    super(message)
    this.name = 'AttachmentError'
    this.code = code
  }
}

export interface ExtractResult {
  attachments: PlanAttachment[]
  warnings: string[]
}

const IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}

const TEXT_MIME_BY_EXTENSION: Record<string, string> = {
  txt: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
}

function extensionOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name
  const dot = base.lastIndexOf('.')
  return dot === -1 ? '' : base.slice(dot + 1).toLowerCase()
}

export function attachmentFormatFor(name: string, mimeType = ''): AttachmentFormat | null {
  const extension = extensionOf(name)
  if (IMAGE_MIME_BY_EXTENSION[extension] || mimeType.toLowerCase().startsWith('image/')) return 'image'
  if (extension === 'pdf' || mimeType.toLowerCase() === 'application/pdf') return 'pdf'
  if (TEXT_MIME_BY_EXTENSION[extension] || mimeType.toLowerCase() === 'text/plain') return 'text'
  return null
}

export function imageMimeFor(name: string, mimeType = ''): string {
  const declared = mimeType.toLowerCase()
  if (declared === 'image/png' || declared === 'image/jpeg' || declared === 'image/webp') return declared
  return IMAGE_MIME_BY_EXTENSION[extensionOf(name)] ?? 'image/jpeg'
}

export function truncateAttachmentText(
  text: string,
  max = MAX_TOTAL_TEXT_CHARS,
): { content: string; truncated: boolean } {
  const normalized = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (normalized.length <= max) return { content: normalized, truncated: false }
  return { content: normalized.slice(0, max).trimEnd(), truncated: true }
}

/** Approximate decoded byte size of a base64 data URL. */
export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  if (!dataUrl.startsWith('data:') || comma === -1) return dataUrl.length
  const base64 = dataUrl.slice(comma + 1).replace(/[^A-Za-z0-9+/]/g, '')
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding)
}

/** Scale a bitmap down to fit `maxEdge`; never upscales. */
export function fitImageSize(
  width: number,
  height: number,
  maxEdge = MAX_IMAGE_EDGE,
): { width: number; height: number } {
  const safeWidth = Math.max(1, Math.round(width))
  const safeHeight = Math.max(1, Math.round(height))
  const longest = Math.max(safeWidth, safeHeight)
  if (longest <= maxEdge) return { width: safeWidth, height: safeHeight }
  const ratio = maxEdge / longest
  return { width: Math.max(1, Math.round(safeWidth * ratio)), height: Math.max(1, Math.round(safeHeight * ratio)) }
}

export interface PdfTextItem {
  str: string
  hasEOL?: boolean
}

/** Flatten pdf.js text items into paragraphs. */
export function pdfItemsToText(items: readonly PdfTextItem[]): string {
  let text = ''
  for (const item of items) {
    text += item.str
    text += item.hasEOL ? '\n' : ' '
  }
  return text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

interface PdfPageLike {
  getTextContent(): Promise<{ items: PdfTextItem[] }>
  cleanup?(): void
}

export interface PdfDocumentLike {
  numPages: number
  getPage(page: number): Promise<PdfPageLike>
  destroy(): Promise<void>
}

export interface PdfModuleLike {
  GlobalWorkerOptions: { workerSrc: string }
  getDocument(options: {
    data: Uint8Array
    isEvalSupported?: boolean
    useSystemFonts?: boolean
  }): { promise: Promise<PdfDocumentLike> }
}

export interface PdfTextOptions {
  /** Test seam, and a hook for bundling pdf.js differently. */
  loadPdf?: () => Promise<PdfModuleLike>
  moduleUrl?: string
  workerUrl?: string
  maxPages?: number
}

function resolvePublicUrl(url: string): string {
  if (/^https?:\/\//i.test(url) || typeof window === 'undefined' || !window.location?.origin) return url
  return new URL(url, window.location.origin).href
}

async function loadVendoredPdf(moduleUrl: string, workerUrl: string): Promise<PdfModuleLike> {
  try {
    const resolvedModule = resolvePublicUrl(moduleUrl)
    const resolvedWorker = resolvePublicUrl(workerUrl)
    const pdf = (await import(/* @vite-ignore */ resolvedModule)) as PdfModuleLike
    pdf.GlobalWorkerOptions.workerSrc = resolvedWorker
    return pdf
  } catch {
    throw new AttachmentError('read-failed', 'The PDF reader could not load. Reload the page and try again.')
  }
}

/** Text-based PDFs only. Scans need transcription; pdf.js returns no text for them. */
export async function extractPdfText(
  data: ArrayBuffer | Uint8Array,
  options: PdfTextOptions = {},
): Promise<string> {
  const maxPages = options.maxPages ?? MAX_PDF_PAGES
  const loadPdf =
    options.loadPdf ??
    (() => loadVendoredPdf(options.moduleUrl ?? PDF_MODULE_URL, options.workerUrl ?? PDF_WORKER_URL))

  const pdf = await loadPdf()
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  let doc: PdfDocumentLike | null = null
  try {
    doc = await pdf.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true }).promise
    if (doc.numPages > maxPages) {
      throw new AttachmentError('pdf-too-many-pages', `Choose a PDF with ${maxPages} pages or fewer.`)
    }
    const pages: string[] = []
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      pages.push(pdfItemsToText(content.items))
      page.cleanup?.()
    }
    const text = pages.filter(Boolean).join('\n\n').trim()
    if (!text) {
      throw new AttachmentError(
        'pdf-unreadable',
        'This PDF has no selectable text. Paste the transcript or upload a photo instead.',
      )
    }
    return text
  } catch (error) {
    if (error instanceof AttachmentError) throw error
    throw new AttachmentError('pdf-unreadable', 'That PDF could not be read. Try another file or paste the text.')
  } finally {
    if (doc) await doc.destroy().catch(() => undefined)
  }
}

async function encodeImage(file: File, maxEdge: number, mimeType: string, quality: number): Promise<string> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    throw new AttachmentError('read-failed', 'Image attachments need a browser.')
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new AttachmentError('read-failed', `Could not read ${file.name}.`)
  }
  try {
    const size = fitImageSize(bitmap.width, bitmap.height, maxEdge)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) throw new AttachmentError('read-failed', 'This browser cannot resize images.')
    context.drawImage(bitmap, 0, 0, size.width, size.height)
    return canvas.toDataURL(mimeType, quality)
  } finally {
    bitmap.close()
  }
}

async function extractImage(file: File): Promise<string> {
  const mimeType = imageMimeFor(file.name, file.type)
  let dataUrl = await encodeImage(file, MAX_IMAGE_EDGE, mimeType, IMAGE_QUALITY)
  if (estimateDataUrlBytes(dataUrl) > MAX_IMAGE_BYTES) {
    // PNG screenshots can stay large; one smaller JPEG pass keeps the server cap.
    dataUrl = await encodeImage(file, Math.round(MAX_IMAGE_EDGE * 0.75), 'image/jpeg', 0.75)
  }
  if (estimateDataUrlBytes(dataUrl) > MAX_IMAGE_BYTES) {
    throw new AttachmentError('too-large', 'That image is still too large after resizing. Try a smaller one.')
  }
  return dataUrl
}

export interface ExtractAttachmentOptions {
  maxPages?: number
}

export async function extractAttachment(
  file: File,
  options: ExtractAttachmentOptions = {},
): Promise<PlanAttachment> {
  const name = file.name.trim().slice(0, 200)
  const format = attachmentFormatFor(name, file.type)
  if (!format) {
    throw new AttachmentError('unsupported', `${name || 'That file'} is not an image, PDF, TXT, or Markdown file.`)
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new AttachmentError('too-large', `Choose a file under ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB.`)
  }

  if (format === 'image') {
    const content = await extractImage(file)
    const encoded = /^data:([^;,]+)/.exec(content)?.[1]
    return { name, mimeType: encoded ?? imageMimeFor(name, file.type), kind: 'image', content }
  }

  if (format === 'pdf') {
    const text = await extractPdfText(await file.arrayBuffer(), { maxPages: options.maxPages })
    return { name, mimeType: 'application/pdf', kind: 'text', content: truncateAttachmentText(text).content }
  }

  const text = truncateAttachmentText(await file.text())
  if (!text.content) throw new AttachmentError('empty', `${name} has no readable text.`)
  return {
    name,
    mimeType: TEXT_MIME_BY_EXTENSION[extensionOf(name)] ?? 'text/plain',
    kind: 'text',
    content: text.content,
  }
}

/** Extract up to MAX_ATTACHMENTS files, sharing one 20,000 character text budget. */
export async function extractAttachments(files: ArrayLike<File>): Promise<ExtractResult> {
  if (files.length > MAX_ATTACHMENTS) {
    throw new AttachmentError('too-large', `Attach at most ${MAX_ATTACHMENTS} files.`)
  }
  const attachments: PlanAttachment[] = []
  const warnings: string[] = []
  let remainingText = MAX_TOTAL_TEXT_CHARS

  for (const file of Array.from(files)) {
    const attachment = await extractAttachment(file)
    if (attachment.kind === 'text') {
      if (remainingText <= 0) {
        warnings.push(`${attachment.name} was skipped: the text limit is full.`)
        continue
      }
      const trimmed = truncateAttachmentText(attachment.content, remainingText)
      if (trimmed.truncated) warnings.push(`Shortened ${attachment.name} to fit the text limit.`)
      remainingText -= trimmed.content.length
      attachments.push({ ...attachment, content: trimmed.content })
      continue
    }
    attachments.push(attachment)
  }

  return { attachments, warnings }
}
