-- The Feed: shout-outs when players hit milestones (streaks, levels, words
-- learned, battle wins, going Pro, joining). Run after accounts.sql:
-- Supabase dashboard -> SQL Editor -> New query -> paste -> Run.
--
-- The browser can't write the table directly; it posts through post_feed_event,
-- which only accepts known milestones for the signed-in account.

create table if not exists public.feed_events (
  id         bigserial primary key,
  username   text not null references public.accounts on delete cascade,
  kind       text not null check (kind in ('joined', 'streak', 'level', 'words', 'battle_win', 'pro')),
  value      int not null default 0,
  day        date not null default (now() at time zone 'America/New_York')::date,
  created_at timestamptz not null default now(),
  -- The same milestone only shows once a day (a streak can be rebuilt later).
  unique (username, kind, value, day)
);
create index if not exists feed_events_created_idx on public.feed_events (created_at desc);
alter table public.feed_events enable row level security;
revoke all on table public.feed_events from anon, authenticated;

-- Everyone who already has an account gets a "joined" shout-out on the day they joined.
insert into public.feed_events (username, kind, value, day, created_at)
select username, 'joined', 0, (created_at at time zone 'America/New_York')::date, created_at
from public.accounts
on conflict do nothing;

-- New accounts announce themselves.
create or replace function public.feed_on_join()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into feed_events (username, kind) values (new.username, 'joined') on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists accounts_feed_on_join on public.accounts;
create trigger accounts_feed_on_join after insert on public.accounts
  for each row execute function public.feed_on_join();

create or replace function public.post_feed_event(p_token uuid, p_kind text, p_value int)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_username text;
begin
  select username into v_username from account_sessions where token = p_token;
  if v_username is null then raise exception 'Not signed in'; end if;
  if not (
    (p_kind = 'streak' and p_value in (3, 7, 14, 30, 50, 100, 200, 365)) or
    (p_kind = 'words' and p_value in (10, 25, 50, 100, 250, 500, 1000)) or
    (p_kind = 'level' and p_value between 2 and 500) or
    (p_kind in ('battle_win', 'pro') and p_value = 0)
  ) then
    raise exception 'Unknown milestone';
  end if;
  insert into feed_events (username, kind, value) values (v_username, p_kind, p_value)
  on conflict do nothing;
end;
$$;

-- The latest shout-outs, newest first.
create or replace function public.feed(p_limit int default 60)
returns table (id bigint, username text, kind text, value int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select id, username, kind, value, created_at
  from feed_events
  order by created_at desc
  limit least(greatest(p_limit, 1), 200);
$$;

revoke all on function public.post_feed_event(uuid, text, int), public.feed(int) from public;
grant execute on function public.post_feed_event(uuid, text, int), public.feed(int)
  to anon, authenticated;

notify pgrst, 'reload schema';
