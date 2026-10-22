-- DRY RUN for supabase/migrations/20261103120000_rematch_court.sql.
-- Safe in the SQL Editor: ends with an error on purpose, so nothing is saved.

begin;
-- Rematch on the same court (owner's request, 2026-10-22).
--
-- "Round 2": the four on a court want to play again right away, without
-- resting and without giving the court to the match waiting in Up Next
-- ("sila na agad"). Finish Game can't do that: it gives the freed court to Up
-- Next. rematch_court does it in one step:
--   * the current match on that court is completed (same double-tap guard as
--     finish_game: p_match_id must be the match the organizer saw),
--   * a new match with the same teams (same sides and slots) starts on the
--     same court; private.apply_match_start does the usual: next match number,
--     pair memory, games played +1, game rate billed ("Game rate for match #N"),
--     idle players rest one game less, these players move to the end of the line,
--   * their rest counter is 0 (they play now), Up Next is left untouched.
-- Returns {court_no, match_no}.

create function public.rematch_court(p_queue_id uuid, p_court_no integer, p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_queue public.queues;
  v_old public.matches;
  v_new_id uuid;
  v_match_no integer;
begin
  v_queue := private.lock_owned_queue(p_queue_id);

  if p_court_no is null or p_court_no < 1 or p_court_no > v_queue.court_count then
    raise exception 'Court not found' using errcode = 'P0001';
  end if;

  select * into v_old
  from public.matches
  where queue_id = p_queue_id and status = 'started' and court_no = p_court_no;
  if not found then
    raise exception 'Court is not occupied' using errcode = 'P0001';
  end if;
  if p_match_id is null or v_old.id <> p_match_id then
    raise exception 'This court already changed. Please check the courts again.' using errcode = 'P0001';
  end if;

  update public.matches
  set status = 'completed', completed_at = now()
  where id = v_old.id;

  insert into public.matches (queue_id, status, court_no, started_at, balance_text, explanation, queue_length)
  values (
    p_queue_id, 'started', p_court_no, now(), v_old.balance_text, 'Rematch: the same teams again.',
    (select count(*) from public.matches where queue_id = p_queue_id and status = 'queued')
  )
  returning id into v_new_id;

  -- Same sides and slots; name and skill as they are now.
  insert into public.match_players (match_id, queue_id, player_id, team, slot, player_name, player_skill)
  select v_new_id, p_queue_id, p.id, mp.team, mp.slot, p.name, p.skill
  from public.match_players mp
  join public.players p on p.id = mp.player_id
  where mp.match_id = v_old.id;

  update public.players
  set rest_games_needed = 0
  where id in (select player_id from public.match_players where match_id = v_new_id);

  v_match_no := private.apply_match_start(p_queue_id, v_new_id);
  perform private.touch_queue(p_queue_id);

  return jsonb_build_object('court_no', p_court_no, 'match_no', v_match_no);
end;
$$;

revoke all on function public.rematch_court(uuid, integer, uuid) from public, anon;
grant execute on function public.rematch_court(uuid, integer, uuid) to authenticated;

-- ===================== TESTS (12 checks) =====================
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a5', 'rematch-a@example.invalid'),
  ('00000000-0000-0000-0000-0000000000b5', 'rematch-b@example.invalid');
create temp table results (n serial, check_name text, value text) on commit drop;
grant all on results to anon, authenticated; grant all on sequence results_n_seq to anon, authenticated;
create temp table ids (name text, q uuid, m uuid) on commit drop;
grant all on ids to anon, authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}', true);
insert into ids (name, q) select 'q', public.create_queue('Rematch', 'doubles', 0, 20);

do $d$
declare v_q uuid := (select ids.q from ids where ids.name = 'q'); r jsonb; v_ids bigint[]; v_ver bigint; v_old uuid;
begin
  perform public.update_queue_settings(v_q, null, null, null, 1);
  perform public.add_players(v_q, '[{"name":"Ana","skill":"beginner"},{"name":"Ben","skill":"beginner"},{"name":"Cy","skill":"beginner"},{"name":"Dan","skill":"beginner"},{"name":"Eve","skill":"beginner"},{"name":"Fay","skill":"beginner"},{"name":"Gil","skill":"beginner"},{"name":"Hal","skill":"beginner"}]', true);
  select array_agg(id order by id) into v_ids from public.players where queue_id = v_q;
  -- Ana + Ben vs Cy + Dan on court 1; Eve + Fay vs Gil + Hal wait in Up Next.
  perform public.create_match(v_q, (select version from public.queues where id = v_q), array[v_ids[1], v_ids[2]], array[v_ids[3], v_ids[4]], 'Perfectly balanced!', 'test');
  perform public.create_match(v_q, (select version from public.queues where id = v_q), array[v_ids[5], v_ids[6]], array[v_ids[7], v_ids[8]], 'Perfectly balanced!', 'test');
  v_old := (select id from public.matches where queue_id = v_q and status = 'started');
  v_ver := (select version from public.queues where id = v_q);

  r := public.rematch_court(v_q, 1, v_old);
  insert into results(check_name, value) values ('rematch (expect court 1, match 2)', r::text);
  insert into results(check_name, value) values ('old match completed', (select status::text from public.matches where id = v_old));
  insert into results(check_name, value) values ('same teams, same sides on court 1 (expect 1:Ana,1:Ben,2:Cy,2:Dan)',
    (select string_agg(mp.team || ':' || mp.player_name, ',' order by mp.team, mp.slot)
     from public.matches m join public.match_players mp on mp.match_id = m.id
     where m.queue_id = v_q and m.status = 'started' and m.court_no = 1));
  insert into results(check_name, value) values ('Up Next untouched (expect 1 queued, still waiting: Eve,Fay,Gil,Hal)',
    (select count(*) from public.matches where queue_id = v_q and status = 'queued')::text || ' | '
    || (select string_agg(name, ',' order by name) from public.players where queue_id = v_q and is_waiting_match));
  insert into results(check_name, value) values ('players: playing, 2 games, rest 0',
    (select string_agg(name || ':' || is_playing || '/' || games_played || '/' || rest_games_needed, ', ' order by name)
     from public.players where queue_id = v_q and id = any(v_ids[1:4])));
  insert into results(check_name, value) values ('billing: game rate per match (expect Ana 20 #1, 20 #2)',
    (select string_agg(amount || ' "' || note || '"', ', ' order by id) from public.ledger_entries where queue_id = v_q and player_name = 'Ana'));
  insert into results(check_name, value) values ('version bumped', ((select version from public.queues where id = v_q) > v_ver)::text);

  -- Old match id again (double tap): refused.
  begin perform public.rematch_court(v_q, 1, v_old); insert into results(check_name, value) values ('rematch with old match id', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('rematch with old match id (expect refused)', sqlerrm); end;
  -- No such court.
  begin perform public.rematch_court(v_q, 2, v_old); insert into results(check_name, value) values ('court 2 of 1', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('court 2 of 1 (expect refused)', sqlerrm); end;
  -- Finish it: the court then holds the Up Next match, so a rematch of the finished one is refused.
  perform public.finish_game(v_q, 1, (select id from public.matches where queue_id = v_q and status = 'started'));
  begin perform public.rematch_court(v_q, 1, v_old); insert into results(check_name, value) values ('after finish, Up Next took the court', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('after finish, Up Next took the court (expect refused)', sqlerrm); end;
  update ids set m = (select id from public.matches where queue_id = v_q and status = 'started') where ids.name = 'q';
end $d$;

-- Another organizer and an anonymous visitor can't.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b5","role":"authenticated"}', true);
do $d$
begin
  begin perform public.rematch_court((select q from ids), 1, (select m from ids)); insert into results(check_name, value) values ('other organizer', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('other organizer (expect refused)', sqlerrm); end;
end $d$;
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $d$
begin
  begin perform public.rematch_court((select q from ids), 1, (select m from ids)); insert into results(check_name, value) values ('anon', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('anon (expect refused)', sqlerrm); end;
end $d$;

reset role;
do $$
declare v_report text;
begin
  select string_agg(n || '. ' || check_name || ' => ' || value, E'\n' order by n) into v_report from results;
  raise exception E'DRY RUN RESULTS (nothing was saved):\n%', v_report;
end $$;