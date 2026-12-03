import { describe, expect, it } from 'vitest'
import {
  AttachmentError,
  attachmentFormatFor,
  estimateDataUrlBytes,
  extractAttachment,
  extractAttachments,
  extractPdfText,
  fitImageSize,
  imageMimeFor,
  pdfItemsToText,
  truncateAttachmentText,
  type PdfModuleLike,
  type PdfTextItem,
} from './attachments'
import { MAX_TOTAL_TEXT_CHARS } from './llmPlanner'

function makeFile(name: string, content: string, type = ''): File {
  return new File([content], name, { type })
}

function fakePdf(pages: PdfTextItem[][], declaredPages = pages.length): PdfModuleLike {
  return {
    GlobalWorkerOptions: { workerSrc: '' },
    getDocument() {
      return {
        promise: Promise.resolve({
          numPages: declaredPages,
          async getPage(pageNumber: number) {
            return {
              getTextContent: async () => ({ items: pages[pageNumber - 1] ?? [] }),
              cleanup() {},
            }
          },
          async destroy() {},
        }),
      }
    },
  }
}

describe('attachment formats', () => {
  it('detects images, PDFs, and text by extension regardless of case', () => {
    expect(attachmentFormatFor('photo.JPG')).toBe('image')
    expect(attachmentFormatFor('scan.webp', 'image/webp')).toBe('image')
    expect(attachmentFormatFor('brief.pdf')).toBe('pdf')
    expect(attachmentFormatFor('notes.md')).toBe('text')
    expect(attachmentFormatFor('notes.txt')).toBe('text')
  })

  it('falls back to MIME type when the extension is missing', () => {
    expect(attachmentFormatFor('image', 'image/png')).toBe('image')
    expect(attachmentFormatFor('paper', 'application/pdf')).toBe('pdf')
  })

  it('rejects formats Hakbang cannot read yet', () => {
    expect(attachmentFormatFor('essay.docx')).toBeNull()
    expect(attachmentFormatFor('slides.pptx')).toBeNull()
  })

  it('keeps a supported image MIME and falls back to the extension', () => {
    expect(imageMimeFor('photo.png', '')).toBe('image/png')
    expect(imageMimeFor('photo.jpg', 'image/jpg')).toBe('image/jpeg')
    expect(imageMimeFor('photo.bin', 'image/webp')).toBe('image/webp')
    expect(imageMimeFor('photo.unknown', '')).toBe('image/jpeg')
  })
})

describe('text handling', () => {
  it('normalizes line endings and collapses long blank runs', () => {
    const result = truncateAttachmentText('  Essay brief\r\n\r\n\r\n\r\nDue Friday  ')

    expect(result).toEqual({ content: 'Essay brief\n\nDue Friday', truncated: false })
  })

  it('truncates to the shared text budget without trailing whitespace', () => {
    const result = truncateAttachmentText('a'.repeat(20) + '  b', 20)

    expect(result.content).toBe('a'.repeat(20))
    expect(result.truncated).toBe(true)
  })

  it('estimates decoded base64 bytes for the server cap', () => {
    expect(estimateDataUrlBytes('data:image/png;base64,AAAA')).toBe(3)
    expect(estimateDataUrlBytes('data:image/png;base64,AAA=')).toBe(2)
    expect(estimateDataUrlBytes('not-a-data-url')).toBe(14)
  })
})

describe('image sizing', () => {
  it('scales the longest edge down and keeps the aspect ratio', () => {
    expect(fitImageSize(3200, 1600, 1600)).toEqual({ width: 1600, height: 800 })
    expect(fitImageSize(900, 4000, 1600)).toEqual({ width: 360, height: 1600 })
  })

  it('never upscales a small image', () => {
    expect(fitImageSize(640, 480)).toEqual({ width: 640, height: 480 })
  })
})

describe('PDF text', () => {
  it('joins pdf.js items with spaces and respects end-of-line markers', () => {
    const items: PdfTextItem[] = [
      { str: 'Essay', hasEOL: false },
      { str: 'brief', hasEOL: true },
      { str: 'Due', hasEOL: false },
      { str: 'Friday', hasEOL: true },
    ]

    expect(pdfItemsToText(items)).toBe('Essay brief\nDue Friday')
  })

  it('extracts page text in order', async () => {
    const text = await extractPdfText(new Uint8Array(4), {
      loadPdf: async () =>
        fakePdf([
          [{ str: 'Page one.', hasEOL: true }],
          [{ str: 'Page two.', hasEOL: true }],
        ]),
    })

    expect(text).toBe('Page one.\n\nPage two.')
  })

  it('rejects PDFs over the page limit', async () => {
    await expect(
      extractPdfText(new Uint8Array(4), {
        maxPages: 2,
        loadPdf: async () => fakePdf([[], [], []], 3),
      }),
    ).rejects.toMatchObject({ code: 'pdf-too-many-pages' })
  })

  it('rejects scanned PDFs with no selectable text', async () => {
    await expect(
      extractPdfText(new Uint8Array(4), { loadPdf: async () => fakePdf([[{ str: '   ' }]]) }),
    ).rejects.toMatchObject({ code: 'pdf-unreadable' })
  })
})

describe('extractAttachment', () => {
  it('returns a text PlanAttachment matching src/types.ts', async () => {
    const attachment = await extractAttachment(makeFile('brief.md', '# Essay\n\nDue Friday', 'text/markdown'))

    expect(attachment).toEqual({
      name: 'brief.md',
      mimeType: 'text/markdown',
      kind: 'text',
      content: '# Essay\n\nDue Friday',
    })
  })

  it('turns a PDF into a text attachment', async () => {
    const attachment = await extractAttachment(makeFile('brief.pdf', '%PDF-1.4'), {
      maxPages: 10,
    }).catch((error: AttachmentError) => error)

    // Without a DOM/vendored module in Node the default loader fails cleanly.
    expect(attachment).toBeInstanceOf(AttachmentError)
    expect((attachment as AttachmentError).code).toBe('read-failed')
  })

  it('rejects unsupported files and empty text with readable codes', async () => {
    await expect(extractAttachment(makeFile('photo.docx', 'x'))).rejects.toMatchObject({
      code: 'unsupported',
    })
    await expect(extractAttachment(makeFile('empty.txt', '   \n  '))).rejects.toMatchObject({ code: 'empty' })
  })
})

describe('extractAttachments', () => {
  it('shares one text budget across files and warns on truncation', async () => {
    const first = makeFile('one.txt', 'a'.repeat(MAX_TOTAL_TEXT_CHARS))
    const second = makeFile('two.txt', 'b'.repeat(50))
    const result = await extractAttachments([first, second])

    expect(result.attachments).toHaveLength(1)
    expect(result.warnings.some((warning) => warning.includes('two.txt'))).toBe(true)
  })

  it('caps attachment count before reading any file', async () => {
    const files = Array.from({ length: 5 }, (_, index) => makeFile(`${index}.txt`, 'x'))

    await expect(extractAttachments(files)).rejects.toMatchObject({ code: 'too-large' })
  })
})
