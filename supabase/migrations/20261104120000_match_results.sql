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
