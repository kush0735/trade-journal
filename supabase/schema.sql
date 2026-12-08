-- Trade Journal schema. Run once in Supabase: SQL Editor > New query > paste > Run.
-- Every table is locked to the signed-in user with row level security.

create table if not exists public.fills (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  key text not null,              -- "<buyFillId>-<sellFillId>", unique per fill pair
  sym text not null,              -- contract symbol, e.g. MNQZ6
  b text not null,                -- buy fill id
  s text not null,                -- sell fill id
  q numeric not null,             -- quantity
  bp numeric not null,            -- buy price
  sp numeric not null,            -- sell price
  p numeric not null,             -- gross P&L from Tradovate
  bt timestamp(0) without time zone not null,  -- bought time, ET wall clock
  st timestamp(0) without time zone not null,  -- sold time, ET wall clock
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

create table if not exists public.reviews (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  trade_id text not null,         -- entry fill id
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, trade_id)
);

create table if not exists public.days (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Newer Supabase projects don't grant table access to signed-in users by default.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.fills, public.reviews, public.days, public.settings to authenticated;

alter table public.fills enable row level security;
alter table public.reviews enable row level security;
alter table public.days enable row level security;
alter table public.settings enable row level security;

do $$
declare t text;
begin
  foreach t in array array['fills','reviews','days','settings'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Screenshot storage: a private bucket, one folder per user.
insert into storage.buckets (id, name, public)
values ('shots', 'shots', false)
on conflict (id) do nothing;

drop policy if exists "own shots read" on storage.objects;
drop policy if exists "own shots write" on storage.objects;
drop policy if exists "own shots delete" on storage.objects;
create policy "own shots read" on storage.objects for select to authenticated
  using (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own shots write" on storage.objects for insert to authenticated
  with check (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own shots delete" on storage.objects for delete to authenticated
  using (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
