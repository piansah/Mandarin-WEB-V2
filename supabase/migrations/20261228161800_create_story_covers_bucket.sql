-- Create public bucket for story book covers (04-membaca-cerita-plan.md)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'story-covers',
  'story-covers',
  true,
  5242880, -- 5 MB
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public buckets serve files via public URL without a broad SELECT policy on storage.objects.
drop policy if exists "story_covers_public_read" on storage.objects;

-- Admin-only insert/update/delete
drop policy if exists "story_covers_admin_insert" on storage.objects;
create policy "story_covers_admin_insert" on storage.objects
  for insert with check (
    bucket_id = 'story-covers'
    and exists (
      select 1 from public.user_profile up
      where up.user_id = auth.uid() and up.role = 'admin'
    )
  );

drop policy if exists "story_covers_admin_update" on storage.objects;
create policy "story_covers_admin_update" on storage.objects
  for update using (
    bucket_id = 'story-covers'
    and exists (
      select 1 from public.user_profile up
      where up.user_id = auth.uid() and up.role = 'admin'
    )
  )
  with check (
    bucket_id = 'story-covers'
    and exists (
      select 1 from public.user_profile up
      where up.user_id = auth.uid() and up.role = 'admin'
    )
  );

drop policy if exists "story_covers_admin_delete" on storage.objects;
create policy "story_covers_admin_delete" on storage.objects
  for delete using (
    bucket_id = 'story-covers'
    and exists (
      select 1 from public.user_profile up
      where up.user_id = auth.uid() and up.role = 'admin'
    )
  );
