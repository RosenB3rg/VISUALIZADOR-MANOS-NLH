create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) > 0),
  poker_name text check (poker_name is null or length(trim(poker_name)) between 1 and 64),
  avatar_path text,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.hands (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  hand_key text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (group_id, hand_key),
  unique (id, group_id)
);

create table public.hand_owners (
  group_id uuid not null,
  hand_id uuid not null,
  owner_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (group_id, hand_id, owner_id),
  foreign key (hand_id, group_id) references public.hands (id, group_id) on delete cascade,
  foreign key (group_id, owner_id) references public.group_members (group_id, user_id) on delete cascade
);

create table public.hand_uploads (
  group_id uuid not null,
  hand_key text not null,
  user_id uuid not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (group_id, hand_key, user_id),
  foreign key (group_id, hand_key) references public.hands (group_id, hand_key) on delete cascade,
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade
);

create table public.hand_annotations (
  group_id uuid not null,
  hand_key text not null,
  user_id uuid not null,
  markers text[] not null default '{}',
  note text not null default '' check (char_length(note) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (group_id, hand_key, user_id),
  foreign key (group_id, hand_key) references public.hands (group_id, hand_key) on delete cascade,
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade,
  check (markers <@ array['study', 'bad_play', 'good_play']::text[])
);

create table public.hand_notes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  hand_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  street text not null check (street in ('Preflop', 'Flop', 'Turn', 'River', 'Showdown')),
  body text not null check (length(trim(body)) > 0 and length(body) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (hand_id, group_id) references public.hands (id, group_id) on delete cascade,
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade
);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (length(body) <= 2000),
  hand_key text,
  created_at timestamptz not null default now(),
  check (length(trim(body)) > 0 or hand_key is not null)
);

create index hands_group_created_idx on public.hands (group_id, created_at desc);
create index hands_group_owner_idx on public.hands (group_id, owner_id);
create index hand_owners_group_owner_idx on public.hand_owners (group_id, owner_id);
create index hand_uploads_group_user_idx on public.hand_uploads (group_id, user_id);
create index hand_annotations_group_hand_idx on public.hand_annotations (group_id, hand_key);
create index hand_notes_group_hand_street_idx on public.hand_notes (group_id, hand_id, street);
create index chat_messages_group_created_idx on public.chat_messages (group_id, created_at);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'hands'
    ) then
      execute 'alter publication supabase_realtime add table public.hands';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'hand_owners'
    ) then
      execute 'alter publication supabase_realtime add table public.hand_owners';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'hand_uploads'
    ) then
      execute 'alter publication supabase_realtime add table public.hand_uploads';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'hand_annotations'
    ) then
      execute 'alter publication supabase_realtime add table public.hand_annotations';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_members'
    ) then
      execute 'alter publication supabase_realtime add table public.group_members';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
    ) then
      execute 'alter publication supabase_realtime add table public.chat_messages';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'hand_notes'
    ) then
      execute 'alter publication supabase_realtime add table public.hand_notes';
    end if;
  end if;
end;
$$;

create or replace function public.is_group_member(target_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members
    where group_id = target_group and user_id = auth.uid()
  );
$$;

create or replace function public.shares_group_with(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = auth.uid() and theirs.user_id = target_user
  );
$$;

