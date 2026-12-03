# PR #1 (NeuroLab) Audit — Hakbang Integration

**Builder:** Session 3 (parallel build)
**Source:** `origin/feature/neurolab`, commit `da4927f` — "feat: add NeuroLab checklist React web app"
**Reviewed read-only** with `git show origin/feature/neurolab:<path>`. No checkout, merge, add, or commit was run.
**Target:** Hakbang (`C:\Users\Jake\Desktop\Hakbang`), session-only MVP, RA 10173 compliant.

PR #1 is a standalone React 18 + Vite 6 lab-manual workspace ("NeuroLab"). It shares Hakbang's
accessibility intent (one task at a time, checklist gating, reading comfort) but not its domain.
This audit records every feature, what was ported, and what was deliberately left behind.

---

## 1. Feature inventory

| PR #1 file | What it does | Decision |
|---|---|---|
| `src/main.jsx` | App shell: sidebar nav, lab bench, materials checklist that unlocks a procedure, one-task-at-a-time procedure view, finish summary, upload/library/settings/account pages, mobile nav, skip link, focus management, localStorage progress for the sample, reading prefs (`dark`, `large`, `space`, `focus`) applied as `<html>` class + `data-theme` | **Patterns only.** Shell, nav, and page routing belong to Hakbang's `App.tsx`/`PlanScreen` (Session 1). Reading prefs re-implemented in TypeScript (see §2.3). Progress persistence not copied (would break session-only storage). |
| `src/manual.js` | `readActivities` (heading detection, Mapúa/experiment noise filters), `extractDraft` (materials/procedure parser, bullet/number grouping, source refs), `pdfPages` (vendored PDF.js, 200-page cap, text-only), `normalizeGuide` (guide validation, `sections` to tasks adapter) | **PDF extraction behavior ported and hardened** (§2.1). Lab-manual parsing, Mapúa filters, and the `guide` schema are lab-only; not ported. |
| `src/Upload.jsx` | File picker for PDF/TXT/MD/guide JSON (20 MB), paste-text fallback, extracted-source review, editable title/materials/tasks, confirm-before-open, guide JSON download | **File/validation ideas ported** into `attachments.ts`; JSON download idea ported into `planExport.ts`. Review UI is Session 1's `InputScreen`/`PlanScreen` work, not copied. |
| `src/Account.jsx` | Supabase REST email/password signup, sign-in, sign-out, private manual list/save, guest fallback, tokens kept in memory | **Skipped.** Requires auth, a third-party processor, and stored coursework. Conflicts with Hakbang's no-account, session-only MVP. |
| `setup/schema.sql` | `public.manuals` table, `owner_id`, RLS read/insert-own policies | **Skipped.** No database in MVP; storing coursework would require a RA 10173 privacy program. |
| `public/config.json` | Empty Supabase `url`/`key` placeholder | **Skipped.** No Supabase client is added to Hakbang. |
| `public/vendor/pdf.min.mjs`, `pdf.worker.min.mjs`, `PDFjs-LICENSE.txt` | Vendored PDF.js 5.6.205 (Apache-2.0), no CDN | **Copied byte-for-byte** via `git show`; verified identical Git blob hashes. |
| `src/style.css` | Engramble palette (paper/ink/terracotta/gold/green), light + dark primitives, checklist/procedure/upload styles, `.large` / `.spaced` / `.quiet` reading classes | **Reading-pref CSS ideas ported** into `ReadingPrefsBar.module.css` using Hakbang's existing tokens. Palette and layout not copied (brand/theme mismatch, `index.css` owned by Session 1). |
| `src/sample.js` | Hardcoded microscope lesson | **Skipped.** Domain-specific demo data. |
| `src/microscope.svg` | Decorative microscope illustration | **Skipped.** Not relevant to Hakbang; avoids asset/brand drift. |
| `README.md`, `package.json`, `package-lock.json`, `index.html` | NeuroLab setup, React 18/Vite 6/lucide deps, meta/theme | **Skipped.** Hakbang already has its own stack (React 19, Vite 8, Vitest, oxlint). No dependency changes. |
| `.gitignore` | Ignores the original full PDF | **Not applicable.** No PDF is vendored. |

### Why Supabase is excluded (privacy)

Hakbang's non-negotiables: coursework and uploads stay in the browser tab; the server never logs or
persists text/images; no account and no database. PR #1's account flow stores manual text in Postgres
and sends credentials/tokens to Supabase. Porting it would add a data processor, a stored personal-data
surface, and an account system that the MVP explicitly avoids under RA 10173 / NPC Advisory 2024-04.
The reading-preference key we add (`hakbang.readingPrefs.v1`) contains display settings only, never
coursework.

