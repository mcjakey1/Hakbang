# Hakbang

**Start the assignment with one small step.**

Hakbang turns one assignment brief or syllabus line into a dated, editable plan with honest time guesses and a first step under ten minutes. Built for Track 01 (Learning Support) of the NeuroBuild AI Challenge.

## What it does

- Reads a pasted brief for a deadline, word count, sources, format, and exam dates.
- Builds a sequenced plan: clarify, gather, outline, draft, check, submit.
- Adds exam-prep checkpoints when a quiz or exam is mentioned.
- Puts a single under-ten-minute step first, with a timer and a bilingual line.
- Lets the student edit the name, details, date, and minutes of every step; delete or add steps.
- Switches all generated plan text between English and Taglish.
- Exports unfinished steps as an `.ics` calendar file.
- Keeps the brief and plan in `sessionStorage` only. No account, no server, no source text stored after the plan is built.

## Run it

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
```

## Stack

React 19, TypeScript, Vite, plain CSS, `lucide-react`, Vitest.

## How the prototype works

The base app ships with a deterministic planner in `src/lib/planner.ts` so the demo works without an API key or network. It is not pretending to be an LLM:

- `findDeadline`, `detectKind`, `parseDetails`, and `findExamDate` extract what they can.
- `buildPlan` produces the dated plan and bilingual copy.
- The UI labels every time estimate as a **guess** and keeps the student in control.

To connect a language model later, keep the `Plan` shape in `src/types.ts` and replace the template section of `buildPlan` with an API call. The rest of the interface does not need to change.

## Safeguards in the prototype

- No ADHD screening, diagnosis, or scoring.
- No shame language about procrastination.
- The student edits every step; the first step can be edited but not deleted.
- Time estimates are always labeled guesses.
- Session-only coursework text; the app does not persist the pasted brief.
- The teacher remains the authority on requirements.

## Structure

```
src/
  components/      Input, plan, first step, step cards, add step
  lib/planner.ts   Deadline parsing and plan generation
  lib/ics.ts       Calendar export
  lib/samples.ts   Relative-dated demo briefs
  types.ts         Plan and step model
  index.css        Design system and responsive layout
```

## Known scope

This is a one-task base prototype. It does not call an LLM yet, does not sync to a calendar, and does not have accounts. Those are deliberate omissions, not hidden features.
