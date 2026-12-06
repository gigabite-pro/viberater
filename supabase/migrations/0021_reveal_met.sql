-- People added on the spot ("met someone new" in the app, origin 'met') are revealed on the
-- projector graph by their first bump photo too, like Devpost placeholders. Seed people
-- (origin null) stay hidden.
create or replace function reveal_on_photo() returns trigger
language plpgsql as $$
begin
  if new.photo_v > coalesce(old.photo_v, 0) then
    update users set stage_hidden = false, updated_at = now()
     where id in (new.a, new.b) and origin in ('devpost', 'met') and stage_hidden;
  end if;
  return new;
end $$;
