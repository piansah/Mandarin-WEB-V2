# 🀄 Journey Learning (Mandarin Web V2)

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-v5-FF4154?logo=react-query)
![Vitest](https://img.shields.io/badge/Vitest-Unit_Tests-FCC72B?logo=vitest)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright)

A web-based e-learning platform for **learning Mandarin Chinese, one character a day**, aligned with the **HSK 3.0** curriculum. It combines spaced-repetition flashcards, structured modules, video & listening lessons, quizzes, writing and tone practice, and progress tracking. The interface is in Indonesian.

🔗 **Live demo:** https://mandarin-journey.vercel.app

> Built and maintained by a solo developer.

---

## ✨ Features

### Dashboard & Learning Experience
- **Today's Session (`Sesi hari ini`)** — 6 core daily cards (*Modul*, *Flashcard*, *Kalimat*, *Membaca*, *Mendengarkan*, *Belajar lewat video*) presented in a desktop grid and a physics-based mobile **Peek Carousel** (`SnapCarousel`) with pill indicators and active card glow.
- **Learning Path (`/dashboard/path`)** — structured linear progression across levels and study milestones.
- **Structured Modules (`/dashboard/modul`)** — levels, multi-part lessons, tags, bookmarks, and per-module quizzes.
- **Flashcards with Spaced Repetition (SM-2)** — four ratings (*Lupa* / *Sulit* / *Ingat* / *Mudah*), due-card batching, and Fast Review (`/dashboard/review`, `/dashboard/review/fast`).
- **Cumulative Sentences / Estafet (`/dashboard/estafet`)** — paragraph reading, quizzes, and speaking practice tied to cumulative vocabulary decks (`/dashboard/flashcard/cumulative/[key]`).
- **Listening Practice (`/dashboard/latihan-mendengar`)** — character-voiced listening dialogues with unlock progression (`/api/listening/sets`).
- **Video Lessons (`/dashboard/video`)** — Mandarin video lessons with synchronized multi-line transcripts, pinyin, and Indonesian translation.
- **Stories (`/dashboard/cerita`)** — paragraph-based reading sets with progress tracking and reading quizzes.
- **Grammar (`/dashboard/grammar`)** — grammar patterns with interactive exercises.
- **HSK Exam Simulation & Placement Test** — `/dashboard/simulasi-hsk` and `/dashboard/placement` for unlocking starting tiers.
- **Personal Decks & Favorites** — create custom themes, decks, and cards (`/dashboard/personal-cards`), plus saved vocabulary (`/dashboard/favorit`).

### Practice & Study Tools
- **Hanzi Writing (`/dashboard/tulis-hanzi`)** & stroke practice powered by `hanzi-writer`, with custom printable PDF worksheet generation (`jsPDF`).
- **Hanzi Map (`/dashboard/peta-hanzi`)**, **Kangxi Radicals (`/dashboard/radikal`)**, and **Hanzi-to-Pinyin Converter (`/dashboard/teks-pinyin`)**.
- **Tone & Pronunciation Practice (`/dashboard/practice/nada`, `/dashboard/practice/tulis`, `/dashboard/practice/quiz`)** using Web Speech recognition and Mandarin neural Text-to-Speech.
- **Mandarin Neural TTS (`/api/tts`)** — server-side synthesis via `node-edge-tts` (`8` `zh-CN` neural voices) with Supabase Storage caching (`tts` bucket for curated texts up to 300 chars) and Web Audio / browser TTS fallback.
- **OCR Scanner** — extract Chinese text from images using `tesseract.js`.
- **Mini-Games (`/dashboard/games`)** — *Ular Tebak Hanzi* (Snake), *Cocokkan Hanzi* (Match), and *Flashcard Speedrun*. *(Currently hidden from the main dashboard cards while awaiting the overhaul in `docs/plans/minigames-update-plan.md`, though still reachable via header search and `/dashboard/games`.)*

### Motivation, Tracking & Platform
- Daily **streaks** (`claim_daily_streak_celebration` RPC), active study time tracking, synced **XP** (`sync_user_stats_xp`), statistics dashboard (`/dashboard/statistik`), profile badges & tiers, and customizable Hanzi display fonts.
- **Installable PWA** with a service worker (`public/sw.js`; navigation is intentionally not cached to avoid stale auth redirects).
- **Admin Panel (`/dashboard/admin`)** — server-gated via `requireAdmin()`, featuring analytics, bug reports (`/dashboard/admin/bug-reports`), user/role management, developer mode toggle (`/api/developer-mode`), synchronized video + transcript editor (`/dashboard/admin/video`), and CRUD pages for content tables.
- **Error boundaries (`error.tsx`)** per section, isolating failures cleanly.

---

## 🧠 How the SRS Works

The scheduler is a customized **SM-2**. Ratings map to quality `0` (*Lupa*), `3` (*Sulit*), `4` (*Ingat*), and `5` (*Mudah*). The ease factor starts at `2.5`, never drops below `1.3`, and intervals are capped at `365` days.

| Review # (consecutive correct) | Sulit (3) | Ingat (4) | Mudah (5) |
|---|---|---|---|
| 1st | 1 day | 1 day | 1 day |
| 2nd | 3 days | 6 days | 8 days |
| 3rd and later | `interval × 1.2` | `interval × EF` | `interval × EF × 1.3` |

- **Lupa (`0`)** resets the card to `1` day and `0` repetitions; the ease factor is left unchanged.
- The ease factor is updated from the rating *before* the next interval is computed.
- Card mastery & due dates use the user's local timezone (`toLocalDateStr`) so late-night reviews do not shift dates early.

The core logic lives in `src/lib/srs.ts` and is covered by unit tests in `src/test/srs.test.ts`.

---

## 🚀 Architecture & Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js `16.3` (App Router) + React `19.2` + React Server Components |
| Language | TypeScript `5` |
| Styling / UI | Tailwind CSS `4`, shadcn / `@base-ui/react`, Framer Motion `13`, Lucide Icons, Recharts, Sonner |
| Data fetching & cache | TanStack Query v5 |
| Backend / DB | Supabase (PostgreSQL, Google OAuth Auth, Storage, Row Level Security, Edge Functions) |
| Speech / OCR / Writing / PDF | `node-edge-tts`, Web Speech API, `tesseract.js`, `hanzi-writer`, `jspdf` |
| Testing | Vitest `3` (unit/component), Playwright (E2E) |
| CI / Hosting | GitHub Actions, Vercel |

Highlights:
- **Server-first rendering & caching** — Server Components load read-heavy layouts, paired with TanStack Query caching for snappy client navigation.
- **End-to-end types** — `src/lib/database.types.ts` is generated from the Supabase schema (`npm run supabase:types`).
- **Request proxy (`src/proxy.ts`)** — refreshes the Supabase session via `getUser()`, tolerates transient auth outages on `/dashboard`, redirects unauthenticated visitors to `/login`, and routes first-time users (`has_seen_onboarding = false`) to `/dashboard/placement`.
- **Edge Function** `supabase/functions/get-user-stats` aggregates per-user statistics server-side.

---

## 🔐 Security Model

- **Authentication:** Supabase Auth (Google OAuth). The OAuth callback sanitizes redirects to same-origin paths.
- **Roles:** `superadmin` > `admin` > `user`, stored in `user_profile.role`. The database is the single source of truth; no admin emails are hardcoded in the client.
- **Server-gated Admin Area:** `src/app/dashboard/admin/layout.tsx` calls `await requireAdmin()` on the server before sending HTML, redirecting non-admins away from `/dashboard/admin`.
- **Admin RPCs & Role Guard:** `SECURITY DEFINER` RPCs check the caller's role internally with `EXECUTE` revoked from `anon`/`PUBLIC`, and a trigger on `user_profile` blocks `role` updates from non-superadmins.
- **Row Level Security:** content tables require `is_admin()` for writes, while `user_profile` policies use `current_user_profile_role()` (`SECURITY DEFINER`) to avoid recursive RLS lookups.
- **Server API Routes:** TTS synthesis (`/api/tts`), admin module/level APIs, developer mode toggle, and listening endpoints validate payloads/roles server-side without exposing secrets to the browser.

> Client-side role helpers in `src/lib/auth-roles.ts` only toggle UI visibility. Actual authorization lives in server checks, RLS policies, RPC role guards, and DB triggers.

---

## 🗂️ Project Structure

```
src/
├── app/
│   ├── api/                        # Route Handlers: tts, teks-pinyin, listening, video/search, developer-mode, admin
│   ├── auth/callback/              # OAuth callback
│   ├── login/  privacy/  terms/  test-login/
│   └── dashboard/
│       ├── admin/                  # Server-gated admin panel: analytics, bug-reports, database/*, video, users, settings
│       ├── flashcard/  review/     # SRS decks, cumulative sentences, speaking, fast review
│       ├── modul/  grammar/  cerita/
│       ├── latihan-mendengar/      # Listening practice sets & sessions
│       ├── video/                  # Video lessons & synchronized transcripts
│       ├── path/  estafet/         # Learning path & cumulative sentences hub
│       ├── peta-hanzi/  tulis-hanzi/  radikal/  teks-pinyin/
│       ├── practice/  quiz/        # Flashcard, grammar, tone (nada), writing, and quiz sessions
│       ├── placement/  simulasi-hsk/
│       ├── games/                  # snake, match, speedrun (hidden from main dashboard cards)
│       ├── personal-cards/  favorit/
│       └── statistik/  profile/  settings/
├── components/
│   ├── ui/                         # Base UI primitives (button, card, snap-carousel, ...)
│   ├── games/                      # Game boards (snake-board, match-board, speedrun-board)
│   └── ...                         # Dashboard header, flashcard session, video admin/player, OCR scanner
├── hooks/                          # use-supabase, use-pwa-install, use-service-worker, use-mobile
├── lib/                            # srs, modul, dashboard-stats, tts, video-lessons, personal-decks, auth-roles, ...
├── proxy.ts                        # Session refresh and onboarding/auth route protection
└── test/                           # Vitest unit/component test suites

e2e/                                # Playwright specs (testDir in playwright.config.ts)
docs/plans/                         # Architecture & feature roadmaps (see Planned Work below)
supabase/
├── migrations/                     # SQL migrations (timestamped incremental schema changes)
└── functions/get-user-stats/       # Edge Function
migrations/                         # Legacy/manual root SQL scripts (not pushed by Supabase CLI)
public/                             # PWA manifest, service worker, badges, character portraits, dashboard artwork
```

---

## 🏁 Getting Started

### Prerequisites
- Node.js 20+
- A Supabase project
- Supabase CLI (optional, for generating types and pushing migrations)

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Create .env.local (see below)

# 3. Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

Create `.env.local` in the project root:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>

# Optional / server-only (used by /api/tts Storage cache, /api/listening, and admin API routes)
# SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>

# Optional: enables /test-login for E2E tests. Never enable in production.
# NEXT_PUBLIC_TEST_MODE=true
```

Never commit `.env*` files. If a key was ever exposed, rotate it in the Supabase dashboard.

### Scripts

```bash
npm run dev               # Local development server
npm run build             # Production build
npm run start             # Start production server
npm run lint              # ESLint
npm run test              # Unit tests (Vitest)
npm run test:ui           # Vitest UI
npm run test:coverage     # Coverage report
npm run test:e2e          # End-to-end tests (Playwright)
npm run analyze           # Bundle analysis (@next/bundle-analyzer)
npm run supabase:types    # Regenerate src/lib/database.types.ts from Supabase schema
npm run db:pull           # Pull remote schema changes into supabase/migrations/
npm run db:new            # Create a new migration file
npm run db:diff           # Diff local vs remote schema
npm run db:push           # Push local migrations in supabase/migrations/ to Supabase
```

---

## 🗄️ Database Notes

- Incremental schema changes live in `supabase/migrations/` (SM-2 columns, role hardening, study time tracking, daily streak celebration, expanded module quiz types, video lessons, listening practice, XP sync).
- **Base tables were originally created through the Supabase dashboard**, so `supabase/migrations/` alone cannot rebuild the database from scratch. To clone into a new project, dump the live schema first:

  ```bash
  supabase link --project-ref <project-ref>
  supabase db dump -f schema.sql
  ```

- **Migration source of truth:** `supabase db push` only applies `supabase/migrations/`. Files in root `migrations/` are legacy/manual SQL scripts; verify against live DB history before applying them.

---

## ✅ Testing & CI

- **Unit & Component Tests (`src/test/`, Vitest)** — covers SRS (`srs.test.ts`), mastery/saved counting (`count-saved.test.ts`), dashboard stats (`dashboard-stats.test.ts`, `stats-library.test.ts`), profile badges (`user-profile.test.ts`), Hanzi map (`hanzi-map.test.ts`), video lessons (`video-lessons.test.ts`), and mobile carousel (`snap-carousel.test.tsx`). Run with `npm run test`.
- **E2E Tests (`e2e/`, Playwright)** — configured in `playwright.config.ts` (`baseURL: http://localhost:3000`, `NEXT_PUBLIC_TEST_MODE=true`) for home smoke test (`home.spec.ts`) and admin CRUD (`admin-crud.spec.ts`). Run with `npm run test:e2e`.
- **CI (`.github/workflows/ci.yml` & `playwright.yml`)** — runs ESLint, `tsc --noEmit`, Vitest, and Playwright on pushes/PRs to `main`/`master`. Database migration push in `ci.yml` is manual-only (`workflow_dispatch`, dry-run by default).

---

## 🛣️ Planned Work & Roadmap (`docs/plans/`)

Detailed future plans are maintained in `docs/plans/`:
- [Notification & Dev News Plan](./docs/plans/notification-forum-devnews-plan.md) — 2-tab header notification dropdown, badge celebration modal with victory SFX, and developer announcements
- [Forum Diskusi Plan](./docs/plans/forum-plan.md) — community discussion threads (`/dashboard/forum`), moderation & RLS, integrated with notification Tab 2
- [Mini Games Update Plan](./docs/plans/minigames-update-plan.md) — account-synced stage progress, fair XP rules, TTS pronunciation & mobile swipe controls, Game Hub redesign, and dashboard re-entry
- [Hybrid Supabase + Cloudflare R2 Plan](./docs/plans/hybrid-supabase-r2-migration-plan.md) — future storage split (Supabase for auth/DB/RLS, R2 Free Tier for audio, images, videos, and files)

Additional engineering items:
- [ ] Request/form validation (Zod) and DB `CHECK` constraints for admin-edited content
- [ ] Optimize oversized static assets in `public/` (PNG/JPEG → WebP)
- [ ] Guest/demo mode for first-time visitors
- [ ] Export the full base schema into `supabase/migrations/` for clean one-command reproducibility

---

*Last updated: December 2026*
