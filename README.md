<p align="center">
  <img src="public/hakbang-logo.png" alt="Hakbang" width="280">
</p>

<p align="center">
  <strong>Every mind. Every step.</strong><br>
  Hakbang turns one academic brief, PDF, or screenshot into confirmed requirements, uncertainties, a clarification message, and an editable dated plan for neurodivergent university students.
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#safeguards">Safeguards</a> ·
  <a href="#run-it-locally">Run it locally</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-165978?style=flat-square&logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-7-4E94BA?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 7">
  <img src="https://img.shields.io/badge/Vite-8-12354A?style=flat-square&logo=vite&logoColor=white" alt="Vite 8">
  <img src="https://img.shields.io/badge/Node.js-24-165978?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 24">
  <img src="https://img.shields.io/badge/Tests-119%20passing-4E94BA?style=flat-square" alt="119 tests passing">
</p>

<p align="center">
  <img src="docs/images/plan-focus.png" alt="Hakbang active plan screen showing a dated research paper plan, an 8-minute first step card with timer controls, a Taglish bridge, and a Read aloud button" width="860">
</p>

## The problem

A two-week assignment with a quiz in the same window often feels like one overwhelming block. Ambiguous instructions hide small tasks, unclear grading rules, and missing dates.

Hakbang separates facts from guesses before the student starts work. It extracts confirmed requirements, lists missing details, drafts a clarification message for the teacher, and isolates one small first step that takes 10 minutes or less.

The app supports neurodivergent university students in the Philippines. Its design follows brief organizational, time-management, and planning evidence (LaCount et al., 2018) and CAST UDL Guidelines 3.0.

## Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/desktop-input.png" alt="Calm input screen with the Hakbang wordmark, Plan, Lab, and Reminders tabs, live clock, and drag-and-drop file uploader" width="100%">
      <br><sub><strong>Calm brief entry.</strong> Paste text or drop images, PDFs, and Markdown briefs above the fold with zero account friction.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/reading-bionic.png" alt="Unified Reading Comfort panel with text scaling, language switcher, line spacing, font choices, Bionic reading toggle, and Read aloud toggle applied to the active plan" width="100%">
      <br><sub><strong>Reading comfort and Bionic Reading.</strong> Adjust text size, language, font, contrast, Bionic fixation, and Read aloud in one calm panel.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/lab-bench.png" alt="Lab Bench view displaying objectives, deliverables, materials checklist, Read aloud buttons, and a step progress tracker with Bionic Reading active" width="100%">
      <br><sub><strong>Lab Bench mode.</strong> Turns lab manuals into a structured materials checklist and sequential procedure path with Read aloud support.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/reminders-pomodoro.png" alt="Reminders tab with Gentle Pomodoro presets on the left and water, eye-rest, stretch, and snack body-care reminders with snooze controls on the right" width="100%">
      <br><sub><strong>Gentle Pomodoro and body-care reminders.</strong> Customizable 15/3, 25/5, and 50/10 focus rhythms paired with zero-guilt hydration, eye-rest, and stretch nudges.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/images/mobile-input.png" alt="Hakbang responsive mobile layout at 390 pixels wide showing the logo, workspace tabs, clock, and brief upload controls" width="260">
  <br><sub><strong>Mobile layout (390 px).</strong> Stacked workspace controls with readable typography and touch-friendly targets.</sub>
</p>

## Features

