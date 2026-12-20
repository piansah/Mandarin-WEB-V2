-- Allow videos from different channels to share one series group.
BEGIN;

ALTER TABLE public.video_lessons
  ADD COLUMN IF NOT EXISTS series_name text;

CREATE OR REPLACE FUNCTION public.update_video_lesson(p_id uuid, p_lesson jsonb, p_segments jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  segment_count integer;
BEGIN
  IF coalesce(public.current_user_profile_role(), '') NOT IN ('admin', 'superadmin') THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_segments) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid segments';
  END IF;
  segment_count := jsonb_array_length(p_segments);
  IF segment_count NOT BETWEEN 1 AND 500 OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_segments) WITH ORDINALITY AS s(value, n)
    WHERE (s.value->>'segment_index')::integer IS DISTINCT FROM (s.n - 1)::integer
  ) THEN
    RAISE EXCEPTION 'Invalid segment indices';
  END IF;

  UPDATE public.video_lessons SET
    title = p_lesson->>'title', title_zh = p_lesson->>'title_zh',
    series_name = nullif(trim(p_lesson->>'series_name'), ''),
    youtube_url = p_lesson->>'youtube_url', youtube_video_id = p_lesson->>'youtube_video_id',
    source_name = p_lesson->>'source_name', description = p_lesson->>'description',
    duration_seconds = (p_lesson->>'duration_seconds')::numeric
  WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Video not found'; END IF;

  INSERT INTO public.video_segments (video_id, segment_index, start_seconds, end_seconds, hanzi, pinyin, translation_id)
  SELECT p_id, s.segment_index, s.start_seconds, s.end_seconds, s.hanzi, s.pinyin, s.translation_id
  FROM jsonb_to_recordset(p_segments) AS s(segment_index integer, start_seconds numeric, end_seconds numeric, hanzi text, pinyin text, translation_id text)
  ON CONFLICT (video_id, segment_index) DO UPDATE SET
    start_seconds = EXCLUDED.start_seconds, end_seconds = EXCLUDED.end_seconds,
    hanzi = EXCLUDED.hanzi, pinyin = EXCLUDED.pinyin, translation_id = EXCLUDED.translation_id;

  DELETE FROM public.video_segments WHERE video_id = p_id AND segment_index >= segment_count;
END;
$$;

REVOKE ALL ON FUNCTION public.update_video_lesson(uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_video_lesson(uuid, jsonb, jsonb) TO authenticated;

COMMIT;
