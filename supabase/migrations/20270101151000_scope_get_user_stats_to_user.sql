-- Scope get_user_stats() to auth.uid() instead of aggregating every user's
-- user_scores and user_card_progress rows on each call.
-- shortcut: rank returns 1 until leaderboard launches with a cached XP summary table.
CREATE OR REPLACE FUNCTION public.get_user_stats()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_score_xp integer := 0;
  v_sesi_count integer := 0;
  v_quiz_total integer := 0;
  v_quiz_sum integer := 0;
  v_kosakata_count integer := 0;
  v_akurasi integer := 0;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RETURN json_build_object('error', 'Unauthorized');
  END IF;

  SELECT
    COALESCE(SUM(
      CASE
        WHEN type IN ('quiz', 'modul_quiz', 'grammar') THEN
          CASE
            WHEN COALESCE(score, 0) >= 80 THEN 36
            WHEN COALESCE(score, 0) >= 60 THEN 18
            ELSE 9
          END
        WHEN type = 'kal' THEN
          CASE
            WHEN COALESCE(score, 0) >= 48 THEN 36
            WHEN COALESCE(score, 0) >= 36 THEN 18
            ELSE 9
          END
        WHEN type = 'hanzi' AND COALESCE(score, 0) >= 100 THEN 36
        WHEN type = 'cerita' AND COALESCE(score, 0) >= 95 THEN 36
        WHEN type = 'fc_session' THEN LEAST(COALESCE(score, 0), 36)
        WHEN type IN ('nada_session', 'speaking_session', 'listening_session', 'tulis_session')
          THEN LEAST(COALESCE(score, 0), 24)
        WHEN type IN ('lesson', 'modul') THEN 10
        WHEN type = 'cerita_quiz' THEN
          CASE
            WHEN COALESCE(score, 0) >= 80 THEN 20
            WHEN COALESCE(score, 0) >= 60 THEN 12
            ELSE 6
          END
        ELSE 0
      END
    ), 0)::integer,
    COUNT(*) FILTER (WHERE type <> 'nada_word')::integer,
    COUNT(*) FILTER (WHERE type = 'quiz')::integer,
    COALESCE(SUM(score) FILTER (WHERE type = 'quiz'), 0)::integer
  INTO v_score_xp, v_sesi_count, v_quiz_total, v_quiz_sum
  FROM public.user_scores
  WHERE user_id = v_user_id;

  SELECT COUNT(*)::integer
  INTO v_kosakata_count
  FROM public.user_card_progress
  WHERE user_id = v_user_id;

  IF v_quiz_total > 0 THEN
    v_akurasi := ROUND(v_quiz_sum::numeric / v_quiz_total)::integer;
  END IF;

  RETURN json_build_object(
    'xp', v_score_xp + v_kosakata_count,
    'rank', 1,
    'akurasi', v_akurasi,
    'sesiCount', v_sesi_count,
    'kosakataCount', v_kosakata_count
  );
END;
$$;
