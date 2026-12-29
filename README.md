# Lumen: a personal AI learning platform (Hebrew-first)

Lumen is a full-stack learning platform. It combines a personal study coach, an AI tutor, spaced-repetition flashcards, adaptive practice, an exam simulator with mistake analysis, a research center, SAT and mental-math academies, a learning-methods engine and gamification. The interface is Hebrew with full RTL, and every view works on both desktop and mobile.

**Design principle:** the intelligence core works without any AI provider. That core is the planner, spaced repetition, mastery model, adaptive difficulty, insights, grading and coach answers. All of it is deterministic, tested and grounded in the data stored for each student. Claude adds tutoring, content generation and web research on top. When AI isn't configured, those features show a clear "not configured" state. They never return fake output.

---

## Quick start

```bash
cp .env.example .env.local          # then edit DATABASE_URL (and optionally ANTHROPIC_API_KEY)
npm install
npm run db:migrate                  # applies drizzle/*.sql
npm run dev                         # http://localhost:3000
```

Requirements: Node 20+ and PostgreSQL 14+ (local, Supabase, Neon or Vercel Postgres).

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `DATABASE_PREPARE` | no | Set to `false` for PgBouncer or the Supabase transaction pooler (port 6543) |
| `GEMINI_API_KEYS`, `GROQ_API_KEYS`, `OPENROUTER_API_KEYS`, `ANTHROPIC_API_KEY` | no | AI provider keys (comma-separated for several). Server-side only. See *Multi-provider AI router* |
| `AI_PROVIDER_ORDER` | no | Primary and fallback providers, e.g. `gemini,groq,openrouter,anthropic` |
| `ADMIN_EMAILS` | no | Who may open `/admin/ai` (empty = nobody) |
| `AI_MODEL` | no | Legacy: pins one Anthropic model for every tier |
| `AI_DAILY_REQUEST_LIMIT` | no | Per-user cap on AI requests per 24 hours (default 150) |
| `AI_WEB_SEARCH` | no | Set to `false` to disable web search in the Research Center (lessons are then clearly labeled as not web-researched) |

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:generate` | Generate a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm test` | Unit tests for the domain logic (Vitest) |
| `npm run typecheck`, `npm run lint` | Type checking and linting |

---

## Deploying to Vercel

