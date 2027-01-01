-- Migration: Create tables for Membaca / Cerita Interaktif (04-membaca-cerita-plan.md)
-- Note: Vocabulary is NOT stored in a separate table; it is segmented from story_sentences.hanzi
-- and looked up directly from public.flashcard_cards.

-- 1. Metadata Cerita
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_id text not null,
  title_zh text not null,
  author text,
  category text not null default 'Cerita Anak',
  hsk_level smallint not null check (hsk_level between 1 and 9),
  cover_url text,
  accent_color text,
  estimated_minutes smallint not null default 5,
  is_premium boolean not null default false,
  favorite_count integer not null default 0,
  synopsis_lead text,
  synopsis_body text,
  tags text[] not null default '{}',
  grammar_notes jsonb not null default '[]',
  attribution text,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Isi Cerita (kalimat per kalimat)
create table if not exists public.story_sentences (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  order_index integer not null,
  hanzi text not null,
  pinyin text,
  translation_id text not null,
  audio_url text,
  unique (story_id, order_index)
);

-- 3. Soal Kuis Pemahaman Cerita
create table if not exists public.story_questions (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  order_index integer not null,
  question_zh text not null,
  question_id text,
  choices jsonb not null,
  correct_key text not null,
  explanation_id text,
  unique (story_id, order_index)
);

-- 4. Progres Baca User
create table if not exists public.story_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  story_id uuid not null references public.stories(id) on delete cascade,
  last_sentence_index integer not null default 0,
  total_sentences integer not null default 0,
  is_completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, story_id)
);

-- 5. Favorit / Like Cerita
create table if not exists public.story_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  story_id uuid not null references public.stories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, story_id)
);

-- 6. Ulasan Pembaca
create table if not exists public.story_reviews (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 3 and 1000),
  helpful_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Vote "Membantu" pada Ulasan
create table if not exists public.story_review_votes (
  review_id uuid not null references public.story_reviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

-- Indexes
create index if not exists idx_stories_published on public.stories (is_published, hsk_level, sort_order);
create index if not exists idx_story_sentences_story on public.story_sentences (story_id, order_index);
create index if not exists idx_story_questions_story on public.story_questions (story_id, order_index);
create index if not exists idx_story_progress_user on public.story_progress (user_id, updated_at desc);
create index if not exists idx_story_reviews_story on public.story_reviews (story_id, created_at desc);

-- Enable Row Level Security (RLS)
alter table public.stories enable row level security;
alter table public.story_sentences enable row level security;
alter table public.story_questions enable row level security;
alter table public.story_progress enable row level security;
alter table public.story_favorites enable row level security;
alter table public.story_reviews enable row level security;
alter table public.story_review_votes enable row level security;

-- Public read policies for published stories
drop policy if exists "stories_read_published" on public.stories;
create policy "stories_read_published" on public.stories
  for select using (is_published = true);

drop policy if exists "story_sentences_read_published" on public.story_sentences;
create policy "story_sentences_read_published" on public.story_sentences
  for select using (
    exists (
      select 1 from public.stories s
      where s.id = story_id and s.is_published = true
    )
  );

drop policy if exists "story_questions_read_published" on public.story_questions;
create policy "story_questions_read_published" on public.story_questions
  for select using (
    exists (
      select 1 from public.stories s
      where s.id = story_id and s.is_published = true
    )
  );

-- User-owned policies
drop policy if exists "story_progress_own" on public.story_progress;
create policy "story_progress_own" on public.story_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "story_favorites_own" on public.story_favorites;
create policy "story_favorites_own" on public.story_favorites
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "story_reviews_read_all" on public.story_reviews;
create policy "story_reviews_read_all" on public.story_reviews
  for select using (true);

drop policy if exists "story_reviews_insert_own" on public.story_reviews;
create policy "story_reviews_insert_own" on public.story_reviews
  for insert with check (auth.uid() = user_id);

drop policy if exists "story_reviews_update_own" on public.story_reviews;
create policy "story_reviews_update_own" on public.story_reviews
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "story_reviews_delete_own" on public.story_reviews;
create policy "story_reviews_delete_own" on public.story_reviews
  for delete using (auth.uid() = user_id);

drop policy if exists "story_review_votes_own" on public.story_review_votes;
create policy "story_review_votes_own" on public.story_review_votes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
