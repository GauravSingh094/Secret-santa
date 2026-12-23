-- Secret Santa: paste into the Supabase SQL editor and run once.
-- The browser never touches the tables. It can only call the four functions at the bottom,
-- and none of them returns a full list of pairs.

create table public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  budget      text not null,
  date        date not null,
  admin_token text not null,                 -- lets the organizer (and nobody else) redraw
  created_at  timestamptz not null default now()
);

create table public.participants (
  id          uuid primary key,
  group_id    uuid not null references public.groups on delete cascade,
  name        text not null,
  token       text not null unique,
  gives_to_id uuid not null references public.participants on delete cascade deferrable initially deferred,
  seen_at     timestamptz,
  check (gives_to_id <> id),                 -- nobody gets themselves
  unique (group_id, gives_to_id)             -- nobody is received twice
);
create unique index participants_name_once on public.participants (group_id, lower(name));

-- RLS on with no policies: direct reads and writes are refused.
alter table public.groups enable row level security;
alter table public.participants enable row level security;
revoke all on public.groups, public.participants from public, anon, authenticated;

-- Two random UUIDs = 244 random bits, 64 hex characters.
create function public.ss_token() returns text language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;

-- Internal: validates names, draws one cycle, checks it, saves it, returns [{name, token}] in the order typed.
create function public.ss_draw(p_group uuid, p_names text[]) returns json
language plpgsql set search_path = '' as $$
declare
  names text[];
  n int;
  ok boolean := false;
begin
  select array_agg(btrim(regexp_replace(x, '\s+', ' ', 'g')) order by i) into names
    from unnest(p_names) with ordinality u(x, i);
  n := coalesce(cardinality(names), 0);
  if n < 3 or n > 100 then raise exception 'Add between 3 and 100 people.'; end if;
  if exists (select 1 from unnest(names) x where coalesce(x, '') = '' or length(x) > 40) then
    raise exception 'Every name needs 1 to 40 characters.'; end if;
  if (select count(distinct lower(x)) from unnest(names) x) <> n then
    raise exception 'Each name can only be added once.'; end if;

  for attempt in 1..5 loop
    delete from public.participants where group_id = p_group;
    -- shuffle, then person[i] gives to person[i+1] and the last gives to the first
    with people as (
      select gen_random_uuid() as id, x as name, gen_random_uuid() as shuffle from unnest(names) x
    )
    insert into public.participants (id, group_id, name, token, gives_to_id)
    select id, p_group, name, public.ss_token(),
           coalesce(lead(id) over w, first_value(id) over w)
      from people window w as (order by shuffle);

    select count(distinct gives_to_id) = n and count(*) = n and bool_and(gives_to_id <> id) into ok
      from public.participants where group_id = p_group;
    exit when ok;
  end loop;
  if not ok then raise exception 'The draw failed its check. Please try again.'; end if;

  return (select json_agg(json_build_object('name', p.name, 'token', p.token) order by u.i)
            from unnest(names) with ordinality u(x, i)
            join public.participants p on p.group_id = p_group and p.name = u.x);
end $$;

create function public.ss_check_details(p_name text, p_budget text, p_date date) returns void
language plpgsql set search_path = '' as $$
begin
  if coalesce(length(btrim(p_name)), 0) not between 1 and 60 then raise exception 'Give the group a name.'; end if;
  if coalesce(length(btrim(p_budget)), 0) not between 1 and 40 then raise exception 'Set a gift budget.'; end if;
  if p_date is null then raise exception 'Pick an exchange date.'; end if;
end $$;

-- 1. Organizer: create the group and draw.
create function public.create_group(p_name text, p_budget text, p_date date, p_names text[]) returns json
language plpgsql security definer set search_path = '' as $$
declare g public.groups;
begin
  perform public.ss_check_details(p_name, p_budget, p_date);
  insert into public.groups (name, budget, date, admin_token)
    values (btrim(p_name), btrim(p_budget), p_date, public.ss_token()) returning * into g;
  return json_build_object('group_id', g.id, 'admin_token', g.admin_token, 'links', public.ss_draw(g.id, p_names));
end $$;

-- 2. Organizer: the only way to change a drawn group. Replaces every pair and every link.
create function public.redraw_group(p_group uuid, p_admin text, p_name text, p_budget text, p_date date, p_names text[]) returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ss_check_details(p_name, p_budget, p_date);
  update public.groups set name = btrim(p_name), budget = btrim(p_budget), date = p_date
    where id = p_group and admin_token = p_admin;
  if not found then raise exception 'This group can only be redrawn by its organizer.'; end if;
  return json_build_object('group_id', p_group, 'admin_token', p_admin, 'links', public.ss_draw(p_group, p_names));
end $$;

-- 3. Participant: only the receiver for this token. Null when the token is unknown.
create function public.reveal(p_token text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', me.name, 'receiver', r.name, 'group', g.name,
                           'budget', g.budget, 'date', g.date, 'seen', me.seen_at is not null)
    from public.participants me
    join public.participants r on r.id = me.gives_to_id
    join public.groups g on g.id = me.group_id
   where me.token = p_token
$$;

-- 4. Participant: remember that they looked.
create function public.mark_seen(p_token text) returns void
language sql security definer set search_path = '' as $$
  update public.participants set seen_at = coalesce(seen_at, now()) where token = p_token
$$;

revoke execute on function public.ss_token(), public.ss_draw(uuid, text[]), public.ss_check_details(text, text, date)
  from public, anon, authenticated;
grant execute on function
  public.create_group(text, text, date, text[]),
  public.redraw_group(uuid, text, text, text, date, text[]),
  public.reveal(text), public.mark_seen(text) to anon, authenticated;
