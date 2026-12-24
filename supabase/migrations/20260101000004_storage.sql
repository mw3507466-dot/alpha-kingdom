-- Storage buckets and policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp']),
  ('guild-logos', 'guild-logos', true, 2097152, array['image/jpeg','image/png','image/webp','image/svg+xml']),
  ('report-evidence', 'report-evidence', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy avatars_read on storage.objects for select to anon, authenticated using (bucket_id = 'avatars');
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy logos_read on storage.objects for select to anon, authenticated using (bucket_id = 'guild-logos');
create policy logos_write on storage.objects for all to authenticated
  using (bucket_id = 'guild-logos' and public.has_permission('guilds.edit'))
  with check (bucket_id = 'guild-logos' and public.has_permission('guilds.edit'));

-- Evidence stays private: uploader may add to own folder; only report reviewers may read.
create policy evidence_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'report-evidence' and (storage.foldername(name))[1] = auth.uid()::text);
create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'report-evidence' and public.has_permission('reports.view'));
