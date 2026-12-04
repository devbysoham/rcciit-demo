# Learnly 2.0 — Technical Learning OS

An AI-assisted technical learning platform: learning paths, a streaming AI Tech Mentor,
server-graded assessments, an evidence-based Skill Genome, project tracking and a
developer community.

React 19 + Vite 8 + Tailwind v4 on the front end; Express 5 + Prisma + Zod on the back end.

---

## Quick start

```bash
pnpm install
cp .env.example .env          # then edit SESSION_SECRET (see below)
pnpm db:migrate               # creates prisma/dev.db and applies migrations
pnpm db:seed                  # catalogue + 3 demo accounts, no fabricated progress
pnpm dev                      # client on :5173, API on :4000
```

Open the client, then sign in with one of the seeded accounts (the sign-in screen has
one-click buttons for the first two):

| Account | Role | Password |
| --- | --- | --- |
| `alex@learnly.dev` | student | `LearnlyDemo2026!` |
| `maya@learnly.dev` | mentor | `LearnlyDemo2026!` |
| `admin@learnly.dev` | admin | `LearnlyDemo2026!` |

These are local development fixtures with a published password, created only by
`pnpm db:seed`. They are not secrets and must never be seeded in production.

### Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Vite client and `tsx watch` API together |
| `pnpm dev:client` / `pnpm dev:server` | Either half on its own |
| `pnpm build` | Production client build into `dist/` |
| `pnpm start` | Runs the API; serves `dist/` too when it exists |
| `pnpm typecheck` | `tsc` over the client and the server |
| `pnpm test` | Vitest (API integration tests) |
| `pnpm db:migrate` / `db:deploy` / `db:seed` / `db:studio` | Prisma workflows |

---

## Environment variables

Every variable is validated at boot by `server/src/config/env.ts`; the process refuses to
start with a clear message rather than running half-configured. Full annotated list in
[.env.example](.env.example).

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | — | `file:./dev.db` for SQLite; a `postgresql://` URL in production |
| `SESSION_SECRET` | yes | — | **At least 32 characters.** Salts the SHA-256 session-token digests and IP hashes |
| `PORT` | no | `4000` | API port |
| `CLIENT_ORIGIN` | no | `http://localhost:5173` | Allowed browser origin |
| `SESSION_TTL_DAYS` | no | `30` | Session lifetime |
| `COOKIE_SECURE` | no | `false` | Set `true` behind HTTPS |
| `LOG_LEVEL` | no | `info` | pino level |
| `AI_PROVIDER` | no | `demo` | `anthropic` \| `openai` \| `openai-compatible` \| `demo` |
| `AI_API_KEY` | for live AI | — | Without it the Mentor stays in demo mode |
| `AI_MODEL` | no | per provider | Anthropic defaults to `claude-sonnet-5-5` |
| `AI_BASE_URL` | for `openai-compatible` | — | Any OpenAI-shaped endpoint |
| `AI_MAX_OUTPUT_TOKENS` | no | `1600` | Per reply |
| `AI_REQUESTS_PER_HOUR` | no | `60` | Per-process Mentor rate limit |
| `CODE_RUNNER_URL` | no | — | External sandbox; without it code answers are stored for review, never executed |
| `CODE_RUNNER_TOKEN` | no | — | Bearer token for that sandbox |

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

---

## Database

### Schema

`prisma/schema.prisma` defines 30 models covering identity and sessions, courses and
lesson progress, AI conversations and messages, the Mentor question bank, assessments
and graded attempts, skills and skill evidence, roadmaps, projects, discussions,
study missions, notifications and an audit log.

The schema is **provider-portable**: it deliberately uses no Prisma enums, no scalar
lists and no `Json` columns, so the identical models run on SQLite and PostgreSQL.
Values that would be enums are `String` columns constrained in
`server/src/domain/constants.ts` and validated by Zod at the API boundary; values that
would be `Json` are JSON text read through `server/src/lib/jsonColumn.ts`.

### Migrations

```bash
pnpm db:migrate               # development: create + apply a migration
pnpm db:deploy                # production/CI: apply existing migrations only
pnpm db:seed                  # idempotent, safe to re-run
```

### Moving to PostgreSQL

1. In `prisma/schema.prisma`, change `provider = "sqlite"` to `provider = "postgresql"`.
2. Point `DATABASE_URL` at the server.
3. Delete `prisma/migrations/` and run `pnpm db:migrate --name init` to generate
   PostgreSQL migrations, or write them by hand if you must keep history.
4. `pnpm db:seed`.

No model changes are needed.

### What the seed does and does not create

Content lives in `prisma/seed-data/content.json`. The seed writes:

- **Reference data** — 10 skills and the 40-question Mentor bank. Real application data.
- **Demo content** — 9 learning paths, 33 lessons, 5 assessments, 15 questions. Every row
  carries `isDemoData: true` and the UI renders a "Demo data" badge on it.
- **Three demo accounts**, with **no progress whatsoever**.

It never seeds enrolments, lesson progress, attempts, scores, skill readings, streaks or
activity. A freshly seeded account shows the Command Center's onboarding state, and every
figure on that page is earned by real use.

---

## Architecture

```
src/                      React client
  pages/                  one module per nav destination
  components/             Shell, CommandPalette, Icons, MarkdownView, Visualizations
  context/AuthContext     session state, theme
  lib/api.ts              fetch wrapper + SSE reader
server/src/
  config/env.ts           Zod-validated environment
  routes/                 12 routers mounted under /api
  services/               aiProvider, analyticsService, codeRunner, auditService
  middleware/             auth, validate, rateLimit, errorHandler
  lib/                    prisma, crypto, logger, errors, jsonColumn
  domain/constants.ts     shared string unions
prisma/
  schema.prisma  migrations/  seed.ts  seed-data/content.json
```

### AI provider abstraction

`server/src/services/aiProvider.ts` is the only place that knows which model answers.
Anthropic, OpenAI and any OpenAI-compatible endpoint are supported; the front end always
talks to the same SSE endpoint, so changing provider is an environment change.

With no credentials configured the Mentor runs in **demo mode**: it serves a clearly
labelled sample transcript, persists it with `isDemo: true`, and the UI shows a banner and
a per-message "sample" badge. A demo reply is never presented as live model output.

### Assessment integrity

Grading happens server-side in `server/src/routes/arena.ts` inside a transaction. Answer
keys and explanations are never sent to the client before submission, submissions carry an
`idempotencyKey` with a unique constraint so a retry cannot double-score, and only verified
attempts write `confidence: 'assessed'` skill readings.

### Code execution

Learner code is never executed in the API process. `server/src/services/codeRunner.ts`
defines the boundary: with `CODE_RUNNER_URL` unset, code answers are recorded with status
`pending_review`; with it set, work is forwarded to that external sandbox.

### Skill Genome

Proficiency is the most recent *measurement*, never an accumulator. Completing a lesson
records study time but does not move a skill score. Assessed, estimated and self-reported
readings are stored and displayed separately, each with its evidence.

---

## Security

Passwords are bcrypt-hashed (cost 12). Sessions are opaque random tokens delivered in an
httpOnly, SameSite=Lax cookie and stored only as salted SHA-256 digests, so a database leak
does not yield usable sessions. Authorization is decided server-side on every request —
the client's idea of a role is never trusted. Requests are validated with Zod, which
replaces the request body rather than merging it. helmet sets security headers, rate limits
apply globally and more tightly to auth and AI routes, IP addresses are stored only as
salted digests, and unrecognised errors log in full but return a generic message.

## Tests

```bash
pnpm test
```

Vitest drives the Express app through supertest against the development database.
