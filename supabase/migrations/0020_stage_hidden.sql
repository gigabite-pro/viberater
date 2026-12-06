-- Projector graph visibility.
--   stage_hidden: left off the /stage graph (seed people, and real hackathon participants who
--                 haven't met the user yet).
--   origin:       where an account came from when it wasn't a sign-up ('devpost' = imported
--                 from the hackathon's participant list: first name only, no phone).
-- A Devpost participant appears on the graph once a bump photo is saved on an edge with them.
alter table users add column if not exists stage_hidden boolean not null default false;
alter table users add column if not exists origin text;

create or replace function reveal_on_photo() returns trigger
language plpgsql as $$
begin
  if new.photo_v > coalesce(old.photo_v, 0) then
    update users set stage_hidden = false, updated_at = now()
     where id in (new.a, new.b) and origin = 'devpost' and stage_hidden;
  end if;
  return new;
end $$;

drop trigger if exists edges_reveal_on_photo on edges;
create trigger edges_reveal_on_photo after update of photo_v on edges
  for each row execute function reveal_on_photo();
