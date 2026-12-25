create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) > 0),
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
  unique (group_id, hand_key)
);

create index hands_group_created_idx on public.hands (group_id, created_at desc);
create index hands_group_owner_idx on public.hands (group_id, owner_id);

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
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_members'
    ) then
      execute 'alter publication supabase_realtime add table public.group_members';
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

create policy "Owners can delete their own hands"
on public.hands for delete to authenticated
using (owner_id = auth.uid() and public.is_group_member(group_id));

grant select, update on public.profiles to authenticated;
grant select on public.groups, public.group_members to authenticated;
grant select, insert, delete on public.hands to authenticated;
revoke all on function public.is_group_member(uuid) from public;
revoke all on function public.shares_group_with(uuid) from public;
revoke all on function public.create_group(text) from public;
revoke all on function public.join_group(text) from public;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.shares_group_with(uuid) to authenticated;
grant execute on function public.create_group(text) to authenticated;
grant execute on function public.join_group(text) to authenticated;
