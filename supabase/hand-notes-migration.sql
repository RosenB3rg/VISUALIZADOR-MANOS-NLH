create table if not exists public.hand_notes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  hand_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  street text not null check (street in ('Preflop', 'Flop', 'Turn', 'River', 'Showdown')),
  body text not null check (length(trim(body)) > 0 and length(body) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (hand_id, group_id)
    references public.hands (id, group_id) on delete cascade,
  foreign key (group_id, user_id)
    references public.group_members (group_id, user_id) on delete cascade
);

create index if not exists hand_notes_group_hand_street_idx
on public.hand_notes (group_id, hand_id, street);

alter table public.hand_notes enable row level security;

drop policy if exists "Members can read hand notes" on public.hand_notes;
create policy "Members can read hand notes"
on public.hand_notes for select to authenticated
using (public.is_group_member(group_id));

drop policy if exists "Members can add hand notes" on public.hand_notes;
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

drop policy if exists "Authors can update their hand notes" on public.hand_notes;
create policy "Authors can update their hand notes"
on public.hand_notes for update to authenticated
using (user_id = auth.uid() and public.is_group_member(group_id))
with check (user_id = auth.uid() and public.is_group_member(group_id));

drop policy if exists "Authors can delete their hand notes" on public.hand_notes;
create policy "Authors can delete their hand notes"
on public.hand_notes for delete to authenticated
using (user_id = auth.uid() and public.is_group_member(group_id));

grant select, insert, update, delete on public.hand_notes to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'hand_notes'
    ) then
      execute 'alter publication supabase_realtime add table public.hand_notes';
    end if;
  end if;
end;
$$;
