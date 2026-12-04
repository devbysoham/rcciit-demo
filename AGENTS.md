# learnly

Learnly 2.0 — an AI-assisted technical learning platform. React 19 + Vite 8 + Tailwind v4
client, Express 5 + Prisma + Zod API, SQLite in development and PostgreSQL in production.

See [README.md](README.md) for setup, environment variables and database workflows.

## Project Structure

- `src/main.tsx` — React entrypoint; imports `src/index.css` and mounts `src/App.tsx`
- `src/App.tsx` — providers (TanStack Query, Router, Auth) and the route table
- `src/pages/` — one module per nav destination; `_ui.tsx` holds shared primitives
  (`Card`, `PageHeader`, `EmptyState`, `ErrorState`, `Pill`, `ProgressBar`, `DemoBadge`)
- `src/components/` — `Shell` (nav, search, notifications), `CommandPalette`, `Icons`,
  `MarkdownView`, `Visualizations`, `OnboardingModal`
- `src/context/AuthContext.tsx` — session state and theme
- `src/lib/api.ts` — `apiFetch` wrapper and `streamSsePost` SSE reader
- `src/index.css` — Tailwind import, CSS custom properties for both themes, markdown styles
- `server/src/` — `app.ts`, `index.ts`, and `routes/ services/ middleware/ lib/ config/ domain/`
- `prisma/` — `schema.prisma`, `migrations/`, `seed.ts`, `seed-data/content.json`
- `vite.config.ts` — React + Tailwind plugins, `@` alias for `src`, `/api` proxy to :4000

## Styling

**Tailwind CSS v4** via `@tailwindcss/vite`. No Tailwind config file and no PostCSS config.

Colour comes from CSS custom properties defined in `src/index.css` under `:root,
[data-theme="dark"]` and `[data-theme="light"]` — `--bg-canvas`, `--bg-surface`,
`--bg-elevated`, `--border-subtle`, `--text-primary`, `--text-secondary`, `--text-muted`,
`--accent-violet`, `--accent-cyan`, `--accent-emerald`, `--accent-amber`, `--accent-rose`.
Use them via `style={{ color: 'var(--accent-cyan)' }}` rather than hard-coding hex values,
so both themes keep working. The helper classes `surface-card`, `glass-panel`,
`os-grid-bg` and `prose-learnly` cover the recurring surfaces.

Tailwind emits utilities in `@layer utilities`, and CSS outside any layer beats every
layer. Put global element styles inside `@layer base { ... }`. Preflight already handles
`box-sizing`, margin resets and `font: inherit` on form controls — do not repeat those.

## Rules that the code depends on

- **Never fabricate numbers.** Every figure the UI shows must come from a row the user
  produced. New accounts get empty states and onboarding, not sample progress. Seeded
  catalogue rows carry `isDemoData: true` and render a `DemoBadge`.
- **Grade on the server.** Answer keys and explanations must not reach the client before
  submission. Submissions carry an `idempotencyKey`.
- **Never execute learner code in the API process.** Route it through
  `server/src/services/codeRunner.ts`.
- **Skill proficiency is a measurement, not a counter.** Only assessments and graded work
  write readings; lessons record time only. Keep assessed, estimated and self-reported
  readings distinct.
- **Demo AI output is labelled.** Persist it with `isDemo: true` and never present it as a
  live model answer.
- **Keep the schema provider-portable** — no Prisma enums, no scalar lists, no `Json`
  columns. Enum-like values live in `server/src/domain/constants.ts`.
- **Authorization is server-side.** Do not rely on a role the client sends.
