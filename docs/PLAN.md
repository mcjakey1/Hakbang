# LINAW / Hakbang — Architecture & Build Plan

**Roles:**
- **Planner & Reviewer:** Gemini (Antigravity)
- **Builder:** OpenCode (`ses_dc60a7bb6ffefCoUbkEHxV13Nz`, `deepseek-v4.1-flash`)

---

## Product Spec (Updated)

| Parameter | Decision |
|---|---|
| Product | **Hakbang** (incorporating the LINAW communication outputs in `C:\Users\Jake\Desktop\Hakbang`) |
| Primary track | Communication (with executive-function planning support) |
| Target users | Neurodivergent university students (ADHD, autism, executive-function barriers) |
| Primary problem | Ambiguous academic communication + starting/sequencing overwhelming briefs |
| Input | One pasted academic instruction **and/or uploaded images/files** (`.png`, `.jpg`, `.webp`, `.pdf`, `.txt`, `.md`, `.docx`) |
| Output | 1. **Confirmed requirements** extracted strictly from input<br>2. **Uncertainties / ambiguities** spotted in the instruction<br>3. **Clarification message** (ready-to-copy email/chat to instructor for independent self-advocacy)<br>4. **Grouped, AI-prioritized to-do checklist** (adjustable/reorderable by learner, big tasks grouped together, <=10 min first tiny step)<br>5. **Estimated time per task** (explicitly labeled as editable guesses)<br>6. **Per-task timer** (activatable on any task, not only step 1) |
| Languages | **English (`en`), Filipino (`fil`), Taglish (`tl`)** |
| AI models | One active provider via server adapter (**DeepSeek API** or **NyoLab API** primary; Gemini/OpenAI optional; deterministic fallback always works with no API key) |
| Database | Not required for MVP (session-only `sessionStorage`, never persist or log coursework or uploaded files) |
| Impact metrics | Primary: accurate identification of academic requirements. Secondary: independent self-advocacy (clarification copied/used) + first step started within 24h |

---

## Safeguards (Non-Negotiable)

- Never screen for ADHD/autism, infer a diagnosis, score symptoms, predict GPA, or shame procrastination.
- Extract only what is supported by the pasted text or uploaded files; surface missing info under **Uncertainties** instead of inventing requirements.
- Keep the student as author: every task, priority order, time guess, and clarification message is editable.
- Session-only coursework & uploads; server never logs or writes uploaded text/images to disk (RA 10173 / NPC Advisory 2024-04).
- Server-side API keys only (`.env`), never `VITE_*` secrets.

---

## Phase 1 — Schema, DeepSeek/NyoLab API, Multimodal Input & System Prompt

### 1.1 Extended `src/types.ts` (backward-compatible)
- Expand `Language = 'en' | 'fil' | 'tl'`.
- On `PlanStep`, add optional fields:
  - `titleFil?: string`
  - `detailFil?: string`
  - `group?: string` (parent task group label for broken-down big tasks, e.g. `"Research & Reading"`, `"Drafting"`, `"Quiz Prep"`, `"Submission"`)
  - `priority?: number` (1-based AI priority; learner can reorder up/down)
- On `Plan`, add:
  - `confirmedRequirements: string[]`
  - `uncertainties: string[]`
  - `clarificationMessage: { en: string; fil: string; tl: string }`
  - `taskGroups?: string[]`
- Add attachment payload type for `POST /api/plan`:
  - `PlanAttachment = { name: string; mimeType: string; kind: 'image' | 'text'; content: string }` (for `image`, base64 data URL `data:image/...;base64,...`; for `text`, extracted plain text).

### 1.2 Server Providers & Multimodal Input (`server/src/providers.ts`, `server/src/app.ts`)
- Add first-class OpenAI-compatible providers in `server/src/providers.ts`:
  - **`deepseek`**: `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL` (default `https://api.deepseek.com/v1`), `DEEPSEEK_MODEL` (default `deepseek-chat`).
  - **`nyolab`**: `NYOLAB_API_KEY`, `NYOLAB_BASE_URL`, `NYOLAB_MODEL` (default `deepseek-v4.1-flash` or env override).
  - Auto-select order when `HAKBANG_LLM_PROVIDER` is unset: `nyolab` -> `deepseek` -> `gemini` -> `openai`.
- Update `POST /api/plan` to accept optional `attachments?: PlanAttachment[]` (max 4 attachments, max 5 MB per image data URL, max 12 MB total request body, text still capped at 20,000 chars total across pasted text + text attachments). Allow `text` to be empty **only if** at least one valid attachment is supplied.
- When `image` attachments are present:
  - Send OpenAI-compatible multimodal `content: [{ type: 'text', text }, { type: 'image_url', image_url: { url } }]` (and Gemini `inlineData` if using Gemini).
  - If the upstream model rejects image inputs (e.g. text-only endpoint returns 400), return a clear fallback note in `plan.notes` telling the student that image reading requires a vision-capable model/API key and prompting them to paste or edit extracted details, while still returning a valid editable fallback plan.