- **Under-ten-minute first step and per-task timers.** Hakbang places one concrete starting task first, and the student can start, pause, add or subtract 5 minutes, or activate the live countdown timer on any task.
- **Confirmed requirements and uncertainties.** The planner separates verified brief facts from missing or ambiguous instructions.
- **Self-advocacy clarification draft.** Hakbang prepares an editable, copyable message in English (`en`), Filipino (`fil`), and Taglish (`tl`) so the student can ask the teacher clear questions.
- **Grouped and prioritized checklist.** The planner organizes tasks into logical groups with 1-based priorities, keyboard-accessible Move Up and Move Down controls, and honest time guesses.
- **Image, PDF, and multi-manual uploads.** Students can drop, browse, or paste images (`.png`, `.jpg`, `.webp`), `.pdf` syllabi and lab manuals (extracted offline via vendored PDF.js 5.6.205), and `.txt` or `.md` files.
- **Lab Bench step-by-step mode.** Uploading a lab manual opens the dedicated Lab tab with a sequential procedure view, progress path, and calm motion-safe completion feedback.
- **Dynamic Bionic Reading and Read Aloud (TTS).** Unified Reading settings let students adjust font scale, line spacing, dyslexia-friendly typography, reduced motion, dynamic Bionic Reading fixation, and browser text-to-speech across both the Plan active task and Lab views.
- **Gentle reminders and Pomodoro tab.** A dedicated Reminders tab offers customizable Pomodoro rhythms (15/3, 25/5, 50/10, or custom) and zero-guilt water, eye-rest, stretch, and snack prompts with snooze, pause-all, and optional soft chime.
- **Google Calendar sync and multi-format export.** Students can sync unfinished steps directly to Google Calendar via OAuth 2.0, open per-step Google Calendar links (`Asia/Manila`), or export `.ics`, Markdown, and JSON files.
- **API abuse safeguards and session-only privacy.** Coursework stays in `sessionStorage` only; the server enforces a model allowlist (`HAKBANG_ALLOWED_MODELS`), prompt-injection and misuse filters, per-IP and hourly rate caps, concurrency limits, and zero coursework logging.

## How it works

```mermaid
flowchart LR
  A["Brief, PDF, or image"] --> B["Client extractor (attachments.ts + PDF.js)"]
  B --> C["Client adapter (llmPlanner.ts)"]
  C --> D["Local API (POST /api/plan)"]
  D --> E["LLM provider (NyoLab, DeepSeek, Gemini, OpenAI)"]
  E --> F["Schema and safeguard validator"]
  F -->|"Valid plan"| G["Calm dashboard, timers, Clarity panel, Calendar sync"]
  F -->|"Timeout, error, or unsafe output"| H["Offline fallback (buildPlan)"]
  H --> G
```

1. **Extract local files.** `extractAttachments` reads `.txt` and `.md` files, parses `.pdf` files with vendored PDF.js, and resizes images in the browser.
2. **Select model and send request.** `generatePlanWithLLM` posts text, optional attachments, and the selected model ID to `POST /api/plan` with a 20-second timeout.
3. **Query one provider.** The Node 24 server calls the configured LLM provider with the system prompt in `server/src/prompt.ts`.
4. **Validate and sanitize.** `validateAndSanitizePlan` checks ISO dates, step structure, the 10-minute first-step limit, and anti-diagnosis safeguards.
5. **Fall back safely.** If no API key is configured, the provider times out, or validation fails, `buildPlan` returns a deterministic draft plan with `fallback: true`.

| Stage | Module | Output |
|---|---|---|
| Local file extractor | `src/lib/attachments.ts` | Resized base64 image data URLs and plain text from `.pdf`, `.txt`, and `.md` |
| API server | `server/src/app.ts` | `/api/health`, `/api/models`, and `/api/plan` with caps, CORS, and rate limiting |
| Client adapter | `src/lib/llmPlanner.ts` | Validated `Plan` and live model list from `fetchAvailableModels` |
| Calendar integration | `src/lib/calendar.ts`, `src/lib/ics.ts` | Per-step Google Calendar URLs, Google Calendar API OAuth sync, and `.ics` export |
| Reminders engine | `src/lib/reminders.ts` | Pomodoro focus/break timers, body-care reminders, snooze, and soft chime |
| Reading comfort | `src/lib/readingPrefs.ts` | Font scale, spacing, font family, contrast, and reduced-motion preferences |

## LLM providers

The standalone Node 24 server in `server/` uses zero external runtime dependencies. It loads `.env` first and `.env.local` second (so local keys stay in gitignored `.env.local`). Never prefix API keys with `VITE_`.

