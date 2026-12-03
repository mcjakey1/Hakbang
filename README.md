<p align="center">
  <img src="public/favicon.svg" alt="Hakbang mark" width="72">
</p>

<h1 align="center">Hakbang</h1>

<p align="center">
  <strong>Understand the brief. Start the assignment with one small step.</strong><br>
  Hakbang turns one academic brief into confirmed requirements, uncertainties, a clarification message, and an editable dated plan for neurodivergent university students.
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#llm-providers">LLM providers</a> ·
  <a href="#run-it-locally">Run it locally</a> ·
  <a href="#architecture">Architecture</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-7-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 7">
  <img src="https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 8">
  <img src="https://img.shields.io/badge/Node.js-24-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 24">
  <img src="https://img.shields.io/badge/Vitest-44%20tests-6e9f18?style=flat-square&logo=vitest&logoColor=white" alt="44 tests passing">
</p>

## The problem

A two-week assignment with a quiz in the same window often feels like one overwhelming block. Ambiguous instructions hide small tasks, unclear grading rules, and missing dates.

Hakbang separates facts from guesses before the student starts work. It extracts confirmed requirements, lists missing details, drafts a clarification message for the teacher, and isolates one small first step that takes 10 minutes or less.

The app supports neurodivergent university students in the Philippines. Its design follows brief organizational, time-management, and planning evidence (LaCount et al., 2018) and CAST UDL Guidelines 3.0.

## Example workflow

Paste one assignment brief into Hakbang:

```text
Research paper: The everyday cost of commuting
Due: December 17, 2026 at 11:59 PM

Write a 1,500-word research paper on how long commutes affect Filipino college students.
Use at least 5 sources and follow APA 7 format.
There is also a quiz on December 10 covering Weeks 5-6.
```

Hakbang generates an editable plan with four parts:

- **Confirmed requirements:** Due December 17, 2026; 1,500 words; 5 sources; APA 7 format; quiz on December 10.
- **Uncertainties:** Checks for missing details such as rubric weights or submission portal rules.
- **Clarification message:** Drafts a polite message to the instructor in English, Filipino, or Taglish.
- **Dated checklist:** Starts with one 8-minute step, spaces work backward from the due date, and adds 3 quiz-prep checkpoints.

## Features

- **Under-ten-minute first step.** Hakbang places one concrete starting task first with a built-in timer to reduce starting friction.
- **Confirmed requirements and uncertainties.** The planner separates verified brief facts from missing or ambiguous instructions.
- **Self-advocacy clarification draft.** Hakbang prepares an editable message in English, Filipino, and Taglish so the student can ask the teacher clear questions.
- **Grouped and prioritized checklist.** The planner organizes tasks into logical phases with 1-based priorities and honest time guesses.
- **Full student ownership.** The student edits the title, details, date, and minutes of every step, adds custom steps, and deletes optional steps.
- **Exam-prep checkpoints.** When the brief includes a quiz or exam date, Hakbang inserts three spaced review checkpoints before that date.
- **Three language modes.** Generated plan copy switches cleanly between English (`en`), Filipino (`fil`), and Taglish (`tl`).
- **Calendar export.** The app exports unfinished steps as an `.ics` file for standard calendar apps.
- **Session-only privacy.** The app stores the active plan in `sessionStorage` only and clears the source text after building the plan.
- **Offline deterministic fallback.** The local planner in `src/lib/planner.ts` works with no API key, no database, and no network call.

### Active build track

Three parallel implementation tasks are currently in progress and will update this README as they land:

- **Live model selector and Google Calendar sync:** `GET /api/models`, per-request model override, per-step Google Calendar links, and Google Calendar API OAuth sync.
- **Gentle reminders and Pomodoro tab:** Neurodivergent-friendly water, eye-rest, stretch, and customizable Pomodoro cycles with zero guilt prompts.
- **File uploads, reading preferences, and calm dashboard UI:** Vendored PDF.js text extraction, image uploads, dyslexia-friendly reading controls, and a Momentum-inspired focus layout.

## How it works

```mermaid
flowchart LR
  A["Pasted brief or files"] --> B["Client adapter (llmPlanner.ts)"]
  B --> C["Local API (POST /api/plan)"]
  C --> D["LLM provider (NyoLab, DeepSeek, Gemini, OpenAI)"]
  D --> E["Schema and safeguard validator"]
  E -->|"Valid plan"| F["Editable plan and checklist"]
  E -->|"Timeout, error, or unsafe output"| G["Offline fallback (buildPlan)"]
  G --> F
```

1. **Receive input.** The app accepts pasted coursework text up to 20,000 characters and up to 4 optional attachments.
2. **Call the backend.** `generatePlanWithLLM` sends the request to `POST /api/plan` with a 20-second timeout.
3. **Query one provider.** The server calls the configured LLM provider with the system prompt in `server/src/prompt.ts`.
4. **Validate and sanitize.** `validateAndSanitizePlan` checks ISO dates, step structure, the 10-minute first-step limit, and anti-diagnosis safeguards.
5. **Fall back safely.** If the API key is missing, the model times out, or validation fails, `buildPlan` returns a deterministic draft plan with `fallback: true`.

