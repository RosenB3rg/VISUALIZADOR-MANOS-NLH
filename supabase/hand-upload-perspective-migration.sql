create table if not exists public.hand_uploads (
  group_id uuid not null,
  hand_key text not null,
  user_id uuid not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (group_id, hand_key, user_id),
  foreign key (group_id, hand_key) references public.hands (group_id, hand_key) on delete cascade,
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade
);

create index if not exists hand_uploads_group_user_idx
on public.hand_uploads (group_id, user_id);

insert into public.hand_uploads (group_id, hand_key, user_id, payload, created_at)
select group_id, hand_key, owner_id, payload, created_at
from public.hands
where exists (
  select 1
  from public.group_members
  where group_members.group_id = hands.group_id
    and group_members.user_id = hands.owner_id
)
on conflict (group_id, hand_key, user_id) do nothing;

alter table public.hand_uploads enable row level security;

drop policy if exists "Members can read hand uploads in their groups" on public.hand_uploads;
create policy "Members can read hand uploads in their groups"
on public.hand_uploads for select to authenticated
using (public.is_group_member(group_id));

drop policy if exists "Members can save their own hand uploads" on public.hand_uploads;
create policy "Members can save their own hand uploads"
on public.hand_uploads for insert to authenticated
with check (user_id = auth.uid() and public.is_group_member(group_id));

grant select, insert on public.hand_uploads to authenticated;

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

revoke all on function public.delete_my_hand_uploads(uuid) from public;
grant execute on function public.delete_my_hand_uploads(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'hand_uploads'
    ) then
    alter publication supabase_realtime add table public.hand_uploads;
  end if;
end;
$$;