---

## 2. What was cherry-picked

### 2.1 Attachments: `src/lib/attachments.ts`

Clean TypeScript extraction pipeline returning `PlanAttachment` exactly as defined in `src/types.ts`:

- Images (`.png`, `.jpg`, `.jpeg`, `.webp`): decoded with `createImageBitmap`, longest edge capped at
  1600 px (never upscaled), re-encoded to a base64 data URL. PNG/WebP keep their type; if the result
  exceeds the server's 5 MB image cap, one smaller JPEG pass is attempted.
- `.txt`, `.md`: read as text, CRLF normalized, blank-line runs collapsed, trimmed, truncated to the
  shared 20,000-character budget.
- `.pdf`: vendored `/vendor/pdf.min.mjs` + `/vendor/pdf.worker.min.mjs`, 200-page cap, `isEvalSupported: false`,
  page-by-page text join, document destroyed in `finally`. Scans with no selectable text return a
  typed error telling the learner to paste the transcript or upload a photo.
- Caps and errors mirror the server contract (`MAX_ATTACHMENTS`, `MAX_IMAGE_BYTES`,
  `MAX_TOTAL_TEXT_CHARS` are imported from `src/lib/llmPlanner.ts`, not duplicated).
- Everything is multi-file safe: `extractAttachments` shares one text budget and returns warnings
  (e.g. "Shortened notes.md to fit the text limit") so Session 1 can show them.
- Error codes (`unsupported`, `too-large`, `empty`, `pdf-too-many-pages`, `pdf-unreadable`,
  `read-failed`) let the UI localize messages without string matching.

### 2.2 Plan export: `src/lib/planExport.ts`

Inspired by PR #1's `saveGuide` JSON download and its one-task-at-a-time progress model:

- `planToJson` — full round-trip export of the editable `Plan` (all fields preserved).
- `planToMarkdown` — printable checklist grouped by `taskGroups`, `- [x]` done state, localized step
  titles/details, per-step date/time/duration guess, confirmed requirements, uncertainties, notes,
  and the clarification message. Ends with the privacy line "Coursework stays in the browser tab."
- `planFileName`, `planToText`, and a browser-only `downloadPlan` (Blob + object URL + revoke).

PR #1's "next pending task" focus behavior is intentionally not re-exported: it depends on the
NeuroLab guide shape and duplicated progress state. Hakbang already carries `PlanStep.done` /
`started` inside the plan, so `PlanScreen`/`StepCard` remain the single focus owner.

### 2.3 Reading preferences: `src/lib/readingPrefs.ts` + `src/components/ReadingPrefsBar.tsx`

PR #1 exposed `dark`, `large`, `space`, and `focus` (hide illustration) as `<html>` classes. Hakbang
keeps the useful neurodivergent reading controls and drops theme/decoration toggles that collide with
Session 1's stylesheet:

- Text size: 100%, 115%, 130%, 150% (`stepFontScale` A−/A+ control).
- Line spacing: 1.5, 1.75, 2.
- Font: default, dyslexia-friendly (OpenDyslexic/Comic Sans/Trebuchet/Verdana local stacks), calm
  (Atkinson Hyperlegible/Verdana/Segoe UI). No webfont download, no third-party request.
- Calm contrast: removes background gradients, shadows, and text shadows (lower visual noise).
- Reduce motion: near-zero animations/transitions/scroll behavior. The OS `prefers-reduced-motion`
  setting is honored even when the app toggle is off.
- Persisted under `localStorage` key `hakbang.readingPrefs.v1`; corrupt or hostile JSON is clamped to
  safe ranges (`fontScale` 0.9–1.6, line spacing 1.2–2.4, whitelisted font/contrast enums).
- Applied via `<html>` data attributes (`data-reading-font`, `data-reading-contrast`,
  `data-reading-motion`, `data-reading-spacing`) plus CSS variables
  (`--reading-font-scale`, `--reading-line-height`, `--reading-font`), so every screen inherits it.
- Trilingual labels (`en`, `fil`, `tl`) live beside the logic, not in the component.
- Text scaling uses `zoom` on `#root` because Hakbang sizes text in px; this behaves like browser
  zoom and keeps layout responsive rather than scaling only some `rem` text.

---

