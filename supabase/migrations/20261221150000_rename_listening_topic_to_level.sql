BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'listening_sets'
      AND column_name = 'topic'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'listening_sets'
      AND column_name = 'level'
  ) THEN
    ALTER TABLE public.listening_sets RENAME COLUMN topic TO level;
  END IF;
END;
$$;

COMMIT;
