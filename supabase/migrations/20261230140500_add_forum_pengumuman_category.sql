-- Migration: Add admin-only 'pengumuman' category to forum_threads.
-- Non-admins can read, like, and reply to announcements, but only admins/superadmins can create or switch a post into 'pengumuman'.

alter table public.forum_threads
  drop constraint if exists forum_threads_category_check;

alter table public.forum_threads
  add constraint forum_threads_category_check
  check (category in ('pengumuman', 'diskusi', 'hasil', 'tips', 'saran'));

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
    if new.category = 'pengumuman' and not v_is_admin then
      raise exception 'Hanya admin yang dapat membuat pengumuman'
        using errcode = '42501';
    end if;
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
    if new.category = 'pengumuman' and old.category is distinct from 'pengumuman' then
      raise exception 'Hanya admin yang dapat membuat pengumuman'
        using errcode = '42501';
    end if;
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
