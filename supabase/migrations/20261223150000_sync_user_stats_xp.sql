CREATE OR REPLACE FUNCTION public.get_user_stats()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_xp integer := 0;
  v_rank integer := 1;
  v_akurasi integer := 0;
  v_sesi_count integer := 0;
  v_kosakata_count integer := 0;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RETURN json_build_object('error', 'Unauthorized');
  END IF;

  WITH score_stats AS (
    SELECT
      user_id,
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
      ), 0)::integer AS score_xp,
      COUNT(*) FILTER (WHERE type <> 'nada_word')::integer AS sesi_count,
      COUNT(*) FILTER (WHERE type = 'quiz')::integer AS quiz_total,
      COALESCE(SUM(score) FILTER (WHERE type = 'quiz'), 0)::integer AS quiz_sum
    FROM public.user_scores
    GROUP BY user_id
  ),
  vocabulary_stats AS (
    SELECT user_id, COUNT(*)::integer AS kosakata_count
    FROM public.user_card_progress
    GROUP BY user_id
  ),
  user_totals AS (
    SELECT
      COALESCE(score_stats.user_id, vocabulary_stats.user_id) AS user_id,
      COALESCE(score_stats.score_xp, 0) + COALESCE(vocabulary_stats.kosakata_count, 0) AS xp,
      COALESCE(score_stats.sesi_count, 0) AS sesi_count,
      COALESCE(score_stats.quiz_total, 0) AS quiz_total,
      COALESCE(score_stats.quiz_sum, 0) AS quiz_sum,
      COALESCE(vocabulary_stats.kosakata_count, 0) AS kosakata_count
    FROM score_stats
    FULL OUTER JOIN vocabulary_stats USING (user_id)
  ),
  my_stats AS (
    SELECT * FROM user_totals WHERE user_id = v_user_id
  )
  SELECT
    COALESCE(my_stats.xp, 0),
    1 + (
      SELECT COUNT(*)::integer
      FROM user_totals AS ranked_user
      WHERE ranked_user.xp > COALESCE(my_stats.xp, 0)
    ),
    CASE
      WHEN COALESCE(my_stats.quiz_total, 0) > 0
        THEN ROUND(my_stats.quiz_sum::numeric / my_stats.quiz_total)::integer
      ELSE 0
    END,
    COALESCE(my_stats.sesi_count, 0),
    COALESCE(my_stats.kosakata_count, 0)
  INTO v_xp, v_rank, v_akurasi, v_sesi_count, v_kosakata_count
  FROM (SELECT 1) AS one_row
  LEFT JOIN my_stats ON true;

  RETURN json_build_object(
    'xp', v_xp,
    'rank', v_rank,
    'akurasi', v_akurasi,
    'sesiCount', v_sesi_count,
    'kosakataCount', v_kosakata_count
  );
END;
$$;
