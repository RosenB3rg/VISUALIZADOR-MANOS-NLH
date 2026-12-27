create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (length(body) <= 2000),
  hand_key text,
  created_at timestamptz not null default now(),
  check (length(trim(body)) > 0 or hand_key is not null)
);

create index if not exists chat_messages_group_created_idx
on public.chat_messages (group_id, created_at);

alter table public.chat_messages enable row level security;

drop policy if exists "Members can read group chat messages" on public.chat_messages;
create policy "Members can read group chat messages"
on public.chat_messages for select to authenticated
using (public.is_group_member(group_id));

drop policy if exists "Members can send group chat messages" on public.chat_messages;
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

grant select, insert on public.chat_messages to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'chat_messages'
    ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end;
$$;
