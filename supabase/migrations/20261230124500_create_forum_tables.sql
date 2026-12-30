-- Migration: Create Forum Komunitas tables, triggers, RLS policies, and safe author lookup RPC.
-- Supports categories: diskusi, hasil, tips, saran
-- Supports session_snapshot (shared exercise results), feedback_status (admin), likes, replies, and reports.

-- 1. Forum Threads
create table if not exists public.forum_threads (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('diskusi', 'hasil', 'tips', 'saran')),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  body text not null check (char_length(btrim(body)) between 5 and 5000),
  hsk_level smallint null check (hsk_level is null or hsk_level between 1 and 6),
  session_snapshot jsonb null,
  feedback_status text null check (feedback_status is null or feedback_status in ('ditinjau', 'direncanakan', 'selesai')),
  is_pinned boolean not null default false,
  is_locked boolean not null default false,
  solved_reply_id uuid null,
  reply_count integer not null default 0 check (reply_count >= 0),
  like_count integer not null default 0 check (like_count >= 0),
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Forum Replies
create table if not exists public.forum_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.forum_threads(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  parent_reply_id uuid null references public.forum_replies(id) on delete set null,
  body text not null check (char_length(btrim(body)) between 2 and 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Link solved_reply_id back to forum_replies safely
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'forum_threads_solved_reply_fkey'
      and conrelid = 'public.forum_threads'::regclass
  ) then
    alter table public.forum_threads
      add constraint forum_threads_solved_reply_fkey
      foreign key (solved_reply_id) references public.forum_replies(id) on delete set null;
  end if;
end
$$;

-- 3. Forum Likes (Suka / Dukung)
create table if not exists public.forum_likes (
  thread_id uuid not null references public.forum_threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);

-- 4. Forum Reports (Moderasi dasar)
create table if not exists public.forum_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('thread', 'reply')),
  target_id uuid not null,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

-- Indexes
create index if not exists idx_forum_threads_feed on public.forum_threads (is_pinned desc, last_activity_at desc);
create index if not exists idx_forum_threads_category_feed on public.forum_threads (category, is_pinned desc, last_activity_at desc);
create index if not exists idx_forum_threads_author on public.forum_threads (author_id);
create index if not exists idx_forum_threads_solved_reply on public.forum_threads (solved_reply_id) where solved_reply_id is not null;
create index if not exists idx_forum_replies_thread on public.forum_replies (thread_id, created_at asc);
create index if not exists idx_forum_replies_author on public.forum_replies (author_id);
create index if not exists idx_forum_replies_parent on public.forum_replies (parent_reply_id) where parent_reply_id is not null;
create index if not exists idx_forum_likes_user on public.forum_likes (user_id);
create index if not exists idx_forum_reports_status on public.forum_reports (status, created_at desc);
create index if not exists idx_forum_reports_reporter on public.forum_reports (reporter_id);

-- Trigger: Guard thread writes (protect server-managed counters and admin-only fields)
create or replace function public.forum_guard_thread_write()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_is_admin boolean;
begin
  if current_setting('app.forum_internal_sync', true) = '1' then
    return new;
  end if;

  v_is_admin := coalesce(public.current_user_profile_role(), '') in ('admin', 'superadmin');

  if tg_op = 'INSERT' then
    if not v_is_admin then
      new.is_pinned := false;
      new.is_locked := false;
      new.feedback_status := null;
    end if;
    new.solved_reply_id := null;
    new.reply_count := 0;
    new.like_count := 0;
    return new;
  end if;

  -- UPDATE
  new.updated_at := now();
  new.author_id := old.author_id;
  new.reply_count := old.reply_count;
  new.like_count := old.like_count;
  new.last_activity_at := old.last_activity_at;

  if not v_is_admin then
    if new.is_pinned is distinct from old.is_pinned
       or new.is_locked is distinct from old.is_locked
       or new.feedback_status is distinct from old.feedback_status then
      raise exception 'Hanya admin yang dapat mengubah status moderasi topik'
        using errcode = '42501';
    end if;
  end if;

  if new.solved_reply_id is not null and new.solved_reply_id is distinct from old.solved_reply_id then
    if not exists (
      select 1
      from public.forum_replies r
      where r.id = new.solved_reply_id and r.thread_id = new.id
    ) then
      raise exception 'Balasan yang ditandai tidak ditemukan pada topik ini'
        using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_forum_guard_thread_write on public.forum_threads;
create trigger trg_forum_guard_thread_write
  before insert or update on public.forum_threads
  for each row
  execute function public.forum_guard_thread_write();

-- Trigger: Sync reply_count & last_activity_at
create or replace function public.forum_sync_reply_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.forum_internal_sync', '1', true);

  if tg_op = 'INSERT' then
    update public.forum_threads
    set reply_count = reply_count + 1,
        last_activity_at = greatest(last_activity_at, new.created_at)
    where id = new.thread_id;
  elsif tg_op = 'DELETE' then
    update public.forum_threads
    set reply_count = greatest(reply_count - 1, 0)
    where id = old.thread_id;
  end if;

  return null;
end;
$$;

revoke execute on function public.forum_sync_reply_stats() from public, anon, authenticated;

drop trigger if exists trg_forum_sync_reply_stats on public.forum_replies;
create trigger trg_forum_sync_reply_stats
  after insert or delete on public.forum_replies
  for each row
  execute function public.forum_sync_reply_stats();

