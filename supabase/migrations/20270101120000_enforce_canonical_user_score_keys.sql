-- Enforce a single canonical key format per score type in public.record_user_score
-- to prevent XP duplication via alias keys (e.g. '5' vs '05', 'set:X' vs 'X',
-- 'module:X' vs 'X').

CREATE OR REPLACE FUNCTION public.record_user_score(
  p_type text,
  p_key text,
  p_score integer,
  p_meta jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_key text := btrim(COALESCE(p_key, ''));
  v_raw_key text;
  v_key_valid boolean := false;
  v_existing_score integer;
  v_has_existing boolean := false;
  v_final_score integer;
  v_is_xp_write boolean := false;
  v_daily_writes integer := 0;
  v_daily_limit constant integer := 60;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  IF p_type IS NULL OR p_type NOT IN (
    'quiz',
    'modul_quiz',
    'kal',
    'hanzi',
    'cerita',
    'cerita_quiz',
    'fc_session',
    'nada_session',
    'speaking_session',
    'listening_session',
    'tulis_session',
    'lesson',
    'modul',
    'minigame_snake',
    'minigame_match',
    'minigame_speedrun'
  ) THEN
    RAISE EXCEPTION 'Invalid score type: %', p_type USING ERRCODE = '22023';
  END IF;

  IF v_key = '' OR char_length(v_key) > 120 THEN
    RAISE EXCEPTION 'Invalid score key' USING ERRCODE = '22023';
  END IF;

  IF p_score IS NULL OR p_score < 0 OR (p_type NOT LIKE 'minigame_%' AND p_score > 100) THEN
    RAISE EXCEPTION 'Invalid score value: %', p_score USING ERRCODE = '22023';
  END IF;

  IF p_meta IS NOT NULL AND pg_column_size(p_meta) > 16384 THEN
    RAISE EXCEPTION 'Meta payload too large' USING ERRCODE = '22023';
  END IF;

  -- Enforce one canonical key format per type and verify existence in content tables.
  IF p_type IN ('quiz', 'fc_session', 'nada_session', 'tulis_session') THEN
    IF v_key ~ '^[1-9][0-9]{0,17}$' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.flashcard_sets fs WHERE fs.id = v_key::bigint
      ) INTO v_key_valid;
    END IF;
  ELSIF p_type IN ('hanzi', 'kal', 'speaking_session') THEN
    SELECT EXISTS (
      SELECT 1 FROM public.hanzi_sets hs WHERE hs.key = v_key
    ) INTO v_key_valid;
  ELSIF p_type IN ('cerita', 'cerita_quiz') THEN
    SELECT EXISTS (
      SELECT 1 FROM public.stories st WHERE st.slug = v_key AND st.is_published = true
    ) INTO v_key_valid;
  ELSIF p_type = 'listening_session' THEN
    IF v_key LIKE 'set:%' THEN
      v_raw_key := substr(v_key, 5);
      IF v_raw_key <> '' THEN
        SELECT EXISTS (
          SELECT 1 FROM public.listening_sets ls WHERE ls.id::text = v_raw_key
        ) INTO v_key_valid;
      END IF;
    END IF;
  ELSIF p_type IN ('modul', 'modul_quiz', 'lesson') THEN
    IF v_key LIKE 'module:%' THEN
      v_raw_key := substr(v_key, 8);
      IF v_raw_key <> '' THEN
        SELECT EXISTS (
          SELECT 1 FROM public.modul_modules mm WHERE mm.id::text = v_raw_key
        ) INTO v_key_valid;
      END IF;
    END IF;
  ELSIF p_type LIKE 'minigame_%' THEN
    -- Minigames do not grant XP in get_user_stats; allow bounded stage keys.
    v_key_valid := char_length(v_key) <= 80;
  END IF;

  IF NOT v_key_valid THEN
    RAISE EXCEPTION 'Unknown content key for type %', p_type USING ERRCODE = '22023';
  END IF;

  SELECT us.score
    INTO v_existing_score
  FROM public.user_scores us
  WHERE us.user_id = v_user_id
    AND us.type = p_type
    AND us.key = v_key;
  v_has_existing := FOUND;

  IF v_has_existing AND v_existing_score >= p_score AND p_meta IS NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'skipped', true,
      'score', v_existing_score,
      'previous_score', v_existing_score
    );
  END IF;

  v_final_score := CASE
    WHEN v_has_existing AND v_existing_score > p_score THEN v_existing_score
    ELSE p_score
  END;

  v_is_xp_write := (p_type NOT LIKE 'minigame_%')
    AND (NOT v_has_existing OR v_final_score > v_existing_score);

  IF v_is_xp_write THEN
    SELECT COUNT(*)::integer
      INTO v_daily_writes
    FROM public.user_scores us
    WHERE us.user_id = v_user_id
      AND us.type NOT LIKE 'minigame_%'
      AND us.updated_at >= date_trunc('day', now());

    IF v_daily_writes >= v_daily_limit THEN
      RAISE EXCEPTION 'Daily score limit reached (% per day)', v_daily_limit USING ERRCODE = '54000';
    END IF;
  END IF;

  INSERT INTO public.user_scores (user_id, type, key, score, meta, updated_at)
  VALUES (v_user_id, p_type, v_key, v_final_score, p_meta, now())
  ON CONFLICT (user_id, type, key) DO UPDATE
    SET score = GREATEST(public.user_scores.score, EXCLUDED.score),
        meta = CASE
          WHEN EXCLUDED.meta IS NOT NULL THEN EXCLUDED.meta
          ELSE public.user_scores.meta
        END,
        updated_at = CASE
          WHEN EXCLUDED.score > public.user_scores.score OR EXCLUDED.meta IS DISTINCT FROM public.user_scores.meta
            THEN now()
          ELSE public.user_scores.updated_at
        END;

  RETURN jsonb_build_object(
    'ok', true,
    'skipped', false,
    'score', v_final_score,
    'previous_score', CASE WHEN v_has_existing THEN v_existing_score ELSE NULL END
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_user_score(text, text, integer, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_user_score(text, text, integer, jsonb) TO authenticated;
