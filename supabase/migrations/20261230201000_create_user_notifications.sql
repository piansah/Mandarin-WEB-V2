-- Migration: Create user_notifications table, RLS policies, update guard, and Forum notification triggers.
-- Categories: 'achievement' (badge, title) and 'forum' (forum_reply, forum_mention, forum_like, forum_solved, forum_feedback_status).

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('achievement', 'forum')),
  type text not null check (
    type in (
      'badge',
      'title',
      'forum_reply',
      'forum_mention',
      'forum_like',
      'forum_solved',
      'forum_feedback_status'
    )
  ),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  body text null check (body is null or char_length(body) <= 300),
  href text not null check (href like '/%'),
  actor_id uuid null references auth.users(id) on delete set null,
  dedupe_key text null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  constraint user_notifications_user_dedupe_key unique (user_id, dedupe_key)
);

-- Indexes
create index if not exists idx_user_notifications_user_feed
  on public.user_notifications (user_id, created_at desc);

create index if not exists idx_user_notifications_user_unread
  on public.user_notifications (user_id, category, created_at desc)
  where is_read = false;

create index if not exists idx_user_notifications_actor
  on public.user_notifications (actor_id)
  where actor_id is not null;

-- Grants & RLS
grant select, insert, update on public.user_notifications to authenticated;

alter table public.user_notifications enable row level security;

drop policy if exists "user_notifications_select_own" on public.user_notifications;
create policy "user_notifications_select_own" on public.user_notifications
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_notifications_insert_own_achievement" on public.user_notifications;
create policy "user_notifications_insert_own_achievement" on public.user_notifications
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and category = 'achievement'
    and type in ('badge', 'title')
    and actor_id is null
  );

drop policy if exists "user_notifications_update_own" on public.user_notifications;
create policy "user_notifications_update_own" on public.user_notifications
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Trigger: Guard updates so clients can only toggle is_read
create or replace function public.user_notifications_guard_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.user_id := old.user_id;
  new.category := old.category;
  new.type := old.type;
  new.title := old.title;
  new.body := old.body;
  new.href := old.href;
  new.actor_id := old.actor_id;
  new.dedupe_key := old.dedupe_key;
  new.created_at := old.created_at;
  return new;
end;
$$;

drop trigger if exists trg_user_notifications_guard_update on public.user_notifications;
create trigger trg_user_notifications_guard_update
  before update on public.user_notifications
  for each row
  execute function public.user_notifications_guard_update();

-- Trigger: Notify thread author and parent reply author on new forum reply
create or replace function public.forum_notify_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread_author_id uuid;
  v_thread_title text;
  v_parent_author_id uuid;
  v_actor_name text;
  v_snippet text;
begin
  select t.author_id, t.title
    into v_thread_author_id, v_thread_title
  from public.forum_threads t
  where t.id = new.thread_id;

  select coalesce(nullif(btrim(p.display_name), ''), 'Pelajar')
    into v_actor_name
  from public.user_profile p
  where p.user_id = new.author_id;

  v_actor_name := coalesce(v_actor_name, 'Pelajar');
  v_snippet := left(regexp_replace(btrim(coalesce(new.body, '')), '\s+', ' ', 'g'), 110);

  if new.parent_reply_id is not null then
    select r.author_id
      into v_parent_author_id
    from public.forum_replies r
    where r.id = new.parent_reply_id;

    if v_parent_author_id is not null and v_parent_author_id <> new.author_id then
      insert into public.user_notifications (
        user_id,
        category,
        type,
        title,
        body,
        href,
        actor_id,
        dedupe_key
      ) values (
        v_parent_author_id,
        'forum',
        'forum_mention',
        left(v_actor_name || ' membalas komentarmu', 180),
        nullif(v_snippet, ''),
        '/dashboard/forum/' || new.thread_id::text,
        new.author_id,
        'forum_mention:' || new.id::text
      )
      on conflict (user_id, dedupe_key) do nothing;
    end if;
  end if;

  if v_thread_author_id is not null
     and v_thread_author_id <> new.author_id
     and (v_parent_author_id is null or v_parent_author_id <> v_thread_author_id) then
    insert into public.user_notifications (
      user_id,
      category,
      type,
      title,
      body,
      href,
      actor_id,
      dedupe_key
    ) values (
      v_thread_author_id,
      'forum',
      'forum_reply',
      left(v_actor_name || ' membalas postinganmu', 180),
      nullif(v_snippet, ''),
      '/dashboard/forum/' || new.thread_id::text,
      new.author_id,
      'forum_reply:' || new.id::text
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;

  return null;
end;
$$;

revoke execute on function public.forum_notify_reply() from public, anon, authenticated;

drop trigger if exists trg_forum_notify_reply on public.forum_replies;
create trigger trg_forum_notify_reply
  after insert on public.forum_replies
  for each row
  execute function public.forum_notify_reply();

-- Trigger: Notify thread author on forum like
create or replace function public.forum_notify_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread_author_id uuid;
  v_thread_title text;
  v_actor_name text;
begin
  select t.author_id, t.title
    into v_thread_author_id, v_thread_title
  from public.forum_threads t
  where t.id = new.thread_id;

  if v_thread_author_id is null or v_thread_author_id = new.user_id then
    return null;
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), 'Pelajar')
    into v_actor_name
  from public.user_profile p
  where p.user_id = new.user_id;

  v_actor_name := coalesce(v_actor_name, 'Pelajar');

  insert into public.user_notifications (
    user_id,
    category,
    type,
    title,
    body,
    href,
    actor_id,
    dedupe_key
  ) values (
    v_thread_author_id,
    'forum',
    'forum_like',
    left(v_actor_name || ' menyukai postinganmu', 180),
    nullif(left(btrim(coalesce(v_thread_title, '')), 110), ''),
    '/dashboard/forum/' || new.thread_id::text,
    new.user_id,
    'forum_like:' || new.thread_id::text || ':' || new.user_id::text
  )
  on conflict (user_id, dedupe_key) do nothing;

  return null;
