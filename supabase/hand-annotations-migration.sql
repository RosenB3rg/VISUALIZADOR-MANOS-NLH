create table if not exists public.hand_annotations (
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

create index if not exists hand_annotations_group_hand_idx
on public.hand_annotations (group_id, hand_key);

alter table public.hand_annotations enable row level security;

drop policy if exists "Members can read hand annotations in their groups" on public.hand_annotations;
create policy "Members can read hand annotations in their groups"
on public.hand_annotations for select to authenticated
using (public.is_group_member(group_id));

drop policy if exists "Members can create their own hand annotations" on public.hand_annotations;
create policy "Members can create their own hand annotations"
on public.hand_annotations for insert to authenticated
with check (user_id = auth.uid() and public.is_group_member(group_id));

drop policy if exists "Members can update their own hand annotations" on public.hand_annotations;
create policy "Members can update their own hand annotations"
on public.hand_annotations for update to authenticated
using (user_id = auth.uid() and public.is_group_member(group_id))
with check (user_id = auth.uid() and public.is_group_member(group_id));

drop policy if exists "Members can delete their own hand annotations" on public.hand_annotations;
create policy "Members can delete their own hand annotations"
on public.hand_annotations for delete to authenticated
using (user_id = auth.uid() and public.is_group_member(group_id));

grant select, insert, update, delete on public.hand_annotations to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'hand_annotations'
    ) then
    alter publication supabase_realtime add table public.hand_annotations;
  end if;
end;
$$;
