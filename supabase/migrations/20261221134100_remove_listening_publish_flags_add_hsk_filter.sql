BEGIN;

ALTER TABLE public.listening_sets
  ADD COLUMN IF NOT EXISTS hsk_level integer;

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

-- The three existing HSK 1 practice packs use sort_order 1 through 3.
UPDATE public.listening_sets
SET hsk_level = 1
WHERE sort_order IN (1, 2, 3)
  AND hsk_level IS NULL;

DROP POLICY IF EXISTS listening_sets_read_published ON public.listening_sets;
DROP POLICY IF EXISTS listening_sets_read_all ON public.listening_sets;
CREATE POLICY listening_sets_read_all
  ON public.listening_sets
  FOR SELECT TO authenticated
  USING (true);

DROP INDEX IF EXISTS public.listening_sets_published_order_idx;
DROP INDEX IF EXISTS public.listening_questions_published_order_idx;

ALTER TABLE public.listening_sets
  DROP COLUMN IF EXISTS is_published;
ALTER TABLE public.listening_questions
  DROP COLUMN IF EXISTS is_published;

COMMIT;
