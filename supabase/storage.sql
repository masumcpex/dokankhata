-- ============================================================================
-- Image storage (logo, cover, product photos, customer photos)
-- Run AFTER schema.sql, in Supabase -> SQL Editor.
-- Files live at:  shop-assets/<shop_id>/<anything>.jpg
-- Anyone can VIEW a photo by its URL (it is a public bucket); only members of
-- that shop can UPLOAD / CHANGE / DELETE inside their own <shop_id>/ folder.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-assets', 'shop-assets', true, 1048576, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

create policy "shop assets: upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'shop-assets'
              and public.has_role(((storage.foldername(name))[1])::uuid, array['owner','manager','staff']));

create policy "shop assets: replace own folder" on storage.objects for update to authenticated
  using (bucket_id = 'shop-assets'
         and public.has_role(((storage.foldername(name))[1])::uuid, array['owner','manager','staff']));

create policy "shop assets: delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'shop-assets'
         and public.has_role(((storage.foldername(name))[1])::uuid, array['owner','manager']));
