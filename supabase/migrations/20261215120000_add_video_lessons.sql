-- Materi Belajar Lewat Video. Memerlukan fungsi peran dari migrasi
-- 20261019050000_harden_user_profile_roles.sql.
BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.current_user_profile_role()') IS NULL THEN
    RAISE EXCEPTION 'Fungsi public.current_user_profile_role() belum tersedia';
  END IF;
END $$;

CREATE TABLE public.video_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  title_zh text,
  youtube_url text NOT NULL CHECK (length(trim(youtube_url)) > 0),
  youtube_video_id text NOT NULL CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  source_name text,
  hsk_level integer NOT NULL CHECK (hsk_level BETWEEN 1 AND 9),
  description text,
  duration_seconds numeric(10,3) CHECK (duration_seconds > 0),
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.video_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.video_lessons(id) ON DELETE CASCADE,
  segment_index integer NOT NULL CHECK (segment_index >= 0),
  start_seconds numeric(10,3) NOT NULL CHECK (start_seconds >= 0),
  end_seconds numeric(10,3) NOT NULL,
  hanzi text NOT NULL CHECK (length(trim(hanzi)) > 0),
  pinyin text NOT NULL CHECK (length(trim(pinyin)) > 0),
  translation_id text NOT NULL CHECK (length(trim(translation_id)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT video_segments_time_check CHECK (end_seconds > start_seconds),
  CONSTRAINT video_segments_video_index_key UNIQUE (video_id, segment_index)
);

CREATE INDEX video_lessons_published_level_idx
  ON public.video_lessons (hsk_level) WHERE is_published;
CREATE INDEX video_lessons_youtube_id_idx ON public.video_lessons (youtube_video_id);

ALTER TABLE public.video_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_segments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.video_lessons, public.video_segments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.video_lessons, public.video_segments TO authenticated;
GRANT ALL ON public.video_lessons, public.video_segments TO service_role;

CREATE POLICY video_lessons_read_published ON public.video_lessons
  FOR SELECT TO authenticated USING (is_published);
CREATE POLICY video_lessons_admin ON public.video_lessons
  FOR ALL TO authenticated
  USING (public.current_user_profile_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.current_user_profile_role() IN ('admin', 'superadmin'));

CREATE POLICY video_segments_read_published ON public.video_segments
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.video_lessons AS lesson
      WHERE lesson.id = video_segments.video_id AND lesson.is_published)
  );
CREATE POLICY video_segments_admin ON public.video_segments
  FOR ALL TO authenticated
  USING (public.current_user_profile_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.current_user_profile_role() IN ('admin', 'superadmin'));

COMMIT;
