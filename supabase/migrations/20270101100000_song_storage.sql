-- OG BOT's song storage was missed when the database moved to the hub: new songs had nowhere to be saved.
-- Applied on the hub 1 Jan 2027. Both private. No rule for song-files: only the site's own server can read or write it.
insert into storage.buckets (id, name, public, file_size_limit) values
  ('song-files', 'song-files', false, 52428800),
  ('beats', 'beats', false, 20971520)
on conflict (id) do nothing;

drop policy if exists "og_bot own beats" on storage.objects;
create policy "og_bot own beats" on storage.objects for all to authenticated
using (bucket_id = 'beats' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'beats' and (storage.foldername(name))[1] = (select auth.uid())::text);