- Never log `text` or `attachments`.

### 1.3 System Prompt & Validator (`server/src/prompt.ts`, `src/lib/llmPlanner.ts`, `src/lib/planner.ts`)
- Update `PLAN_SYSTEM_PROMPT` to produce:
  - `confirmedRequirements`: concrete facts explicitly stated in the brief/files (due date, word count, citations, submission format, quiz/exam scope).
  - `uncertainties`: missing or ambiguous items a student should clarify with the instructor.
  - `clarificationMessage`: polite, concise, ready-to-send message to the instructor asking only the real uncertainties, in `en`, `fil`, and `tl`.
  - `steps`: 6–9 grouped (`group`), AI-prioritized (`priority`), dated tasks with `titleEn`/`titleFil`/`titleTl` and `detailEn`/`detailFil`/`detailTl`, conservative `minutes` labeled as guesses, first step `<= 10` minutes, `submit` step, and `exam` checkpoints only when an exam/quiz date is present.
- Update `validateAndSanitizePlan` in `src/lib/llmPlanner.ts` to validate and sanitize the new fields (rejecting diagnostic/shaming terms everywhere, including `confirmedRequirements`, `uncertainties`, and `clarificationMessage`).
- Update deterministic `buildPlan` in `src/lib/planner.ts` so fallback plans populate `confirmedRequirements`, `uncertainties`, `clarificationMessage` (`en`/`fil`/`tl`), `group`, `priority`, and `titleFil`/`detailFil` cleanly.
- Update `src/lib/llmPlanner.ts` `generatePlanWithLLM(text, language, now, options)` to also accept `attachments?: PlanAttachment[]` in `options`.

### 1.4 Phase 1 Verification Gate
- `npm test` (all Vitest tests pass, including new tests for attachments, LINAW fields, trilingual support, DeepSeek/NyoLab validation).
- `npm --prefix server test` (all server tests pass, including multimodal payload, attachment caps, DeepSeek/NyoLab provider mock, fallback).
- `npm --prefix server run typecheck`, `npm run lint`, `npm run build` all pass with 0 errors and 0 warnings.

---

## Phase 2 — Neurodivergent Momentum-Inspired UI, Per-Task Timers, Upload UX & Google Calendar

### 2.1 Momentum-Inspired Neurodivergent Interface (`src/components/**`, `src/index.css`)
Design inspiration: calm full-viewport Momentum dashboard adapted with UDL 3.0 & sensory-friendly ergonomics:
- **Time anchor:** large, calm live clock (`HH:mm`) + gentle personal time-of-day greeting (`Good morning/afternoon/evening`) to support students with time blindness.
- **Sensory / Calm Mode toggle (top-left):**
  - Default: **Calm Paper** (low-stimulation warm paper surface, crisp contrast >= 7:1, zero visual clutter).
  - Optional: **Ambient Nature** (soft calm landscape/gradient backdrop with dark frosted glass scrim so text contrast stays WCAG AAA/AA).
  - **Focus Mode** toggle: dims/hides secondary drawers so only the clock + active task timer remain visible.
  - 3-way language toggle: **English | Filipino | Taglish**.
- **Non-shaming progress (top-right):** quiet **`Xm Focused Today`** counter (tracks actual focused timer minutes this session; no red overdue shame, no broken-streak guilt).
- **Single center focus stage:**
  - Before plan: one calm prompt ("Paste an assignment or drop a screenshot/file") + file/image upload dropzone (`.png`, `.jpg`, `.webp`, `.txt`, `.md`, `.pdf`, `.docx`) + demo samples + privacy note.
  - After plan: the **Active Focus Task** card (defaults to the <=10 min first step, switches to **any** task when the student activates its timer!) with live countdown timer (start / pause / reset / +5m / mark done) and bilingual/trilingual text.
- **LINAW Clarity Panel** (clean tabbed or collapsible card):
  - **Confirmed Requirements** (checklist/badges of verified facts from the brief).
  - **Uncertainties** (flagged ambiguities to double-check with the teacher).
  - **Clarification Message** (editable textarea in selected language + one-click **Copy message** button for self-advocacy; records session-only impact event).
