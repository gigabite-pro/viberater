-- One-phone testing: "my next bump in the next minute pairs with <partner>".
create table if not exists bump_standins (
  user_id    uuid primary key references users(id) on delete cascade,
  partner_id uuid not null references users(id) on delete cascade,
  until      timestamptz not null
);