| Provider | Environment variables | Default model | Notes |
|---|---|---|---|
| NyoLab | `NYOLAB_API_KEY`, `NYOLAB_BASE_URL` | `deepseek-v4.1-flash` | OpenAI-compatible router; exposes live chat models via `GET /api/models` |
| DeepSeek | `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL` | `deepseek-chat` | Default base URL is `https://api.deepseek.com/v1` |
| Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL` | `gemini-2.5-flash` | Supports inline image data |
| OpenAI | `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` | `gpt-4o-mini` | Supports OpenAI-compatible endpoints |
| Offline fallback | None | Deterministic | Runs automatically when no provider key is set |

When `HAKBANG_LLM_PROVIDER` is unset, the server checks configured keys in this order: NyoLab, DeepSeek, Gemini, then OpenAI.

## Safeguards

Hakbang enforces safeguards across three layers: clinical and learner safety, data privacy, and server-side API protection.

| Layer | Control | Enforcement |
|---|---|---|
| Learner safety | Anti-diagnosis and anti-shame filter | `validateAndSanitizePlan` rejects ADHD/autism screening, clinical scores, GPA predictions, and shaming terms |
| Learner agency | Editable plans and honest guesses | Every step, date, priority, and clarification draft is editable; time estimates are always labeled as guesses |
| Sensory safety | Motion-safe celebration and calm surfaces | Confetti and animations respect `prefers-reduced-motion` and `data-reading-motion="reduced"` |
| Privacy (RA 10173 / NPC 2024-04) | Session-only coursework and zero server logs | Plans stay in `sessionStorage` only; the server never logs or writes briefs or uploads to disk |
| Calendar privacy | Narrowest Google OAuth scope | Requests `https://www.googleapis.com/auth/calendar.events` only and keeps tokens in memory |
| Cost and model control | Server-side model allowlist | `HAKBANG_ALLOWED_MODELS` filters `GET /api/models` and returns `403` for unlisted models on `POST /api/plan` |
| Misuse prevention | Prompt-injection and nefarious-use filter | `checkInputSafety` blocks jailbreaks, prompt/key extraction, malware, phishing, and weapon prompts with `400` before calling any LLM |
| Prompt boundary | Untrusted coursework isolation | `buildUserPrompt` escapes `<<<COURSEWORK` markers and system prompt rule 14 treats pasted text strictly as data |
| Abuse and DoS limits | Rate, concurrency, and payload caps | `12 req/min` per IP, `200 req/hr` global cap (`429`), max `6` concurrent LLM requests (`503`), `20,000`-char text cap, max `4` files, `5 MB` per image, `12 MB` body cap, `20 s` timeout |
| Transport and CSRF | Origin, media type, and security headers | Localhost-only CORS allowlist, required `Content-Type: application/json` (`415`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` |
| Output integrity | Strict schema check and safe fallback | Strips control characters and HTML tags, verifies real calendar ISO dates and the `<= 10`-minute first step, and falls back to `buildPlan` on any error |

- **Server-side keys only.** Provider API keys live in `.env` or gitignored `.env.local` and are never exposed through `VITE_` variables.
- **Teacher authority.** Hakbang surfaces missing or unclear rules under **Uncertainties** so the student confirms requirements directly with the instructor.
- **Automated coverage.** `server/test/app.ts` and `src/lib/llmPlanner.test.ts` test the model allowlist, prompt-injection and misuse blocking, rate and concurrency caps, `415` CSRF rejection, security headers, and diagnostic-field rejection.

## Run it locally

### Prerequisites

- Node.js 24 or later
- npm

### Offline mode (fastest path)

The web app runs end to end without an API key or backend server.

1. Install frontend dependencies.

```bash
npm install
```

2. Start the development server.

```bash
npm run dev
```

3. Open `http://127.0.0.1:5173` in your browser.
4. Select a sample brief, drop a PDF or screenshot, or paste an assignment, then click **Build my plan**.

### Live LLM and Google Calendar mode

1. Copy the sample environment file to a gitignored local file.

```bash
cp .env.example .env.local
```

2. Set one LLM provider and optional Google Cloud OAuth Web Client ID in `.env.local`.

```env
PORT=8787
HOST=127.0.0.1
HAKBANG_LLM_PROVIDER=nyolab
NYOLAB_API_KEY=your_server_side_key
NYOLAB_BASE_URL=https://llm.nyolab.ai/api/public/v1
NYOLAB_MODEL=deepseek-v4.1-flash
VITE_PLANNER=llm
VITE_API_URL=http://127.0.0.1:8787
VITE_GOOGLE_CLIENT_ID=your_google_oauth_web_client_id.apps.googleusercontent.com
```

3. Start the backend server in a second terminal.

```bash
npm --prefix server run dev
```

4. Check server health at `http://127.0.0.1:8787/api/health` and live models at `http://127.0.0.1:8787/api/models`.

### Run checks

Run the frontend test suite (87 tests), linter, and production build:

```bash
npm test
npm run lint
npm run build
```

Run the server test suite (25 tests) and typecheck:

```bash
npm --prefix server test
npm --prefix server run typecheck
```

## Architecture

```text
src/
  App.tsx                     Momentum-inspired shell, live clock, Focus Mode, tabs, session restore
  types.ts                    Plan, step, clarification, language, and attachment contracts
  index.css                   Hakbang brand tokens (#4E94BA/#86B2C9/#165978/#C7E5F5/#12354A) and layout
  components/
    InputScreen.tsx           Centered input, file/image uploader, live model selector, language picker
    PlanScreen.tsx            Active focus timer, Clarity panel, collapsible grouped Task Inbox, exports
    FirstStep.tsx             Active task timer card with start, pause, reset, +5m, and done actions
    StepCard.tsx              Step editing, priority reorder, per-task timer trigger, Google Calendar link
    RemindersTab.tsx          Gentle Pomodoro cycles, body-care reminders, and global ReminderToast
    ReadingPrefsBar.tsx       Neurodivergent reading comfort popover controls
  lib/
    planner.ts                Deterministic parser and offline trilingual plan builder
    llmPlanner.ts             LLM API client, model list fetcher, strict validator, and sanitizer
    attachments.ts            Browser image resizer and offline PDF.js/TXT/MD text extractor
    calendar.ts               Google Calendar deep links and Google Identity Services OAuth sync
    ics.ts                    .ics calendar export for unfinished steps
    planExport.ts             JSON and Markdown checklist export
    reminders.ts              Pomodoro and gentle body-care reminder state engine
    readingPrefs.ts           Reading preference persistence and DOM token application
    impact.ts                 Session-only impact metric events
public/vendor/                Vendored PDF.js 5.6.205 runtime, worker, and Apache-2.0 license
server/
  src/index.ts                .env and .env.local loader and HTTP server entry
  src/app.ts                  /api/health, /api/models, and /api/plan routes with caps and rate limiting
  src/providers.ts            NyoLab, DeepSeek, Gemini, and OpenAI adapters
  src/prompt.ts               Hakbang system and user prompt builder
  test/                       25 Node tests for routes and providers
docs/
  PLAN.md                     Full architecture and two-phase build specification
  PR1-NEUROLAB-AUDIT.md       Audit of PR #1 (feature/neurolab) cherry-picked modules
  MANUAL-STEPS.docx           Manual setup checklist (GitHub push, Google OAuth, key rotation)
```

## Known limits

- **Vision model requirement for images.** Reading uploaded screenshots requires a vision-capable model (such as `minicpm-v-4.5` or `gpt-6-sol` on NyoLab); text-only models return a draft fallback with an explanatory note.
- **Text-only PDF extraction.** Vendored PDF.js extracts embedded text layers and does not run OCR on scanned image-only PDFs.
- **Local rate limiting.** The server enforces an in-memory per-IP limit of 20 requests per minute, suited to local demos rather than multi-instance hosting.
- **Session-only persistence.** Reloading keeps the active plan within the browser session, and clearing the session removes it completely.