- **Collapsible Task Inbox / Grouped Checklist** (bottom-right floating card on desktop matching Momentum's Task Inbox, collapsible to a compact button; clean stacked section on mobile):
  - Tasks **grouped** by `group` (e.g., Clarify, Research, Draft, Exam Prep, Submit).
  - **AI-prioritized, learner-adjustable:** each task has accessible **Move Up / Move Down** priority controls (plus edit title/details/date/minutes, delete, done toggle).
  - **Per-task timer activation:** every unfinished task has a **Focus / Timer** button that loads it into the active timer immediately.
  - Show clear **"AI plan"** vs **"Draft plan (offline fallback)"** pill + explicit note that time estimates are guesses.

### 2.2 File & Image Extraction (`src/lib/attachments.ts`)
- Support client-side drag-and-drop, file input, and clipboard image paste (`onPaste`).
- Images (`.png`, `.jpg`, `.jpeg`, `.webp`): resize/compress gently if needed (max 1600px) and encode to base64 data URL (in-memory only).
- Text files (`.txt`, `.md`): read via `File.text()`.
- `.pdf` / `.docx`: extract readable text cleanly client-side (or lightweight parser; avoid heavy bloated bundles) and show a clear preview chip (`filename · size`) with a remove (`×`) button.

### 2.3 Google Calendar Integration (`src/lib/calendar.ts` + UI)
- **Zero-auth quick links & `.ics`:**
  - `buildGoogleCalendarUrl(step, plan, language)` generating `https://calendar.google.com/calendar/render?action=TEMPLATE&text=...&dates=...&details=...&ctz=Asia/Manila` for any step.
  - Keep existing `.ics` bulk download.
- **Direct Google Calendar API Sync (OAuth 2.0 via Google Identity Services):**
  - Client-only GIS token client (`https://accounts.google.com/gsi/client`) configured via public `VITE_GOOGLE_CLIENT_ID` (no OAuth client secret in browser; access token kept in memory only, never written to `localStorage`/`sessionStorage`).
  - Narrowest OAuth scope: `https://www.googleapis.com/auth/calendar.events`.
  - **"Sync to Google Calendar"** button in Plan header: authenticates via Google popup, creates dated events on the student's `primary` calendar (`timeZone: 'Asia/Manila'`) for all unfinished steps with duration = `step.minutes`, shows progress and synced count (`Synced N steps to Google Calendar`) with a link to open Google Calendar, and tracks synced step IDs in memory to avoid double-creating on repeat clicks.
  - If `VITE_GOOGLE_CLIENT_ID` is empty, show a clear tooltip/hint and keep per-step Google Calendar links + `.ics` working cleanly.

### 2.4 Model Selector & Live `.env.local` Support (`server/src/index.ts`, `server/src/app.ts`, `src/lib/llmPlanner.ts`, UI)
- Update `server/src/index.ts` to load `.env` first and then `.env.local` (if present, overriding `.env`), so local secrets stay in gitignored `.env.local`.
- Add `GET /api/models` to `server/src/app.ts`:
  - When `nyolab` (or OpenAI-compatible) provider is configured, fetches `GET {baseUrl}/models` server-side with `Authorization: Bearer ...`, filters to `type === 'chat'` (or all models if `type` is absent), caches for 5 minutes in memory, and returns `{ provider, defaultModel, configured, models: [{ id }] }`.
  - Falls back cleanly to `{ provider, defaultModel, configured, models: [{ id: defaultModel }] }` on timeout/error.
- Accept optional `model?: string` in `POST /api/plan` (validated against `/^[a-zA-Z0-9._:/-]{1,100}$/`) and pass it through to `provider.generateRawJson({ ..., model })` + echo it in `meta.model`.
- Update `generatePlanWithLLM` in `src/lib/llmPlanner.ts` to accept `model?: string` in `options`, and export `fetchAvailableModels(endpoint?)`.
- Add a clean, accessible **Model dropdown** (`<select aria-label="AI model">`) in the input/header bar populated from `GET /api/models`, persisted in `localStorage` (`hakbang.model`), defaulting to `defaultModel` (e.g. `deepseek-v4.1-flash` or `deepseek-v4-pro`).

### 2.5 Gentle Body-Care Reminders & Pomodoro Tab (delegated to OpenCode Session 2)
Owned strictly as new, zero-collision files by OpenCode Session 2 (`deepseek-v4.1-flash`):
- `src/lib/reminders.ts` — pure state, presets, Pomodoro focus/break cycle, snooze, gentle reset, localStorage persistence (`hakbang.reminders.v1`), optional soft Web Audio chime.
- `src/lib/reminders.test.ts` — Vitest unit tests.
- `src/components/RemindersTab.tsx` + `src/components/RemindersTab.module.css` — self-contained neurodivergent-friendly Reminders & Pomodoro tab + exported `useReminders` hook and `ReminderToast` banner so Session 1 can mount the tab and gentle global banner in `App.tsx` in Phase 2 with minimal wiring.

### 2.6 Phase 2 Verification Gate
- `npm test`, `npm run lint`, `npm run build`, `npm --prefix server test`, `npm --prefix server run typecheck` all green.
- Verify in running dev server (desktop + mobile viewport, Calm vs Ambient toggle, Focus mode, image/file upload preview, per-task timer switching, priority reorder, Clarification copy, Google Calendar URL, `.ics` export, zero console errors).
