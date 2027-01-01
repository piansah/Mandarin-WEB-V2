-- 1. Score integrity guard on user_scores (#5)
ALTER TABLE public.user_scores
  DROP CONSTRAINT IF EXISTS user_scores_score_range_check;
ALTER TABLE public.user_scores
  ADD CONSTRAINT user_scores_score_range_check
  CHECK (score >= 0 AND (type LIKE 'minigame_%' OR score <= 100));

-- 2. Lock search_path on mutable trigger functions & revoke RPC access (#9)
ALTER FUNCTION public.modul_set_updated_at() SET search_path = '';
ALTER FUNCTION public.update_updated_at_column() SET search_path = '';
ALTER FUNCTION public._trg_quiz_sets_updated_at() SET search_path = '';
ALTER FUNCTION public._trg_kalimat_sets_updated_at() SET search_path = '';
ALTER FUNCTION public.update_updated_at() SET search_path = '';
ALTER FUNCTION public.set_updated_at() SET search_path = '';
ALTER FUNCTION public.set_user_scores_updated_at() SET search_path = '';

REVOKE EXECUTE ON FUNCTION public.prevent_unauthorized_profile_role_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_story_favorite_count() FROM PUBLIC, anon, authenticated;

-- 3. Deduplicate RLS policies & wrap auth.uid() with (select auth.uid()) (#6)
DROP POLICY IF EXISTS "owner_only" ON public.user_scores;
DROP POLICY IF EXISTS "user own scores" ON public.user_scores;
DROP POLICY IF EXISTS "user hapus sendiri" ON public.user_scores;
DROP POLICY IF EXISTS "Users can insert own scores" ON public.user_scores;
DROP POLICY IF EXISTS "user simpan sendiri" ON public.user_scores;
DROP POLICY IF EXISTS "Enable leaderboard read for authenticated users" ON public.user_scores;
DROP POLICY IF EXISTS "Users can view own scores" ON public.user_scores;
DROP POLICY IF EXISTS "user baca sendiri" ON public.user_scores;
DROP POLICY IF EXISTS "Users can update own scores" ON public.user_scores;
DROP POLICY IF EXISTS "user update sendiri" ON public.user_scores;
DROP POLICY IF EXISTS "user_scores_own_all" ON public.user_scores;
CREATE POLICY "user_scores_own_all" ON public.user_scores
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "owner_only" ON public.daily_streaks;
DROP POLICY IF EXISTS "user can insert own streaks" ON public.daily_streaks;
DROP POLICY IF EXISTS "user can select own streaks" ON public.daily_streaks;
DROP POLICY IF EXISTS "daily_streaks_own_all" ON public.daily_streaks;
CREATE POLICY "daily_streaks_own_all" ON public.daily_streaks
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "User only see own themes" ON public.personal_themes;
DROP POLICY IF EXISTS "themes: user can delete own" ON public.personal_themes;
DROP POLICY IF EXISTS "themes: user can insert own" ON public.personal_themes;
DROP POLICY IF EXISTS "themes: user can select own" ON public.personal_themes;
DROP POLICY IF EXISTS "themes: user can update own" ON public.personal_themes;
DROP POLICY IF EXISTS "personal_themes_own_all" ON public.personal_themes;
CREATE POLICY "personal_themes_own_all" ON public.personal_themes
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete their own search history" ON public.user_search_history;
DROP POLICY IF EXISTS "Users can insert their own history" ON public.user_search_history;
DROP POLICY IF EXISTS "Users can insert their own search history" ON public.user_search_history;
DROP POLICY IF EXISTS "Users can view their own history" ON public.user_search_history;
DROP POLICY IF EXISTS "Users can view their own search history" ON public.user_search_history;
DROP POLICY IF EXISTS "Users can update their own search history" ON public.user_search_history;
DROP POLICY IF EXISTS "user_search_history_own_all" ON public.user_search_history;
CREATE POLICY "user_search_history_own_all" ON public.user_search_history
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can view their own reports" ON public.bug_reports;
DROP POLICY IF EXISTS "Users can submit own bug reports" ON public.bug_reports;
DROP POLICY IF EXISTS "Insert own or anonymous bug reports" ON public.bug_reports;
CREATE POLICY "Insert own or anonymous bug reports" ON public.bug_reports
  FOR INSERT TO public
  WITH CHECK ((user_id IS NULL) OR (user_id = (select auth.uid())));

-- 4. Drop duplicate indexes & add missing FK covering indexes (#14)
DROP INDEX IF EXISTS public.idx_hanzi_key;
DROP INDEX IF EXISTS public.idx_ucp_user_review;

CREATE INDEX IF NOT EXISTS idx_bug_reports_user_id ON public.bug_reports (user_id);
CREATE INDEX IF NOT EXISTS idx_modul_bookmarks_module_id ON public.modul_bookmarks (module_id);
CREATE INDEX IF NOT EXISTS idx_modul_module_tags_tag_id ON public.modul_module_tags (tag_id);
CREATE INDEX IF NOT EXISTS idx_modul_user_progress_current_part_id ON public.modul_user_module_progress (current_part_id);
