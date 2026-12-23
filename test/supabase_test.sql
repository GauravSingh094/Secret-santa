-- Run on a scratch database: creates the Supabase roles, loads the schema, checks the rules.
\set ON_ERROR_STOP on
create role anon nologin; create role authenticated nologin;
alter default privileges in schema public grant all on tables to anon;       -- what Supabase does
alter default privileges in schema public grant execute on functions to anon;
\i supabase.sql
grant usage on schema public to anon;
set role anon;
do $$
declare g json; r json; l json; seen text[]; hops int; cur text; n int; names text[];
begin
  foreach n in array array[3, 4, 7, 40, 100] loop
    select array_agg('P' || i) into names from generate_series(1, n) i;
    for round in 1..10 loop
      g := public.create_group('G', '500', current_date, names);
      assert json_array_length(g->'links') = n and g::text not like '%receiver%' and g::text not like '%gives%';
      seen := '{}';
      for l in select * from json_array_elements(g->'links') loop
        assert length(l->>'token') = 64;
        r := public.reveal(l->>'token');
        assert r->>'name' = l->>'name' and r->>'receiver' <> r->>'name';
        seen := seen || (r->>'receiver');
      end loop;
      assert (select count(distinct x) from unnest(seen) x) = n, 'every person received once';
      cur := 'P1'; hops := 0;                                                -- one single cycle
      loop cur := seen[substr(cur, 2)::int]; hops := hops + 1; exit when cur = 'P1'; end loop;
      assert hops = n, 'single cycle';
    end loop;
  end loop;

  -- redraw kills old links, and needs the admin token
  perform public.redraw_group((g->>'group_id')::uuid, g->>'admin_token', 'G', '1', current_date, array['A','B','C']);
  assert public.reveal(l->>'token') is null;
  begin perform public.redraw_group((g->>'group_id')::uuid, 'nope', 'G', '1', current_date, array['A','B','C']); assert false, 'bad admin';
  exception when raise_exception then null; end;
  -- bad input
  begin perform public.create_group('G','1',current_date,array['Rahul','rahul ','C','D']); assert false, 'dup'; exception when raise_exception then null; end;
  begin perform public.create_group('G','1',current_date,array['A','  ','C']); assert false, 'blank'; exception when raise_exception then null; end;
  begin perform public.create_group('G','1',current_date,array['A','B']); assert false, 'two'; exception when raise_exception then null; end;
  begin perform public.create_group('G','1',current_date,null); assert false, 'null'; exception when raise_exception then null; end;
  -- no way round the functions
  begin perform 1 from public.participants; assert false, 'table read'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.groups; assert false, 'table read'; exception when insufficient_privilege then null; end;
  begin perform public.ss_draw(gen_random_uuid(), array['A','B','C']); assert false, 'internal fn'; exception when insufficient_privilege then null; end;
  -- seen
  g := public.create_group('G','1',current_date,array['A','B','C']); cur := g->'links'->0->>'token';
  assert (public.reveal(cur)->>'seen')::boolean = false; perform public.mark_seen(cur); assert (public.reveal(cur)->>'seen')::boolean;
end $$;
\echo ALL DATABASE CHECKS PASSED