## 3. Exported API (for Session 1 Phase 2B wiring)

### `src/lib/attachments.ts`

```ts
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024
export const MAX_IMAGE_EDGE = 1600
export const MAX_PDF_PAGES = 200
export const PDF_MODULE_URL = '/vendor/pdf.min.mjs'
export const PDF_WORKER_URL = '/vendor/pdf.worker.min.mjs'

export type AttachmentFormat = 'image' | 'pdf' | 'text'
export type AttachmentErrorCode =
  | 'unsupported' | 'too-large' | 'empty'
  | 'pdf-too-many-pages' | 'pdf-unreadable' | 'read-failed'

export class AttachmentError extends Error { code: AttachmentErrorCode }

export function attachmentFormatFor(name: string, mimeType?: string): AttachmentFormat | null
export function imageMimeFor(name: string, mimeType?: string): string
export function truncateAttachmentText(text: string, max?: number): { content: string; truncated: boolean }
export function estimateDataUrlBytes(dataUrl: string): number
export function fitImageSize(width: number, height: number, maxEdge?: number): { width: number; height: number }
export function pdfItemsToText(items: readonly PdfTextItem[]): string

export function extractPdfText(
  data: ArrayBuffer | Uint8Array,
  options?: {
    loadPdf?: () => Promise<PdfModuleLike>
    moduleUrl?: string
    workerUrl?: string
    maxPages?: number
  },
): Promise<string>

export function extractAttachment(
  file: File,
  options?: { maxPages?: number },
): Promise<PlanAttachment> // { name, mimeType, kind: 'image' | 'text', content }

export function extractAttachments(files: ArrayLike<File>): Promise<{
  attachments: PlanAttachment[]
  warnings: string[]
}>
```

Wiring notes:

- Call `extractAttachments(selectedFiles)` on file drop/pick; map `AttachmentError.code` to a friendly
  message, show `warnings` as a note, then pass `attachments` to `generatePlanWithLLM(text, language, now, { attachments })`.
- The server already re-validates all caps; do not add a second copy of the limits in the UI.
- PDF.js is served from `public/vendor/`; keep both `.mjs` files together or the worker fails.
  `PDFjs-LICENSE.txt` must ship with them (Apache-2.0 notice).

### `src/lib/readingPrefs.ts`

```ts
export interface ReadingPrefs {
  fontScale: number
  lineSpacing: number
  font: 'default' | 'dyslexic' | 'calm'
  contrast: 'standard' | 'calm'
  reduceMotion: boolean
}

export const READING_PREFS_STORAGE_KEY = 'hakbang.readingPrefs.v1'
export const DEFAULT_READING_PREFS: ReadingPrefs
export const FONT_SCALES: readonly number[]        // [1, 1.15, 1.3, 1.5]
export const LINE_SPACINGS: readonly number[]      // [1.5, 1.75, 2]
export const READER_FONT_STACKS: Record<ReaderFont, string>
export const READING_PREFS_LABELS: Record<Language, ReadingPrefsLabels>

export function parseReadingPrefs(raw: unknown): ReadingPrefs
export function loadReadingPrefs(storage?: Storage | null): ReadingPrefs
export function saveReadingPrefs(prefs: ReadingPrefs, storage?: Storage | null): boolean
export function applyReadingPrefs(prefs: ReadingPrefs, target?: ReadingPrefsTarget | null): void
export function readingPrefsStyle(prefs: ReadingPrefs): Record<string, string>
export function stepFontScale(current: number, direction: -1 | 1): number
export function readingPrefsLabels(language: Language): ReadingPrefsLabels
```

### `src/components/ReadingPrefsBar.tsx`

```ts
export interface ReadingPrefsBarProps {
  language?: Language                 // default 'en'
  onChange?: (prefs: ReadingPrefs) => void
}
export function ReadingPrefsBar(props: ReadingPrefsBarProps): JSX.Element
```

Self-contained: loads, applies, and persists prefs. Mount once in the app header or plan screen
(`<ReadingPrefsBar language={language} />`). `onChange` is notification-only; no controlled prop needed.
Importing the component also ships `ReadingPrefsBar.module.css`, including the global `:root` rules.

### `src/lib/planExport.ts`

