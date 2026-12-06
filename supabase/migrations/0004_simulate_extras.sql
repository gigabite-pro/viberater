-- Demo accounts: the phone's sync merges simulated "other apps" (app/src/lib/demo-sources.ts)
-- alongside the account's real sources. Off for everyone else.
alter table users add column if not exists simulate_extras boolean not null default false;