1. Create a Postgres database (Supabase, Neon or Vercel Postgres).
2. Import the repo into Vercel and set the environment variables above (at least `DATABASE_URL`).
   - Optional: `GOOGLE_CLIENT_ID` adds "save to Google Drive" when handing in notebook pages. In Google Cloud: enable the Drive API, set up the consent screen with the `drive.file` scope, and create an OAuth client ID of type *Web application* with the site's address under *Authorized JavaScript origins*. Without it, pages are handed in by download or the phone's share menu. (Google doesn't let outside apps turn in work for assignments made in Classroom itself, so the last tap is always there.)
3. Deploy. `npm run build` applies pending migrations automatically when `DATABASE_URL` is set, so no manual migration step is needed. Without `DATABASE_URL` the build still succeeds and skips migrations.
4. Open `/api/health` on the deployment. It reports whether `DATABASE_URL` is set, whether the database is reachable and whether migrations were applied, without revealing secrets.

**Supabase tips:** use the connection string from *Connect → Transaction pooler* (port 6543) and set `DATABASE_PREPARE=false`. The direct connection (port 5432) is IPv6-only on some plans and can fail from Vercel.
4. Research requests can take 1–3 minutes. The research page sets `maxDuration = 300` and the chat route also allows 300 s, so you need a Vercel plan that allows functions of that length. On shorter limits, research may time out; the UI then reports the error.

Security headers (HSTS, nosniff, frame-deny, referrer and permissions policies) are set in `next.config.ts`.

---

## Architecture

```
src/
  app/                 Next.js App Router (RSC pages; server actions for mutations)
    (auth)/            login / register
    (app)/             authenticated app (shell, sidebar, mobile nav)
    api/chat           streaming tutor / coach / Feynman endpoint
    api/export         JSON export of all user data
    onboarding/        skippable first-run wizard
  db/schema.ts         Drizzle schema (single source of truth) → drizzle/*.sql
  lib/domain/          PURE, unit-tested logic:
    srs.ts               SM-2-family scheduler with learning steps
    mastery.ts           understanding, forgetting curve, cognitive levels, teaching ladder, adaptive difficulty
    planner.ts           explainable daily plan within the time budget (+1-3-5 sizing)
    methods.ts           learning-methods engine (subject profiles + measured effectiveness)
    gamification.ts      XP rules, levels, streak with grace day, achievements, weekly challenges
    grading.ts           auto-grading + mistake-type heuristics
    insights.ts          data-grounded insights
    blurting.ts          key-term recall comparison
  server/
    auth.ts            bcrypt passwords, random session tokens (SHA-256 in DB), httpOnly cookies
    action.ts          authedAction(): auth + zod validation + uniform errors
    ownership.ts       ownership assertions for referenced ids
    ai/                provider-neutral interface + Anthropic implementation, errors, usage limits, prompts
    services/          plan, stats, analytics, coach, quiz, mastery, xp, notifications, generation
    actions/           server actions per feature
  components/          UI kit (ui/), shell, feature components
  content/             original SAT-style question bank and math-trick academy content
  i18n/                he.ts (source of truth), en.ts (partial), helpers
```

### Data isolation

Every user-owned table has `user_id` with `ON DELETE CASCADE`. Every query in `src/server/**` filters by the authenticated user's id, which is always taken from the session and never from client input. Referenced ids (topic, subject, exam, folder) are checked with `ownership.ts` before writing. This is verified end to end: another user's report, quiz attempt and library URLs all render "not found".

If you deploy on Supabase and also expose the database to clients, add RLS policies (`user_id = auth.uid()`). The app itself connects as a single server role and does not use client-side database access.

### AI layer

- `server/ai/types.ts` defines a provider-neutral `AIProvider` interface (`complete`, `stream`, `structured`, `research`). To swap providers, write another implementation and point `server/ai/index.ts` at it.
- The Anthropic implementation uses the official SDK with streaming, structured JSON output validated by zod, adaptive thinking (the model default) and server-side refusal fallbacks.
- Errors are mapped to typed codes: not configured, invalid key, rate limited, usage limit, timeout, network, unavailable, invalid response, refused, too large. Each has a Hebrew user message.
- Usage is recorded per user, and a daily cap protects the API budget.
- **Research Center:** sources come only from actual web search/fetch tool results and citations. Video links the model proposes are dropped unless they appeared in real search results or were supplied by the student. Uncertain claims are stored and shown separately.

### Multi-provider AI router

`src/server/ai/router/` routes every AI call (tutor, coach, generation, grading, research) across **Gemini, Groq, OpenRouter and Anthropic**. It implements the same `AIProvider` interface the app already used, so no feature code changed.

- **Order:** `AI_PROVIDER_ORDER` sets the primary and fallback providers; admins can reorder or disable providers at `/admin/ai`.
- **Failover by error type:**

  | Error | What the router does |
  |---|---|
  | 429 rate limit | Cools the key down (honors `Retry-After` / Google `RetryInfo`) and tries the next key, then the next provider |
  | Daily quota / credits | Long cool-down for that key |
  | 401/403, or Google's 400 `API_KEY_INVALID` | Disables the key until reset |
  | 5xx / 503 / network | Retried with exponential backoff and full jitter (2 retries), then fails over |
  | Model unavailable (404 / decommissioned) | Tries the tier's next model |
  | Invalid JSON output | Next provider |
  | Safety refusal or 400 bad request | Stops: never sent elsewhere |

- **No endless switching:** a hard cap on attempts per request (`maxAttempts` 8), a deadline, and each key/model is tried at most `1 + maxTransientRetries` times. Requests are sequential, never fanned out to several providers at once.
- **Streaming:** if a stream fails before any text reached the user, the router fails over; after text was sent it stops instead of splicing two answers.
- **Model by complexity:** `small` / `medium` / `large` tiers chosen from effort, length, attachments and operation (research → large). Each provider has a model list per tier (env-overridable).
- **Capabilities:** attachments (images/PDF) and web research only go to providers that support them (research: Anthropic web search or Gemini Google-Search grounding; sources come only from tool/grounding metadata).
- **Usage & quotas:** every call is logged to `ai_provider_events` (provider, key fingerprint, model, tier, result, latency, tokens: no prompt, no user id) and as a JSON log line. Optional `<P>_DAILY_LIMIT_PER_KEY` makes the router stop using a key before the provider refuses it.
- **Keys:** read only from server env vars; shown only as non-reversible fingerprints (`gemini#1:a3f9c1`); sent only in headers (Gemini uses `x-goog-api-key`, not the URL).
- **Adding a provider:** implement `ProviderAdapter` (see `gemini.ts`; any OpenAI-compatible API can reuse `openAICompatAdapter`) and register it in `router/config.ts`.
- **Multiple keys:** use them for separate projects or billing accounts. Spreading traffic over several free accounts to get around a provider's limits can break its terms; the router fails over on errors, it doesn't round-robin to multiply free quota.
- **Tests:** `tests/router.test.ts` covers the decision logic; `tests/providers.integration.test.ts` runs the real adapters over HTTP against a local mock of the three APIs.

### Honesty notes (by design)

- **SAT:** the question bank is original SAT-style content written for Lumen. It is not official College Board material, and the UI says so.
- **Math tricks:** these explain well-known mental-math techniques of the kind featured in short "math hack" video series. Specific "Math Hack Monday" episodes could not be verified, so no trick claims to come from that series, and `sourceUrl` stays `null` until an episode is verified (see `src/content/tricks.ts`).
- **Scroll to Learn:** a web app cannot detect TikTok or draw over other apps. The web version gives reminders while Lumen is open, offers optional browser notifications and quick learning breaks, and lets students track scroll time themselves. Native paths are documented in [`docs/SCROLY_NATIVE.md`](docs/SCROLY_NATIVE.md).
- **Open questions without AI** are self-graded by the student, and the UI explains why.

---

## Feature map

| Area | Route | Notes |
|---|---|---|
| Onboarding | `/onboarding` | Skippable; builds an initial plan |
| Dashboard | `/dashboard` | Real stats, plan, exams, reviews, weak topics, timer, tasks, achievements |
| Coach | `/coach` | Explained plan, 1-3-5 view, seven data-grounded coach answers, priority ranking, change-of-approach, AI chat |
| Tutor | `/tutor` | Six modes (guided/quick/detailed/step-by-step/practice/exam), attachments, history, save to library |
| Subjects | `/subjects` | Mastery, cognitive level, retention and recommended method per topic |
| Schedule | `/schedule` | Week calendar, timetable, exams with topics, tasks (1-3-5) |
| Flashcards | `/flashcards` | Manual, AI, from material; spaced-repetition review with interval previews |
| Practice | `/practice` | AI / from-cards / manual quizzes, adaptive mode, exam simulator, mistake analysis, follow-up test |
| Methods | `/methods` | Blurting, Feynman (AI or checklist), Cornell, active recall; per-method effectiveness |
| Library | `/library` | Folders, search, notes, Cornell, videos, links, document import, AI summary/cards/quiz |
| Research | `/research` | Web research → lesson, sources, flashcards, quiz |
| SAT | `/sat` | 8 domains, personal plan, domain practice, timed module simulation |
| Tricks | `/tricks` | 10 tricks with proofs, when (not) to use, mistakes, 3-level practice |
| Scroll to Learn | `/scroly` | Reminders, learning breaks, learning vs. scrolling, quiet hours |
| Analytics | `/analytics` | Daily/weekly time, accuracy, scores, retention, mistake trends, readiness, mastery |
| Achievements | `/achievements` | XP, levels, achievements, weekly challenges |
| Settings | `/settings` | Profile, theme, availability, notifications, export, account deletion |

## Known limitations / next steps

- English UI is partial: navigation and shared vocabulary are translated, while page copy is still Hebrew-only. Moving page strings into `src/i18n` is the next step.
- Login rate limiting is in memory, per instance. For multi-instance production, back it with Redis (for example Upstash).
- Uploaded files are processed (text extracted or summarized) but not stored as binaries. Add object storage (for example Supabase Storage) to keep originals.
- Browser notifications fire only while the app is open. True background push needs a service worker plus a Web Push backend.
- Native Android/iOS Scroly integrations are designed but not implemented.