```ts
export type PlanExportFormat = 'json' | 'markdown'
export interface PlanExportOptions { language?: Language; includeClarification?: boolean }

export function stepTitle(step: PlanStep, language: Language): string
export function stepDetail(step: PlanStep, language: Language): string
export function planToJson(plan: Plan): string
export function planToMarkdown(plan: Plan, options?: PlanExportOptions): string
export function planToText(plan: Plan, format: PlanExportFormat, options?: PlanExportOptions): string
export function planFileName(plan: Plan, format: PlanExportFormat): string
export function downloadPlan(plan: Plan, format: PlanExportFormat, options?: PlanExportOptions): string
```

Wiring notes: put two buttons on `PlanScreen` — "Download JSON" and "Download checklist (.md)".
`downloadPlan` throws `'Downloads need a browser.'` outside a document; call it only from a click handler.
The filename already includes `hakbang-` and a title slug.

---

## 4. Files created (only these)

```
docs/PR1-NEUROLAB-AUDIT.md
public/vendor/PDFjs-LICENSE.txt        (copied, byte-identical)
public/vendor/pdf.min.mjs              (copied, byte-identical, PDF.js 5.6.205)
public/vendor/pdf.worker.min.mjs       (copied, byte-identical)
src/lib/attachments.ts
src/lib/attachments.test.ts
src/lib/readingPrefs.ts
src/lib/readingPrefs.test.ts
src/lib/planExport.ts
src/lib/planExport.test.ts
src/components/ReadingPrefsBar.tsx
src/components/ReadingPrefsBar.module.css
```

No existing file was edited. Forbidden areas (`App.tsx`, `index.css`, `types.ts`, planner/LLM/calendar/
reminders libs, Input/Plan/FirstStep/StepCard/RemindersTab components, `package.json`, `server/**`)
were not touched, so Sessions 1 and 2 keep ownership.

---

## 5. Verification (Session 3 scope only)

| Check | Command | Result |
|---|---|---|
| Unit tests | `npx vitest run src/lib/attachments.test.ts src/lib/readingPrefs.test.ts` | 2 files, **31 tests** passed (18 attachments + 13 reading prefs) |
| Extra export tests | `npx vitest run src/lib/planExport.test.ts` | 1 file, **9 tests** passed |
| Combined | `npx vitest run src/lib/attachments.test.ts src/lib/readingPrefs.test.ts src/lib/planExport.test.ts` | **3 files, 40 tests** passed |
| Lint | `npx oxlint src/lib/attachments.ts src/lib/attachments.test.ts src/lib/readingPrefs.ts src/lib/readingPrefs.test.ts src/lib/planExport.ts src/lib/planExport.test.ts src/components/ReadingPrefsBar.tsx` | 0 findings |
| Types | `npx tsc -p tsconfig.app.json --noEmit` | exit 0 |
| Vendor integrity | `git rev-parse <branch>:<path>` vs `git hash-object <local path>` | identical for all three files |

Test breakdown: attachments 18, reading prefs 13, plan export 9.

Coverage highlights:

- Attachments: format detection (case, MIME fallback, unsupported), text normalization/truncation,
  base64 byte estimate, image fit/no-upscale, PDF item join, page-order extraction, page-limit and
  scanned-PDF errors, unsupported/empty file codes, shared text budget, attachment-count cap.
- Reading prefs: default fallback, clamping, enum/bool sanitization, storage round-trip, corrupt JSON,
  quota failure, CSS vars, data attributes, no-document safety, A−/A+ stepping, trilingual labels.
- Plan export: JSON round-trip, grouped Markdown checklist with done state and duration, localization
  and fallbacks, clarification toggle, filename slug, browser-only download error.

---

## 6. Known limits / follow-ups

- **No OCR.** Image attachments are resized and sent to a vision-capable model; scanned PDFs require
  pasted text or a photo. This matches PR #1 and the server's existing fallback note.
- **Reading prefs use `zoom`** on `#root` because Hakbang's CSS is px-based. Modern Chrome, Edge,
  Safari, and Firefox 126+ support it; older Firefox ignores the zoom and keeps base size (still usable).
- **PDF.js network policy.** Both module and worker are same-origin `/vendor/*` assets, so no CDN
  request leaves the browser. Serve `.mjs` as `text/javascript`; Vite's dev server and `dist/` copies do.
- **Attachment UI is not built here.** `InputScreen` is Session 1's file; wire the extractor and show
  `AttachmentError` messages there.
- **Reading prefs are display-only.** They never contain coursework and can be cleared by removing the
  `hakbang.readingPrefs.v1` key.

**InputScreen / PlanScreen wiring and all cross-file integration are Phase 2B (Session 1).** This
session stops at self-contained modules with passing tests.