-- Trigger: Sync like_count
create or replace function public.forum_sync_like_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.forum_internal_sync', '1', true);

  if tg_op = 'INSERT' then
    update public.forum_threads
    set like_count = like_count + 1
    where id = new.thread_id;
  elsif tg_op = 'DELETE' then
    update public.forum_threads
    set like_count = greatest(like_count - 1, 0)
    where id = old.thread_id;
  end if;

  return null;
end;
$$;

revoke execute on function public.forum_sync_like_count() from public, anon, authenticated;

drop trigger if exists trg_forum_sync_like_count on public.forum_likes;
create trigger trg_forum_sync_like_count
  after insert or delete on public.forum_likes
  for each row
  execute function public.forum_sync_like_count();

-- Safe public author lookup RPC (never exposes email or private profile fields)
create or replace function public.get_forum_authors(p_user_ids uuid[])
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  is_admin boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.user_id,
    coalesce(nullif(btrim(p.display_name), ''), 'Pelajar') as display_name,
    p.custom_avatar_url as avatar_url,
    (coalesce(p.role, 'user') in ('admin', 'superadmin')) as is_admin
  from public.user_profile p
  where coalesce(array_length(p_user_ids, 1), 0) <= 100
    and p.user_id = any(p_user_ids)
    and (
      exists (select 1 from public.forum_threads t where t.author_id = p.user_id)
      or exists (select 1 from public.forum_replies r where r.author_id = p.user_id)
    );
$$;

revoke all on function public.get_forum_authors(uuid[]) from public;
grant execute on function public.get_forum_authors(uuid[]) to anon, authenticated;

-- Grants
grant select on public.forum_threads, public.forum_replies to anon;
grant select, insert, update, delete on public.forum_threads, public.forum_replies, public.forum_likes, public.forum_reports to authenticated;

-- Row Level Security
alter table public.forum_threads enable row level security;
alter table public.forum_replies enable row level security;
alter table public.forum_likes enable row level security;
alter table public.forum_reports enable row level security;

-- forum_threads policies
drop policy if exists "forum_threads_select_all" on public.forum_threads;
create policy "forum_threads_select_all" on public.forum_threads
  for select to anon, authenticated
  using (true);

drop policy if exists "forum_threads_insert_own" on public.forum_threads;
create policy "forum_threads_insert_own" on public.forum_threads
  for insert to authenticated
  with check ((select auth.uid()) = author_id);

drop policy if exists "forum_threads_update_own_or_admin" on public.forum_threads;
create policy "forum_threads_update_own_or_admin" on public.forum_threads
  for update to authenticated
  using (
    (select auth.uid()) = author_id
    or (select public.current_user_profile_role()) in ('admin', 'superadmin')
  )
  with check (
    (select auth.uid()) = author_id
    or (select public.current_user_profile_role()) in ('admin', 'superadmin')
  );

drop policy if exists "forum_threads_delete_own_or_admin" on public.forum_threads;
create policy "forum_threads_delete_own_or_admin" on public.forum_threads
  for delete to authenticated
  using (
    (select auth.uid()) = author_id
    or (select public.current_user_profile_role()) in ('admin', 'superadmin')
  );

-- forum_replies policies
drop policy if exists "forum_replies_select_all" on public.forum_replies;
create policy "forum_replies_select_all" on public.forum_replies
  for select to anon, authenticated
  using (true);

drop policy if exists "forum_replies_insert_own_unlocked" on public.forum_replies;
create policy "forum_replies_insert_own_unlocked" on public.forum_replies
  for insert to authenticated
  with check (
    (select auth.uid()) = author_id
    and exists (
      select 1
      from public.forum_threads t
      where t.id = thread_id
        and (
          t.is_locked = false
          or (select public.current_user_profile_role()) in ('admin', 'superadmin')
        )
    )
  );

drop policy if exists "forum_replies_update_own" on public.forum_replies;
create policy "forum_replies_update_own" on public.forum_replies
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);

drop policy if exists "forum_replies_delete_own_or_admin" on public.forum_replies;
create policy "forum_replies_delete_own_or_admin" on public.forum_replies
  for delete to authenticated
  using (
    (select auth.uid()) = author_id
    or (select public.current_user_profile_role()) in ('admin', 'superadmin')
  );

-- forum_likes policies
drop policy if exists "forum_likes_select_own" on public.forum_likes;
create policy "forum_likes_select_own" on public.forum_likes
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "forum_likes_insert_own" on public.forum_likes;
create policy "forum_likes_insert_own" on public.forum_likes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "forum_likes_delete_own" on public.forum_likes;
create policy "forum_likes_delete_own" on public.forum_likes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- forum_reports policies
drop policy if exists "forum_reports_select_own_or_admin" on public.forum_reports;
create policy "forum_reports_select_own_or_admin" on public.forum_reports
  for select to authenticated
  using (
    (select auth.uid()) = reporter_id
    or (select public.current_user_profile_role()) in ('admin', 'superadmin')
  );

drop policy if exists "forum_reports_insert_own" on public.forum_reports;
create policy "forum_reports_insert_own" on public.forum_reports
  for insert to authenticated
  with check ((select auth.uid()) = reporter_id);

drop policy if exists "forum_reports_update_admin" on public.forum_reports;
create policy "forum_reports_update_admin" on public.forum_reports
  for update to authenticated
  using ((select public.current_user_profile_role()) in ('admin', 'superadmin'))
  with check ((select public.current_user_profile_role()) in ('admin', 'superadmin'));
