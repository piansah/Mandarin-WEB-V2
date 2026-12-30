-- Migration: Extend get_forum_authors RPC with total_xp and unlocked_tiers
-- so Forum posts & replies can display a learner's Gelar (Title) next to their name.
-- Admin authors continue to show the Admin badge; non-admin XP is aggregated only for
-- authors present in forum_threads/forum_replies (capped at 100 IDs per call).

drop function if exists public.get_forum_authors(uuid[]);

create function public.get_forum_authors(p_user_ids uuid[])
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  is_admin boolean,
  total_xp integer,
  unlocked_tiers text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  with eligible_authors as (
    select
      p.user_id,
      coalesce(nullif(btrim(p.display_name), ''), 'Pelajar') as display_name,
      p.custom_avatar_url as avatar_url,
      (coalesce(p.role, 'user') in ('admin', 'superadmin')) as is_admin,
      p.unlocked_tiers
    from public.user_profile p
    where coalesce(array_length(p_user_ids, 1), 0) <= 100
      and p.user_id = any(p_user_ids)
      and (
        exists (select 1 from public.forum_threads t where t.author_id = p.user_id)
        or exists (select 1 from public.forum_replies r where r.author_id = p.user_id)
      )
  ),
  score_xp as (
    select
      s.user_id,
      coalesce(sum(
        case
          when s.type in ('quiz', 'modul_quiz', 'grammar') then
            case
              when coalesce(s.score, 0) >= 80 then 36
              when coalesce(s.score, 0) >= 60 then 18
              else 9
            end
          when s.type = 'kal' then
            case
              when coalesce(s.score, 0) >= 48 then 36
              when coalesce(s.score, 0) >= 36 then 18
              else 9
            end
          when s.type = 'hanzi' and coalesce(s.score, 0) >= 100 then 36
          when s.type = 'cerita' and coalesce(s.score, 0) >= 95 then 36
          when s.type = 'fc_session' then least(coalesce(s.score, 0), 36)
          when s.type in ('nada_session', 'speaking_session', 'listening_session', 'tulis_session')
            then least(coalesce(s.score, 0), 24)
          when s.type in ('lesson', 'modul') then 10
          when s.type = 'cerita_quiz' then
            case
              when coalesce(s.score, 0) >= 80 then 20
              when coalesce(s.score, 0) >= 60 then 12
              else 6
            end
          else 0
        end
      ), 0)::integer as xp
    from public.user_scores s
    join eligible_authors ea on ea.user_id = s.user_id and not ea.is_admin
    group by s.user_id
  ),
  vocab_xp as (
    select
      c.user_id,
      count(*)::integer as xp
    from public.user_card_progress c
    join eligible_authors ea on ea.user_id = c.user_id and not ea.is_admin
    group by c.user_id
  )
  select
    ea.user_id,
    ea.display_name,
    ea.avatar_url,
    ea.is_admin,
    case
      when ea.is_admin then 0
      else coalesce(sx.xp, 0) + coalesce(vx.xp, 0)
    end::integer as total_xp,
    ea.unlocked_tiers
  from eligible_authors ea
  left join score_xp sx on sx.user_id = ea.user_id
  left join vocab_xp vx on vx.user_id = ea.user_id;
$$;

revoke all on function public.get_forum_authors(uuid[]) from public;
grant execute on function public.get_forum_authors(uuid[]) to anon, authenticated;
