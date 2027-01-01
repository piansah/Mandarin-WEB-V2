-- Lock down direct client writes to public.user_scores and route all writes
-- through validated SECURITY DEFINER RPCs with key existence checks and a
-- daily write cap (before launching leaderboards).

-- 1. Drop permissive write policies and keep SELECT-only for authenticated users.
DROP POLICY IF EXISTS "user_scores_own_all" ON public.user_scores;
DROP POLICY IF EXISTS "owner_only" ON public.user_scores;
DROP POLICY IF EXISTS "user own scores" ON public.user_scores;
DROP POLICY IF EXISTS "user hapus sendiri" ON public.user_scores;
DROP POLICY IF EXISTS "Users can insert own scores" ON public.user_scores;
DROP POLICY IF EXISTS "user simpan sendiri" ON public.user_scores;
DROP POLICY IF EXISTS "Users can view own scores" ON public.user_scores;
DROP POLICY IF EXISTS "user baca sendiri" ON public.user_scores;
DROP POLICY IF EXISTS "Users can update own scores" ON public.user_scores;
DROP POLICY IF EXISTS "user update sendiri" ON public.user_scores;
DROP POLICY IF EXISTS "user_scores_select_own" ON public.user_scores;

CREATE POLICY "user_scores_select_own" ON public.user_scores
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE INSERT, UPDATE, DELETE ON public.user_scores FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_scores TO authenticated;

-- 2. Validated upsert RPC with content-key verification and daily write cap.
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

  -- Verify key exists in the corresponding content table.
  IF p_type IN ('quiz', 'fc_session', 'nada_session', 'tulis_session') THEN
    IF v_key ~ '^\d+$' THEN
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
    v_raw_key := CASE WHEN v_key LIKE 'set:%' THEN substr(v_key, 5) ELSE v_key END;
    SELECT EXISTS (
      SELECT 1 FROM public.listening_sets ls WHERE ls.id::text = v_raw_key
    ) INTO v_key_valid;
  ELSIF p_type IN ('modul', 'modul_quiz', 'lesson') THEN
    v_raw_key := CASE WHEN v_key LIKE 'module:%' THEN substr(v_key, 8) ELSE v_key END;
    SELECT EXISTS (
      SELECT 1 FROM public.modul_modules mm WHERE mm.id::text = v_raw_key
    ) INTO v_key_valid;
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

  -- Skip write when score does not improve and there is no meta update.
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

  -- Count daily cap only when creating a new row or raising an XP-bearing score.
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

-- 3. Authenticated delete RPC for resetting own score before retrying.
CREATE OR REPLACE FUNCTION public.delete_user_score(
  p_type text,
  p_key text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.user_scores
  WHERE user_id = v_user_id
    AND type = p_type
    AND key = btrim(COALESCE(p_key, ''));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.delete_user_score(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_user_score(text, text) TO authenticated;

-- 4. Silent backfill RPC for meta-only updates when meta is currently NULL.
CREATE OR REPLACE FUNCTION public.backfill_user_score_meta(
  p_type text,
  p_key text,
  p_meta jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  IF p_meta IS NULL OR pg_column_size(p_meta) > 16384 THEN
    RETURN;
  END IF;

  UPDATE public.user_scores
  SET meta = p_meta
  WHERE user_id = v_user_id
    AND type = p_type
    AND key = btrim(COALESCE(p_key, ''))
    AND meta IS NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.backfill_user_score_meta(text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.backfill_user_score_meta(text, text, jsonb) TO authenticated;
