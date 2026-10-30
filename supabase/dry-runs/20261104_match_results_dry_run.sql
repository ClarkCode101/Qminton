-- DRY RUN for supabase/migrations/20261104120000_match_results.sql.
-- Safe in the SQL Editor: ends with an error on purpose, so nothing is saved.

begin;
-- Match results / win stats (owner's request, 2026-10-30).
--
-- The organizer records who won when a game ends: the court card's
-- "Team 1 won" / "Team 2 won" buttons finish the game AND save the winner
-- (one tap, like Finish Game). "Finish without result" saves no winner.
-- A wrong tap can be fixed later in the Match Log (set_match_winner).
-- The leaderboard (wins, W-L) is computed in the browser from finished
-- matches; the organizer can already read matches + match_players (RLS).
--
--   * matches.winner_team: 1 or 2, only on a completed match (null = no result).
--   * finish_game + rematch_court get an optional p_winner_team (default null,
--     so old calls behave exactly as before). Both bodies are otherwise the
--     same as in 20261023120000_finish_and_reset.sql / 20261103120000_rematch_court.sql.
--     Adding a parameter changes the signature, so the old versions are dropped.
--   * set_match_winner(queue, match, winner or null): only finished matches.

alter table public.matches
  add column winner_team smallint,
  add constraint matches_winner_team_check check (winner_team in (1, 2)),
  add constraint matches_winner_only_completed check (winner_team is null or status = 'completed');

-- ---------------------------------------------------------------------------
-- finish_game (+ p_winner_team)
-- ---------------------------------------------------------------------------
drop function public.finish_game(uuid, integer, uuid);

create function public.finish_game(
  p_queue_id uuid,
  p_court_no integer,
  p_match_id uuid default null,
  p_winner_team integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_queue public.queues;
  v_match public.matches;
  v_game_ids bigint[];
  v_players_per_game integer;
  v_non_freed_available integer;
  v_rest integer;
  v_started_next boolean;
begin
  v_queue := private.lock_owned_queue(p_queue_id);

  if p_court_no is null or p_court_no < 1 or p_court_no > v_queue.court_count then
    raise exception 'Court not found' using errcode = 'P0001';
  end if;
  if p_winner_team is not null and p_winner_team not in (1, 2) then
    raise exception 'Winner must be Team 1 or Team 2' using errcode = 'P0001';
  end if;

  select * into v_match
  from public.matches
  where queue_id = p_queue_id and status = 'started' and court_no = p_court_no;

  if not found then
    raise exception 'Court is not occupied' using errcode = 'P0001';
  end if;
  if p_match_id is not null and v_match.id <> p_match_id then
    raise exception 'This court already changed. Please check the courts again.' using errcode = 'P0001';
  end if;

  select array_agg(player_id) into v_game_ids from public.match_players where match_id = v_match.id;
  v_players_per_game := case when v_queue.game_mode = 'singles' then 2 else 4 end;

  -- Everyone not in this game and not on another court (includes Up Next and,
  -- like the old code, players on break).
  select count(*) into v_non_freed_available
  from public.players
  where queue_id = p_queue_id
    and removed_at is null
    and not (id = any(v_game_ids))
    and not is_playing;

  v_rest := v_non_freed_available / v_players_per_game;

  if v_rest < 1 and (
    exists (
      select 1 from public.matches
      where queue_id = p_queue_id and status = 'started' and court_no <> p_court_no
    )
    or exists (select 1 from public.matches where queue_id = p_queue_id and status = 'queued')
  ) then
    v_rest := 1;
  end if;

  update public.matches
  set status = 'completed', completed_at = now(), winner_team = p_winner_team
  where id = v_match.id;

  update public.players
  set is_playing = false, rest_games_needed = v_rest
  where id = any(v_game_ids);

  v_started_next := private.start_next_pending(p_queue_id, p_court_no);
  perform private.touch_queue(p_queue_id);

  if v_started_next then
    return jsonb_build_object(
      'message', 'Court finished; next queued match started',
      'rest_games_needed', v_rest,
      'queued_remaining', (select count(*) from public.matches where queue_id = p_queue_id and status = 'queued')
    );
  end if;

  return jsonb_build_object(
    'message', 'Court is now available',
    'rest_games_needed', v_rest,
    'queued_remaining', 0
  );
end;
$$;

revoke all on function public.finish_game(uuid, integer, uuid, integer) from public, anon;
grant execute on function public.finish_game(uuid, integer, uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- rematch_court (+ p_winner_team = who won the round that just ended)
-- ---------------------------------------------------------------------------
drop function public.rematch_court(uuid, integer, uuid);

create function public.rematch_court(
  p_queue_id uuid,
  p_court_no integer,
  p_match_id uuid,
  p_winner_team integer default null
)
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
  if p_winner_team is not null and p_winner_team not in (1, 2) then
    raise exception 'Winner must be Team 1 or Team 2' using errcode = 'P0001';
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
  set status = 'completed', completed_at = now(), winner_team = p_winner_team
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

revoke all on function public.rematch_court(uuid, integer, uuid, integer) from public, anon;
grant execute on function public.rematch_court(uuid, integer, uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- set_match_winner: fix or clear the result of a finished match (Match Log)
-- ---------------------------------------------------------------------------
create function public.set_match_winner(p_queue_id uuid, p_match_id uuid, p_winner_team integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.matches;
begin
  perform private.lock_owned_queue(p_queue_id);

  if p_winner_team is not null and p_winner_team not in (1, 2) then
    raise exception 'Winner must be Team 1 or Team 2' using errcode = 'P0001';
  end if;

  select * into v_match from public.matches where id = p_match_id and queue_id = p_queue_id;
  if not found then
    raise exception 'Match not found' using errcode = 'P0001';
  end if;
  if v_match.status <> 'completed' then
    raise exception 'Only finished matches can have a winner' using errcode = 'P0001';
  end if;

  if v_match.winner_team is distinct from p_winner_team then
    update public.matches set winner_team = p_winner_team where id = p_match_id;
    perform private.touch_queue(p_queue_id);
  end if;
end;
$$;

revoke all on function public.set_match_winner(uuid, uuid, integer) from public, anon;
grant execute on function public.set_match_winner(uuid, uuid, integer) to authenticated;

-- ===================== TESTS (13 checks) =====================
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a6', 'results-a@example.invalid'),
  ('00000000-0000-0000-0000-0000000000b6', 'results-b@example.invalid');
create temp table results (n serial, check_name text, value text) on commit drop;
grant all on results to anon, authenticated; grant all on sequence results_n_seq to anon, authenticated;
create temp table ids (name text, q uuid, m uuid) on commit drop;
grant all on ids to anon, authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}', true);
insert into ids (name, q) select 'q', public.create_queue('Results', 'doubles', 0, 0);

do $d$
declare v_q uuid := (select ids.q from ids where ids.name = 'q'); v_ids bigint[]; v_m uuid; v_ver bigint;
begin
  perform public.update_queue_settings(v_q, null, null, null, 1);
  perform public.add_players(v_q, '[{"name":"Ana","skill":"beginner"},{"name":"Ben","skill":"beginner"},{"name":"Cy","skill":"beginner"},{"name":"Dan","skill":"beginner"},{"name":"Eve","skill":"beginner"},{"name":"Fay","skill":"beginner"},{"name":"Gil","skill":"beginner"},{"name":"Hal","skill":"beginner"}]', true);
  select array_agg(id order by id) into v_ids from public.players where queue_id = v_q;
  -- #1 Ana + Ben vs Cy + Dan on court 1; #2 Eve + Fay vs Gil + Hal in Up Next.
  perform public.create_match(v_q, (select version from public.queues where id = v_q), array[v_ids[1], v_ids[2]], array[v_ids[3], v_ids[4]], 'x', 'test');
  perform public.create_match(v_q, (select version from public.queues where id = v_q), array[v_ids[5], v_ids[6]], array[v_ids[7], v_ids[8]], 'x', 'test');

  -- Winner 3: refused, nothing changes.
  v_m := (select id from public.matches where queue_id = v_q and status = 'started');
  begin perform public.finish_game(v_q, 1, v_m, 3); insert into results(check_name, value) values ('finish with winner 3', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('finish with winner 3 (expect refused)', sqlerrm); end;

  -- Team 2 won #1: saved, and Up Next took the court as before.
  perform public.finish_game(v_q, 1, v_m, 2);
  insert into results(check_name, value) values ('#1 finished, winner (expect completed/2)',
    (select status || '/' || coalesce(winner_team::text, 'null') from public.matches where id = v_m));
  insert into results(check_name, value) values ('Up Next started on court 1 (expect 1)',
    (select count(*) from public.matches where queue_id = v_q and status = 'started' and court_no = 1)::text);

  -- Rematch of #2, Team 1 won round 1.
  v_m := (select id from public.matches where queue_id = v_q and status = 'started');
  perform public.rematch_court(v_q, 1, v_m, 1);
  insert into results(check_name, value) values ('rematch: round 1 (expect completed/1)',
    (select status || '/' || coalesce(winner_team::text, 'null') from public.matches where id = v_m));
  insert into results(check_name, value) values ('rematch: new match has no winner yet (expect null)',
    (select coalesce(winner_team::text, 'null') from public.matches where queue_id = v_q and status = 'started'));

  -- Old 3-argument call (no result) still works.
  v_m := (select id from public.matches where queue_id = v_q and status = 'started');
  perform public.finish_game(v_q, 1, v_m);
  insert into results(check_name, value) values ('finish without result (expect completed/null)',
    (select status || '/' || coalesce(winner_team::text, 'null') from public.matches where id = v_m));

  -- Fix it later in the Match Log, then clear it.
  v_ver := (select version from public.queues where id = v_q);
  perform public.set_match_winner(v_q, v_m, 2);
  insert into results(check_name, value) values ('set winner later (expect 2, version bumped)',
    (select winner_team::text from public.matches where id = v_m) || ', ' || ((select version from public.queues where id = v_q) > v_ver)::text);
  perform public.set_match_winner(v_q, v_m, null);
  insert into results(check_name, value) values ('clear winner (expect null)',
    (select coalesce(winner_team::text, 'null') from public.matches where id = v_m));

  -- Not on a match that isn't finished.
  perform public.create_match(v_q, (select version from public.queues where id = v_q), array[v_ids[1], v_ids[3]], array[v_ids[2], v_ids[4]], 'x', 'test');
  begin perform public.set_match_winner(v_q, (select id from public.matches where queue_id = v_q and status = 'started'), 1);
    insert into results(check_name, value) values ('winner on a running match', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('winner on a running match (expect refused)', sqlerrm); end;

  update ids set m = v_m where ids.name = 'q';
end $d$;

-- Another organizer and an anonymous visitor can't.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}', true);
do $d$
begin
  begin perform public.set_match_winner((select q from ids), (select m from ids), 1); insert into results(check_name, value) values ('other organizer', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('other organizer (expect refused)', sqlerrm); end;
end $d$;
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $d$
begin
  begin perform public.set_match_winner((select q from ids), (select m from ids), 1); insert into results(check_name, value) values ('anon', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('anon (expect refused)', sqlerrm); end;
  begin perform public.finish_game((select q from ids), 1, null, 1); insert into results(check_name, value) values ('anon finish_game', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('anon finish_game (expect refused)', sqlerrm); end;
end $d$;

-- The table itself refuses a winner on a match that isn't finished.
reset role;
do $d$
begin
  begin update public.matches set winner_team = 1 where queue_id = (select q from ids) and status = 'started';
    insert into results(check_name, value) values ('constraint: winner on running match', 'ALLOWED (bad)');
  exception when others then insert into results(check_name, value) values ('constraint: winner on running match (expect refused)', sqlerrm); end;
end $d$;

do $$
declare v_report text;
begin
  select string_agg(n || '. ' || check_name || ' => ' || value, E'\n' order by n) into v_report from results;
  raise exception E'DRY RUN RESULTS (nothing was saved):\n%', v_report;
end $$;
