# 🀄 Journey Learning (Mandarin Web V2)

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-v5-FF4154?logo=react-query)
![Vitest](https://img.shields.io/badge/Vitest-Unit_Tests-FCC72B?logo=vitest)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright)

A 100% free web-based e-learning platform for **learning Mandarin Chinese, one character a day**, organized across 6 study levels (HSK 1–6 vocabulary reference; independent project, not affiliated with CTI/HSK). Visitors can start right away in **Guest Mode** without an account, or sign in with Google to sync progress across devices. Includes **5,400 HSK 1–6 vocabulary words**, **4,999 Native & Common words**, **12,850 example sentences**, **9,684 Hanzi characters**, **53 structured modules**, **36 interactive stories**, and **14 video lessons**. The interface is in Indonesian.

🔗 **Live demo:** https://mandarin-journey.vercel.app

> Built and maintained by a solo developer.

---

## ✨ Features

### Dashboard & Learning Experience
- **Landing Page (`/`) & Guest Mode** — always-light entry page with direct `Mulai tanpa akun` guest access to `/dashboard`; guests can try up to 3 sessions per space (video catalog visible but locked) and are prompted to sign in when saving progress, unlocking full access, or posting to the community.
- **Beranda (`/dashboard`)** — *Sesi hari ini* (4 daily XP paths: *Modul, Kosakata, Kalimat, Mendengarkan*), due-card SRS review card, *Kabar terbaru* (up to 5 official developer updates), and *Ruang belajarmu* (6 learning spaces).
- **Learning Path (`/dashboard/path`)** — redesigned roadmap with spotlight active stage, SVG progress ring, 6-stage HSK stepper (`一`–`六`), 5-pillar breakdown (*Modul, Kosakata, Kalimat, Mendengarkan, Membaca*), and interactive syllabus.
- **Structured Modules (`/dashboard/modul`)** — 53 modules with levels, multi-part lessons, tags, bookmarks, and 400 per-module quiz questions.
- **Flashcards & Kosakata (`/dashboard/flashcard`, `/dashboard/review`)** — 5,400 HSK 1–6 words (270 decks) + 4,999 Native & Common compounds, customized SM-2 SRS (*Lupa* / *Sulit* / *Ingat* / *Mudah*), 4 practice modes per deck (*Flashcard, Quiz Deck, Latihan Nada, Tulis Hanzi*), Fast Review (`/dashboard/review/fast`), and cross-device score breakdown sync via `user_scores.meta`.
- **Cumulative Sentences / Estafet (`/dashboard/estafet`)** — 5,400 sentences (90 decks) with Sentence Cards, Sentence Quiz, and speaking practice (`/dashboard/flashcard/cumulative/[key]`).
- **Listening Practice (`/dashboard/latihan-mendengar`)** — character-voiced dialogues (5 sets, 50 questions) with playback speed control and independent pinyin/translation toggles (`/api/listening/sets`).
- **Video Lessons (`/dashboard/video`)** — 14 Mandarin video lessons (750 synchronized multi-line transcript segments with pinyin and Indonesian translation).
- **Interactive Stories (`/dashboard/cerita`, `/dashboard/cerita/[key]/baca`)** — 36 published stories (857 sentences), `StoryDetailSheet` (`?story=<slug>`), automatic vocabulary segmentation against `flashcard_cards`, tap-word lookup + TTS audio, favorites, reader reviews with helpful votes, and `+36 XP` reading completion with book-palette Forum share cards. *(Reading comprehension quizzes are planned separately in `docs/plans/03-quiz-membaca-plan.md`.)*
- **Placement Test (`/dashboard/placement`)** for unlocking starting tiers & **HSK Exam Simulation (`/dashboard/simulasi-hsk`, concept/coming soon)**.
- **Personal Decks & Favorites** — create custom themes, decks, and cards (`/dashboard/personal-cards`), plus saved vocabulary (`/dashboard/favorit`).

### Community, Notifications & Gamification
- **Forum Komunitas (`/dashboard/forum`, `/dashboard/forum/[threadId]`)** — 5 tabs (*Semua, Tanya & Diskusi, Pencapaian, Tips Belajar, Saran & Masukan*), 2-panel desktop split view, Threads-style nested replies with auto-mention, Edit/Delete for posts and replies, author *Gelar* pill via safe `get_forum_authors` RPC, soft-tinted share cards (exercise results, stories, badges, titles) with tappable badge preview modals, admin moderation (pin/lock/feedback status), and code-driven official updates (`src/lib/announcements.ts`).
- **2-Tab Notification Center (`NotificationBell`)** — header bell with unread badge, 2 tabs (*Pencapaian & Update* + *Forum*), `w-96` desktop popover and instant fullscreen mobile dialog, backed by `public.user_notifications` + Postgres triggers (likes, post replies, comment replies/mentions, *Jawaban Terbaik*, feedback status updates) and local read tracking for code-driven announcements.
- **Achievement Celebration & Progression** — **6 tiers (1 per HSK level)**: *Murid Baru* (HSK 1) → *Pelajar Aksara* (HSK 2) → *Perajut Kalimat* (HSK 3) → *Penutur Mahir* (HSK 4) → *Cendekia Hanzi* (HSK 5) → *Master Mandarin* (HSK 6), **36 transparent 2D badges** (6 per category, grouped cleanly as 1×6 on desktop and 3×2 on mobile), cardless dark-blur celebration modal (`AchievementCelebration`) with victory SFX, 1-click Forum share, and automatic notification recording.

### Practice & Study Tools
- **Hanzi Writing (`/dashboard/tulis-hanzi`)** & **2-Panel Deck Writing (`/dashboard/practice/tulis/[id]`)** — `hanzi-writer` canvas with light/dark-aware ink & Tianzige grid, step-by-step `StrokeOrderDisplay`, deck word jumper, SFX feedback, sticky footer, and direct link to pre-loaded printable PDF worksheets (`/dashboard/tulis-hanzi?deck=<id>` via `jsPDF`).
- **Hanzi Map (`/dashboard/peta-hanzi`)**, **Kangxi Radicals (`/dashboard/radikal`)**, and **Hanzi-to-Pinyin Converter (`/dashboard/teks-pinyin`)**.
- **Tone & Pronunciation Practice (`/dashboard/practice/nada/[id]`, `/dashboard/practice/quiz/[key]`)** — listening-first *Dengarkan* mode (default) & *Hanzi* mode, `Normal (0.9)` / `0.6×` playback speed, pitch contour SVG feedback, automatic tone sandhi notes (`不`, `一`, `3+3`), interactive 4-tone reference strip locked to Wang Yue (`zh-CN-XiaoxiaoNeural`), answer SFX, keyboard shortcuts (`1–4`, `R`, `Space`), and sticky footer navigation.
- **Mandarin Neural TTS (`/api/tts`)** — server-side synthesis via `node-edge-tts` (`8` `zh-CN` neural voices) with Supabase Storage caching (`tts` bucket for curated texts up to 300 chars) and Web Audio / browser TTS fallback.
- **OCR Scanner** — extract Chinese text from images using `tesseract.js`.
- **Mini-Games (`/dashboard/games`)** — *Ular Tebak Hanzi* (Snake), *Cocokkan Hanzi* (Match), and *Flashcard Speedrun*. *(Currently hidden from the main dashboard cards while awaiting the overhaul in `docs/plans/01-minigames-update-plan.md`, though still reachable via header search and `/dashboard/games`.)*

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
| Framework | Next.js `16.5` (App Router) + React `19.2` |
| Language | TypeScript `5` |
| Styling / UI | Tailwind CSS `4`, shadcn / `@base-ui/react`, Framer Motion `13`, Lucide Icons, Recharts, Sonner |
| Data fetching & cache | TanStack Query v5 |
| Backend / DB | Supabase (PostgreSQL, Google OAuth Auth, Storage, Row Level Security, Edge Functions) |
| Speech / OCR / Writing / PDF | `node-edge-tts`, Web Speech API, `tesseract.js`, `hanzi-writer`, `jspdf` |
| Testing | Vitest `3` (unit/component), Playwright (E2E) |
| CI / Hosting | GitHub Actions, Vercel |

Highlights:
- **Hybrid rendering & caching** — App Router shells, route handlers, and auth proxy run on the server, while interactive learning pages (`54/77` routes) render client-side with TanStack Query caching for snappy navigation.
- **End-to-end types** — `src/lib/database.types.ts` is generated from the Supabase schema (`npm run supabase:types`).
- **Request proxy (`src/proxy.ts`)** — refreshes the Supabase session via `getUser()`, allows unauthenticated guest access to `/` and `/dashboard`, tolerates transient auth outages on `/dashboard`, redirects signed-in visitors from `/` to `/dashboard` (or `/dashboard/placement` when `has_seen_onboarding = false`).
- **Edge Function** `supabase/functions/get-user-stats` aggregates per-user statistics server-side.

---

## 🔐 Security Model

- **Authentication:** Supabase Auth (Google OAuth). The OAuth callback sanitizes redirects to same-origin paths.
- **Roles:** `superadmin` > `admin` > `user`, stored in `user_profile.role`. The database is the single source of truth; no admin emails are hardcoded in the client.
- **Server-gated Admin Area:** `src/app/dashboard/admin/layout.tsx` calls `await requireAdmin()` on the server before sending HTML, redirecting non-admins away from `/dashboard/admin`.
- **Admin RPCs & Role Guard:** `SECURITY DEFINER` RPCs check the caller's role internally with `EXECUTE` revoked from `anon`/`PUBLIC`, and a trigger on `user_profile` blocks `role` updates from non-superadmins.
- **Row Level Security & Safe RPCs:** content tables require `is_admin()` for writes; `user_profile` policies use `current_user_profile_role()` (`SECURITY DEFINER`) to avoid recursive RLS lookups; Forum author metadata is exposed via `get_forum_authors(uuid[])` (never leaking emails); `user_notifications` restricts client inserts to own achievements, locks columns other than `is_read` via update guard trigger, and creates Forum notifications via `SECURITY DEFINER` triggers with `EXECUTE` revoked from `public`/`anon`/`authenticated`.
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
│       ├── modul/  cerita/  forum/ # Structured modules, interactive stories, community forum
│       ├── latihan-mendengar/      # Listening practice sets & sessions
│       ├── video/                  # Video lessons & synchronized transcripts
│       ├── path/  estafet/         # Learning path & cumulative sentences hub
│       ├── peta-hanzi/  tulis-hanzi/  radikal/  teks-pinyin/
│       ├── practice/  quiz/        # Flashcard, tone (nada), writing, and quiz sessions
│       ├── placement/  simulasi-hsk/
│       ├── games/                  # snake, match, speedrun (hidden from main dashboard cards)
│       ├── personal-cards/  favorit/
│       └── statistik/  profile/  settings/
├── components/
│   ├── ui/                         # Base UI primitives (button, card, snap-carousel, ...)
│   ├── forum/                      # Forum feed, thread detail, session snapshot & announcement panels
│   ├── landing/                    # Landing page sections (hero-section, value-props)
│   ├── games/                      # Game boards (snake-board, match-board, speedrun-board)
│   └── ...                         # Dashboard header, notification-bell, achievement-celebration, flashcard session, OCR
├── hooks/                          # use-supabase, use-pwa-install, use-service-worker, use-mobile
├── lib/                            # srs, forum, notifications, announcements, modul, dashboard-stats, tts, user-scores, ...
├── proxy.ts                        # Session refresh and onboarding/auth route protection
└── test/                           # Vitest unit/component test suites

e2e/                                # Playwright specs (testDir in playwright.config.ts)
docs/plans/                         # Active & archived feature roadmaps (see Roadmap below)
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

- Incremental schema changes live in `supabase/migrations/` (SM-2 columns, role hardening, study time tracking, daily streak celebration, expanded module quiz types, video lessons, listening practice, XP sync, interactive stories, Forum Komunitas + `get_forum_authors` RPC, and `user_notifications` + Forum notification triggers).
- **Base tables were originally created through the Supabase dashboard**, so `supabase/migrations/` alone cannot rebuild the database from scratch. To clone into a new project, dump the live schema first:

  ```bash
  supabase link --project-ref <project-ref>
  supabase db dump -f schema.sql
  ```

- **Migration source of truth:** `supabase db push` only applies `supabase/migrations/`. Files in root `migrations/` are legacy/manual SQL scripts; verify against live DB history before applying them.

---

## ✅ Testing & CI

- **Unit & Component Tests (`src/test/`, Vitest)** — 19 suites (218 tests) covering SRS (`srs.test.ts`), guest access limits (`guest-access.test.ts`), learning path (`path.test.ts`), security helpers & module status (`security-and-modul.test.ts`), mastery/saved counting (`count-saved.test.ts`), dashboard stats (`dashboard-stats.test.ts`, `stats-library.test.ts`), profile badges (`user-profile.test.ts`), achievement unlocks (`achievement-unlock.test.ts`), result SFX (`result-sfx.test.ts`), user scores meta (`user-scores.test.ts`), Forum (`forum.test.ts`), notifications (`notifications.test.ts`), Hanzi map (`hanzi-map.test.ts`), video lessons (`video-lessons.test.ts`), and mobile carousel (`snap-carousel.test.tsx`). Run with `npm run test`.
- **E2E Tests (`e2e/`, Playwright)** — configured in `playwright.config.ts` (`baseURL: http://localhost:3000`, `NEXT_PUBLIC_TEST_MODE=true`) for home smoke test (`home.spec.ts`) and admin CRUD (`admin-crud.spec.ts`). Run with `npm run test:e2e`.
- **CI (`.github/workflows/ci.yml` & `playwright.yml`)** — runs ESLint, `tsc --noEmit`, Vitest, and Playwright on pushes/PRs to `main`/`master`. Database migration push in `ci.yml` is manual-only (`workflow_dispatch`, dry-run by default).

---

## 🛣️ Planned Work & Roadmap (`docs/plans/`)

Active plans in `docs/plans/`:
- [Mini Games Update Plan](./docs/plans/01-minigames-update-plan.md) — account-synced stage progress, fair XP rules, TTS pronunciation & mobile swipe controls, Game Hub redesign, and dashboard re-entry
- [Hybrid Supabase + Cloudflare R2 Plan](./docs/plans/02-hybrid-supabase-r2-migration-plan.md) — future storage split (Supabase for auth/DB/RLS, R2 Free Tier for audio, images, videos, and files)
- [Quiz Membaca Plan](./docs/plans/03-quiz-membaca-plan.md) — optional comprehension quizzes for interactive stories (`story_questions` / `cerita_quiz`)
- [Teman & Peringkat Plan](./docs/plans/04-teman-dan-peringkat-plan.md) — two-way friendships, learner search, weekly & all-time XP leaderboard (`/dashboard/peringkat`), public learner profile dialog, and friend notifications

Completed & archived plans in `docs/plans/archive/`:
- [Landing Page Plan](./docs/plans/archive/landing-page-plan.md) — always-light editorial landing page `/` featuring live curriculum counts, 6 learning spaces, Hanzi tools, 2D badges & title ladder, and FAQ
- [Forum Diskusi Plan](./docs/plans/archive/forum-plan.md) — community forum (`/dashboard/forum`), Threads-style replies, moderation, Gelar pills & share cards
- [Notification & Dev News Plan](./docs/plans/archive/notification-forum-devnews-plan.md) — 2-tab header notification center, badge/title celebration modal with SFX, and code-driven developer updates

Additional engineering items:
- [ ] Request/form validation (Zod) and DB `CHECK` constraints for admin-edited content
- [x] Optimize oversized static assets in `public/` (16 large banner/space JPEGs converted to WebP: `33.82 MB → 2.47 MB`)
- [x] Guest/demo mode with per-space session limits for first-time visitors
- [x] Security audit cleanup (score range `CHECK` constraint, HTTP security headers, `/test-login` gating, safe OAuth redirects, trigger `search_path` locking, and TTS rate limiting)
- [ ] Export the full base schema into `supabase/migrations/` for clean one-command reproducibility

---

*Last updated: December 2026*
