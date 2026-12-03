# Hakbang / LINAW

**Understand the brief. Start the assignment with one small step.**

LINAW turns one academic instruction into confirmed requirements, uncertainties, a ready-to-send clarification message, and a dated, editable plan with honest time guesses. Built on the Hakbang codebase for the NeuroBuild AI Challenge.

## What it does

- Reads a pasted brief for a deadline, word count, sources, format, and exam dates.
- Builds a sequenced plan: clarify, gather, outline, draft, check, submit.
- Adds exam-prep checkpoints when a quiz or exam is mentioned.
- Puts a single under-ten-minute step first, with a timer and a bilingual line.
- Lets the student edit the name, details, date, and minutes of every step; delete or add steps.
- Switches generated plan text between English, Filipino, and Taglish.
- Extracts confirmed requirements, surfaces uncertainties, and drafts a ready-to-copy clarification message in all three languages.
- Exports unfinished steps as an `.ics` calendar file.
- Keeps the brief and plan in `sessionStorage` only. No account, no database, no source text persisted after the plan is built.

## Run the app

```bash
npm install
npm run dev
```

Open the printed local URL. Build for production with:

```bash
npm run build
npm run preview
```

Tests:

```bash
npm test
npm run lint
```

## Run the LLM server

The deterministic planner always works offline. The optional server adds DeepSeek, NyoLab, Gemini, or OpenAI extraction and multimodal image input.

```bash
cp .env.example .env
npm --prefix server run dev
```

Set one provider in `.env`:

- **NyoLab:** `NYOLAB_API_KEY` and `NYOLAB_BASE_URL` (required together)
- **DeepSeek:** `DEEPSEEK_API_KEY` (default base `https://api.deepseek.com/v1`, model `deepseek-chat`)
- **Gemini:** `GEMINI_API_KEY`
- **OpenAI:** `OPENAI_API_KEY`

API keys are server-side only. Never prefix them with `VITE_`.

```bash
npm --prefix server test
npm --prefix server run typecheck
```

## Stack

React 19, TypeScript, Vite, plain CSS, `lucide-react`, Vitest, and a small Node HTTP server with no runtime dependencies.

## How the prototype works

The UI currently calls the deterministic planner in `src/lib/planner.ts`, so the demo works without an API key or network.

- `findDeadline`, `detectKind`, `parseDetails`, and `findExamDate` extract what they can.
- `buildPlan` produces the dated plan, trilingual copy, confirmed requirements, uncertainties, and clarification message.
- `src/lib/llmPlanner.ts` validates and sanitizes LLM output and falls back to `buildPlan` on any failure.
- `server/src/app.ts` handles text and attachments, caps uploads, and never logs coursework.

The upload UI, live server wiring, per-task timers, and Google Calendar integration are Phase 2.

## Safeguards

- No ADHD screening, diagnosis, or scoring.
- No shame language about procrastination.
- The student edits every step; the first step can be edited but not deleted.
- Time estimates are always labeled guesses.
- Session-only coursework text; the app does not persist the pasted brief.
- The server never logs or writes coursework or uploaded files.
- The teacher remains the authority on requirements.

## Structure

```
src/
  components/         Input, plan, first step, step cards, add step
  lib/planner.ts      Deadline parsing and deterministic plan generation
  lib/llmPlanner.ts   LLM response validation, sanitization, and fallback
  lib/ics.ts          Calendar export
  lib/samples.ts      Relative-dated demo briefs
  lib/impact.ts       Session-only impact events
  types.ts            Plan, step, and attachment model
  index.css           Design system and responsive layout
server/
  src/app.ts          HTTP API, attachment caps, provider fallback
  src/providers.ts    DeepSeek, NyoLab, Gemini, OpenAI adapters
  src/prompt.ts       LINAW system prompt
docs/
  PLAN.md             Two-phase architecture and build spec
```

## Known scope

Phase 1 is complete: schema, providers, multimodal input, prompt, validator, and fallback. Phase 2 covers the Momentum-inspired UI, upload UX, per-task timers, Google Calendar, and the final verification pass.
