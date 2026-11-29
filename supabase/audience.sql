-- Kid or adult accounts for Word of the Day. Run after hobbies.sql:
-- Supabase dashboard -> SQL Editor -> New query -> paste -> Run.
--
-- Kids get the bright, game-like look; adults get a calmer, professional one.
-- Accounts made before this existed are treated as kids, so nothing changes for them.

alter table public.accounts add column if not exists audience text not null default 'kid'
  check (audience in ('kid', 'adult'));

-- get_account now also returns the audience, so the old version has to go first.
drop function if exists public.get_account(uuid);
create function public.get_account(p_token uuid)
returns table (username text, background text, hobbies text[], audience text)
language sql stable security definer set search_path = public as $$
  select a.username, a.background, a.hobbies, a.audience
  from account_sessions s join accounts a using (username)
  where s.token = p_token;
$$;

create or replace function public.set_audience(p_token uuid, p_audience text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_audience not in ('kid', 'adult') then
    raise exception 'Pick kid or adult';
  end if;
  update accounts set audience = p_audience
  where username = (select username from account_sessions where token = p_token);
  if not found then raise exception 'Not signed in'; end if;
end;
$$;

revoke all on function public.get_account(uuid), public.set_audience(uuid, text) from public;
grant execute on function public.get_account(uuid), public.set_audience(uuid, text)
  to anon, authenticated;

notify pgrst, 'reload schema';
