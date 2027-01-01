BEGIN;

CREATE TABLE IF NOT EXISTS public.listening_sets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  description text,
  topic text,
  hsk_level integer CHECK (hsk_level BETWEEN 1 AND 9),
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.listening_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  set_id uuid NOT NULL REFERENCES public.listening_sets(id) ON DELETE CASCADE,
  question_index integer NOT NULL CHECK (question_index >= 1),
  question_json jsonb NOT NULL
    CHECK (jsonb_typeof(question_json) = 'object'),
  answers_json jsonb NOT NULL
    CHECK (jsonb_typeof(answers_json) = 'object'),
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT listening_questions_set_question_key UNIQUE (set_id, question_index)
);

-- The table may have been created manually with a text HSK column.
ALTER TABLE public.listening_sets
  ALTER COLUMN hsk_level TYPE integer
  USING NULLIF(btrim(hsk_level::text), '')::integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.listening_sets'::regclass
      AND conname = 'listening_sets_hsk_level_check'
  ) THEN
    ALTER TABLE public.listening_sets
      ADD CONSTRAINT listening_sets_hsk_level_check
      CHECK (hsk_level BETWEEN 1 AND 9);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS listening_sets_published_order_idx
  ON public.listening_sets (sort_order, title)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS listening_questions_published_order_idx
  ON public.listening_questions (set_id, question_index)
  WHERE is_published = true;

DROP TRIGGER IF EXISTS listening_sets_set_updated_at ON public.listening_sets;
CREATE TRIGGER listening_sets_set_updated_at
  BEFORE UPDATE ON public.listening_sets
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS listening_questions_set_updated_at ON public.listening_questions;
CREATE TRIGGER listening_questions_set_updated_at
  BEFORE UPDATE ON public.listening_questions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.listening_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listening_questions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.listening_sets, public.listening_questions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.listening_sets, public.listening_questions TO authenticated;
GRANT ALL ON public.listening_sets, public.listening_questions TO service_role;

DROP POLICY IF EXISTS listening_sets_read_published ON public.listening_sets;
CREATE POLICY listening_sets_read_published
  ON public.listening_sets
  FOR SELECT TO authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS listening_sets_admin_manage ON public.listening_sets;
CREATE POLICY listening_sets_admin_manage
  ON public.listening_sets
  FOR ALL TO authenticated
  USING (public.current_user_profile_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.current_user_profile_role() IN ('admin', 'superadmin'));

-- Questions contain answers_json.correct_key. Keep direct table access admin-only;
-- learner delivery and grading must use a server action or a safe RPC.
DROP POLICY IF EXISTS listening_questions_admin_manage ON public.listening_questions;
CREATE POLICY listening_questions_admin_manage
  ON public.listening_questions
  FOR ALL TO authenticated
  USING (public.current_user_profile_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.current_user_profile_role() IN ('admin', 'superadmin'));

COMMENT ON TABLE public.listening_sets IS
  'Published packages for listening practice; one session contains 10 questions.';
COMMENT ON TABLE public.listening_questions IS
  'Listening questions with dialogue JSON and answer JSON. Direct access is admin-only because answers_json contains the answer key.';

COMMIT;
