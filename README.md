# NeuroLab React workspace

Run npm ci and npm run dev. Use npm run build to produce dist. Import the repository into Vercel with the Vite preset. The repository includes a generic microscope lesson. The separate standalone HTML preview includes the course-specific Artemia activity.

## Interface

The lab bench puts materials, progress and the next available action together. Procedures show one task at a time with an expandable source excerpt. The design draws on the GOV.UK Design System task-list and question-page patterns. Reading preferences control type size, spacing and decorative artwork.

- https://design-system.service.gov.uk/patterns/complete-multiple-tasks/
- https://design-system.service.gov.uk/patterns/question-pages/

## Manuals and access

Upload a text-based PDF, TXT, Markdown or existing guide JSON, or paste text. PDF.js processes files on the device. Choose an experiment, compare the editable materials and tasks with the extracted source, and confirm review before opening or downloading the guide. The parser recognizes headings, numbered steps and bullets. Scans require transcription. Guest review is a self-check. A server-side instructor approval workflow and AI rewriting are planned.

All checklist items must be checked to enter a procedure. Returning to the checklist and clearing an item locks the procedure again. Imported guides remain in memory. Export guide JSON to reopen one later. Browser storage holds sample progress and reading preferences.

To enable email/password sign-in, configure a Supabase project, run setup/schema.sql in a fresh database, configure the confirmation Site URL, and put the project URL and public legacy anon key in public/config.json. Never put a service-role key there. Test account isolation using two accounts before storing course materials. Account tokens and fetched private source documents stay in memory.

The original full PDF is excluded from the repository.

## Palette

Light and dark primitives in src/style.css come from Engramble's deployed stylesheet. NeuroLab maps paper and cream to reading surfaces, ink to text, terracotta to actions and navigation, gold to the current stage, and green to readiness. Secondary text uses a darker taupe in the light theme. Switch themes in Reading preferences.

Design references: https://engramble.vercel.app/ and https://github.com/pbakaus/impeccable
