BEGIN;

ALTER TABLE public.user_scores
  DROP CONSTRAINT IF EXISTS user_scores_type_check;

-- Module quizzes previously shared `quiz` with daily flashcard quizzes.
-- Move only rows explicitly marked as module quiz scores before introducing
-- the dedicated score type.
UPDATE public.user_scores
SET type = 'modul_quiz'
WHERE type = 'quiz'
  AND meta ->> 'module_quiz' = 'true';

ALTER TABLE public.user_scores
  ADD CONSTRAINT user_scores_type_check CHECK (
    type = ANY (ARRAY[
      'quiz'::text,
      'modul_quiz'::text,
      'kal'::text,
      'hanzi'::text,
      'grammar'::text,
      'cerita'::text,
      'fc_session'::text,
      'nada_session'::text,
      'speaking_session'::text,
      'cerita_quiz'::text,
      'lesson'::text,
      'tulis_session'::text,
      'nada_word'::text,
      'modul'::text,
      'minigame_snake'::text,
      'minigame_match'::text,
      'minigame_speedrun'::text,
      'listening_session'::text
    ])
  );

COMMIT;
