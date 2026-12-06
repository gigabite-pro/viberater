-- A creator can let someone else run their event (Pod time, End, live stats) without
-- handing it over: the event stays the owner's (Stan page, fans, perk), the co-host just
-- gets the controls. The stage demo makes the presenter co-host of Maya's event.
alter table lures add column if not exists cohost_id uuid references users(id) on delete set null;
create index if not exists lures_cohost on lures (cohost_id) where cohost_id is not null;
