do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.hands'::regclass
      and conname = 'hands_id_group_id_key'
  ) then
    alter table public.hands
      add constraint hands_id_group_id_key unique (id, group_id);
  end if;
end;
$$;

create table if not exists public.hand_owners (
  group_id uuid not null,
  hand_id uuid not null,
  owner_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (group_id, hand_id, owner_id),
  constraint hand_owners_hand_group_fkey
    foreign key (hand_id, group_id)
    references public.hands (id, group_id) on delete cascade,
  constraint hand_owners_group_owner_fkey
    foreign key (group_id, owner_id)
    references public.group_members (group_id, user_id) on delete cascade
);

create index if not exists hand_owners_group_owner_idx
on public.hand_owners (group_id, owner_id);

insert into public.hand_owners (group_id, hand_id, owner_id)
select group_id, id, owner_id
from public.hands
on conflict (group_id, hand_id, owner_id) do nothing;

alter table public.hand_owners enable row level security;

drop policy if exists "Members can read hand ownership in their groups" on public.hand_owners;
create policy "Members can read hand ownership in their groups"
on public.hand_owners for select to authenticated
using (public.is_group_member(group_id));

drop policy if exists "Members can attribute hands to themselves" on public.hand_owners;
create policy "Members can attribute hands to themselves"
on public.hand_owners for insert to authenticated
with check (owner_id = auth.uid() and public.is_group_member(group_id));

drop policy if exists "Members can remove their own hand attribution" on public.hand_owners;

drop policy if exists "Owners can delete their own hands" on public.hands;
revoke delete on public.hands from authenticated;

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

revoke delete on public.hand_owners from authenticated;
grant select, insert on public.hand_owners to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'hand_owners'
    ) then
    alter publication supabase_realtime add table public.hand_owners;
  end if;
end;
$$;