| Stage | Module | Output |
|---|---|---|
| Deterministic parser | `src/lib/planner.ts` | Offline `Plan` with dates, checkpoints, requirements, uncertainties, and trilingual copy |
| API server | `server/src/app.ts` | Validated `Plan` plus provider metadata (`fallback: false` or `true`) |
| Client adapter | `src/lib/llmPlanner.ts` | Sanitized `Plan` safe for UI rendering |
| Calendar export | `src/lib/ics.ts` | `.ics` calendar file for unfinished steps |
| Session impact | `src/lib/impact.ts` | Session-only `plan_created`, `first_step_started`, and `first_step_done` timestamps |

## LLM providers

The optional Node 24 server in `server/` uses zero external runtime dependencies. It reads API keys from server environment variables only. Never prefix API keys with `VITE_`.

| Provider | Environment variables | Default model | Notes |
|---|---|---|---|
| NyoLab | `NYOLAB_API_KEY`, `NYOLAB_BASE_URL` | `deepseek-v4.1-flash` | OpenAI-compatible router; both variables are required |
| DeepSeek | `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL` | `deepseek-chat` | Default base URL is `https://api.deepseek.com/v1` |
| Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL` | `gemini-2.5-flash` | Supports inline image data |
| OpenAI | `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` | `gpt-4o-mini` | Supports OpenAI-compatible endpoints |
| Offline fallback | None | Deterministic | Runs automatically when no provider key is set |

When `HAKBANG_LLM_PROVIDER` is unset, the server checks configured keys in this order: NyoLab, DeepSeek, Gemini, then OpenAI.

### Safeguards and data handling

- **No clinical claims.** The prompt and validator reject ADHD screening, diagnostic terms, symptom scores, GPA predictions, and shaming language.
- **Honest estimates.** Every plan labels time estimates as guesses that the student can adjust.
- **Data minimization.** The server never logs or saves pasted coursework text or uploaded files, aligning with RA 10173 and NPC Advisory No. 2024-04.
- **Teacher authority.** Hakbang surfaces uncertainties so the student confirms ambiguous rules directly with the instructor.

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
4. Select a sample brief or paste your own assignment, then click **Build my plan**.

### Live LLM server mode

1. Copy the sample environment file.

```bash
cp .env.example .env
```

2. Add one provider key and base URL to `.env` (or gitignored `.env.local`).

```env
PORT=8787
HOST=127.0.0.1
HAKBANG_LLM_PROVIDER=nyolab
NYOLAB_API_KEY=your_server_side_key
NYOLAB_BASE_URL=https://llm.nyolab.ai/api/public/v1
NYOLAB_MODEL=deepseek-v4.1-flash
VITE_PLANNER=llm
VITE_API_URL=http://127.0.0.1:8787
```

3. Start the backend server in a second terminal.

```bash
npm --prefix server run dev
```

4. Check server health at `http://127.0.0.1:8787/api/health`.

### Run checks

Run the frontend tests, linter, and production build:

```bash
npm test
npm run lint
npm run build
```

Run the server tests and typecheck:

```bash
npm --prefix server test
npm --prefix server run typecheck
```

## Architecture

```text
src/
  App.tsx                 View state, session restore, and language state
  types.ts                Plan, step, clarification, and attachment types
  index.css               Design tokens and responsive layout
  components/             Input screen, plan view, first-step timer, step cards, add-step form
  lib/planner.ts          Deterministic parser and offline plan builder
  lib/llmPlanner.ts       Client adapter, strict validator, and sanitizer
  lib/date.ts             Date helpers and English, Filipino, and Taglish formatters
  lib/ics.ts              Calendar export for unfinished steps
  lib/impact.ts           Session-only impact metric events
  lib/samples.ts          Relative-dated demo briefs
server/
  src/index.ts            Environment loader and HTTP server entry
  src/app.ts              /api/health and /api/plan routes, CORS, caps, and rate limiting
  src/providers.ts        NyoLab, DeepSeek, Gemini, and OpenAI adapters
  src/prompt.ts           System and user prompt builder
  test/                   Node test suites for HTTP routes and providers
docs/
  PLAN.md                 Two-phase architecture and implementation plan
```

See [docs/PLAN.md](docs/PLAN.md) for the full roadmap and phase specifications.

## Known limits

- **Single main due date in offline mode.** The deterministic fallback extracts one primary due date plus exam checkpoints when a brief lists many deadlines.
- **Vision model requirement for images.** Reading uploaded screenshots requires a vision-capable model; text-only models trigger the offline draft with an explanatory note.
- **Local rate limiting.** The server enforces an in-memory per-IP rate limit of 20 requests per minute, which suits local demos rather than multi-instance hosting.
- **No database or account sync.** Clearing the browser session removes the active plan.