end;
$$;

revoke execute on function public.forum_notify_like() from public, anon, authenticated;

drop trigger if exists trg_forum_notify_like on public.forum_likes;
create trigger trg_forum_notify_like
  after insert on public.forum_likes
  for each row
  execute function public.forum_notify_like();

-- Trigger: Notify reply author on solved answer and thread author on feedback status updates
create or replace function public.forum_notify_thread_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid;
  v_reply_author_id uuid;
  v_status_label text;
begin
  v_actor_id := (select auth.uid());

  if new.solved_reply_id is not null and new.solved_reply_id is distinct from old.solved_reply_id then
    select r.author_id
      into v_reply_author_id
    from public.forum_replies r
    where r.id = new.solved_reply_id;

    if v_reply_author_id is not null and v_reply_author_id is distinct from v_actor_id then
      insert into public.user_notifications (
        user_id,
        category,
        type,
        title,
        body,
        href,
        actor_id,
        dedupe_key
      ) values (
        v_reply_author_id,
        'forum',
        'forum_solved',
        'Balasanmu ditandai sebagai Jawaban Terbaik',
        nullif(left(btrim(coalesce(new.title, '')), 110), ''),
        '/dashboard/forum/' || new.id::text,
        v_actor_id,
        'forum_solved:' || new.id::text || ':' || new.solved_reply_id::text
      )
      on conflict (user_id, dedupe_key) do nothing;
    end if;
  end if;

  if new.feedback_status is not null
     and new.feedback_status is distinct from old.feedback_status
     and new.author_id is not null
     and new.author_id is distinct from v_actor_id then
    v_status_label := case new.feedback_status
      when 'ditinjau' then 'Sedang Ditinjau'
      when 'direncanakan' then 'Direncanakan'
      when 'selesai' then 'Selesai'
      else new.feedback_status
    end;

    insert into public.user_notifications (
      user_id,
      category,
      type,
      title,
      body,
      href,
      actor_id,
      dedupe_key
    ) values (
      new.author_id,
      'forum',
      'forum_feedback_status',
      left('Status saranmu diperbarui: ' || v_status_label, 180),
      nullif(left(btrim(coalesce(new.title, '')), 110), ''),
      '/dashboard/forum/' || new.id::text,
      v_actor_id,
      'forum_feedback:' || new.id::text || ':' || new.feedback_status
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;

  return null;
end;
$$;

revoke execute on function public.forum_notify_thread_update() from public, anon, authenticated;

drop trigger if exists trg_forum_notify_thread_update on public.forum_threads;
create trigger trg_forum_notify_thread_update
  after update of solved_reply_id, feedback_status on public.forum_threads
  for each row
  execute function public.forum_notify_thread_update();
