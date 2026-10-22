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
