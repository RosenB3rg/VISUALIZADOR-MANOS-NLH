alter table public.profiles
  add column if not exists poker_name text,
  add column if not exists avatar_path text;

alter table public.profiles
  drop constraint if exists profiles_poker_name_check;

alter table public.profiles
  add constraint profiles_poker_name_check
  check (poker_name is null or length(trim(poker_name)) between 1 and 64);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('river-avatars', 'river-avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Group members can view profile avatars" on storage.objects;
create policy "Group members can view profile avatars"
on storage.objects for select to authenticated
using (
  bucket_id = 'river-avatars'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.shares_group_with(((storage.foldername(name))[1])::uuid)
  )
);

drop policy if exists "Users can upload their own profile avatars" on storage.objects;
create policy "Users can upload their own profile avatars"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'river-avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Users can update their own profile avatars" on storage.objects;
create policy "Users can update their own profile avatars"
on storage.objects for update to authenticated
using (
  bucket_id = 'river-avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'river-avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Users can delete their own profile avatars" on storage.objects;
create policy "Users can delete their own profile avatars"
on storage.objects for delete to authenticated
using (
  bucket_id = 'river-avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);
