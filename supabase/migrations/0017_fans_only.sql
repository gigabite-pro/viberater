-- A creator's fans are people who came in through them: signed up via their Vibe Pass
-- (users.creator_id) or have a Stan edge pointing at them (fan -> creator). Bump/calendar
-- friends are NOT fans (they were being counted, texted about events and fed into DNA).
create or replace function fans_of(p_creator uuid)
returns table (id uuid)
language sql stable as $$
  select u.id from users u where u.creator_id = p_creator
  union
  select e.a from edges e where e.b = p_creator and e.source = 'stan';
$$;