create or replace function public.delete_my_hand_uploads(target_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_group_member(target_group) then
    raise exception 'Debes ser miembro del grupo para quitar tus manos.';
  end if;

  delete from public.hand_owners
  where group_id = target_group and owner_id = auth.uid();

  delete from public.hand_uploads
  where group_id = target_group and user_id = auth.uid();

  delete from public.hands h
  where h.group_id = target_group
    and h.owner_id = auth.uid()
    and not exists (
      select 1 from public.hand_owners ho
      where ho.group_id = h.group_id and ho.hand_id = h.id
    );
end;
$$;

create or replace function public.create_group(group_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_group public.groups;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Debes iniciar sesión para crear un grupo.';
  end if;
  if length(trim(coalesce(group_name, ''))) = 0 then
    raise exception 'El nombre del grupo no puede estar vacío.';
  end if;

  insert into public.groups (name, owner_id)
  values (trim(group_name), current_user_id)
  returning * into created_group;

  insert into public.group_members (group_id, user_id)
  values (created_group.id, current_user_id);

  return jsonb_build_object(
    'id', created_group.id,
    'name', created_group.name,
    'invite_code', created_group.invite_code
  );
end;
$$;

create or replace function public.join_group(group_invite_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  joined_group public.groups;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Debes iniciar sesión para unirte a un grupo.';
  end if;

  select * into joined_group
  from public.groups
  where invite_code = upper(trim(coalesce(group_invite_code, '')));

  if joined_group.id is null then
    raise exception 'El código de invitación no es válido.';
  end if;

  insert into public.group_members (group_id, user_id)
  values (joined_group.id, current_user_id)
  on conflict (group_id, user_id) do nothing;

  return jsonb_build_object(
    'id', joined_group.id,
    'name', joined_group.name,
    'invite_code', joined_group.invite_code
  );
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.hands enable row level security;
alter table public.hand_owners enable row level security;
alter table public.hand_uploads enable row level security;
alter table public.hand_annotations enable row level security;
alter table public.hand_notes enable row level security;
alter table public.chat_messages enable row level security;

create policy "Users can read profiles in their groups"
on public.profiles for select to authenticated
using (id = auth.uid() or public.shares_group_with(id));

create policy "Users can update their own profile"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "Members can read their groups"
on public.groups for select to authenticated
using (public.is_group_member(id));

create policy "Users can read memberships in their groups"
on public.group_members for select to authenticated
using (user_id = auth.uid() or public.is_group_member(group_id));

create policy "Members can read hands in their groups"
on public.hands for select to authenticated
using (public.is_group_member(group_id));

create policy "Members can add their own hands"
on public.hands for insert to authenticated
with check (owner_id = auth.uid() and public.is_group_member(group_id));

create policy "Members can read hand ownership in their groups"
on public.hand_owners for select to authenticated
using (public.is_group_member(group_id));

create policy "Members can attribute hands to themselves"
on public.hand_owners for insert to authenticated
with check (owner_id = auth.uid() and public.is_group_member(group_id));

create policy "Members can read hand uploads in their groups"
on public.hand_uploads for select to authenticated
using (public.is_group_member(group_id));

create policy "Members can save their own hand uploads"
on public.hand_uploads for insert to authenticated
with check (user_id = auth.uid() and public.is_group_member(group_id));

create policy "Members can read hand annotations in their groups"
on public.hand_annotations for select to authenticated
using (public.is_group_member(group_id));

create policy "Members can create their own hand annotations"
on public.hand_annotations for insert to authenticated
with check (user_id = auth.uid() and public.is_group_member(group_id));

create policy "Members can update their own hand annotations"
on public.hand_annotations for update to authenticated
using (user_id = auth.uid() and public.is_group_member(group_id))
with check (user_id = auth.uid() and public.is_group_member(group_id));

create policy "Members can delete their own hand annotations"
on public.hand_annotations for delete to authenticated
using (user_id = auth.uid() and public.is_group_member(group_id));

create policy "Members can read hand notes"
on public.hand_notes for select to authenticated
using (public.is_group_member(group_id));

create policy "Members can add hand notes"
on public.hand_notes for insert to authenticated
with check (
  user_id = auth.uid()
  and public.is_group_member(group_id)
  and exists (
    select 1
    from public.hands
    where hands.id = hand_notes.hand_id
      and hands.group_id = hand_notes.group_id
  )
);

create policy "Authors can update their hand notes"
on public.hand_notes for update to authenticated
using (user_id = auth.uid() and public.is_group_member(group_id))
with check (user_id = auth.uid() and public.is_group_member(group_id));

create policy "Authors can delete their hand notes"
on public.hand_notes for delete to authenticated
using (user_id = auth.uid() and public.is_group_member(group_id));

create policy "Members can read group chat messages"
on public.chat_messages for select to authenticated
using (public.is_group_member(group_id));

create policy "Members can send group chat messages"
on public.chat_messages for insert to authenticated
with check (
  user_id = auth.uid()
  and public.is_group_member(group_id)
  and (
    hand_key is null
    or exists (
      select 1 from public.hands
      where hands.group_id = chat_messages.group_id
        and hands.hand_key = chat_messages.hand_key
    )
  )
);

grant select, update on public.profiles to authenticated;
grant select on public.groups, public.group_members to authenticated;
grant select, insert on public.hands to authenticated;
grant select, insert on public.hand_owners to authenticated;
grant select, insert on public.hand_uploads to authenticated;
grant select, insert, update, delete on public.hand_annotations to authenticated;
grant select, insert, update, delete on public.hand_notes to authenticated;
grant select, insert on public.chat_messages to authenticated;
revoke all on function public.is_group_member(uuid) from public;
revoke all on function public.shares_group_with(uuid) from public;
revoke all on function public.create_group(text) from public;
revoke all on function public.join_group(text) from public;
revoke all on function public.delete_my_hand_uploads(uuid) from public;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.shares_group_with(uuid) to authenticated;
grant execute on function public.create_group(text) to authenticated;
grant execute on function public.join_group(text) to authenticated;
grant execute on function public.delete_my_hand_uploads(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('river-avatars', 'river-avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Group members can view profile avatars"
on storage.objects for select to authenticated
using (
  bucket_id = 'river-avatars'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.shares_group_with(((storage.foldername(name))[1])::uuid)
  )
);

create policy "Users can upload their own profile avatars"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'river-avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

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

create policy "Users can delete their own profile avatars"
on storage.objects for delete to authenticated
using (
  bucket_id = 'river-avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);
