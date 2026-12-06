-- Google-first signup (via Composio). Identity is matched by a peppered hash of the
-- Google email, never the raw email. Calendar co-attendee matching uses the same hash.
alter table users add column if not exists email_hash text;
alter table users add column if not exists avatar_url text;
alter table users add column if not exists google_connected boolean not null default false;
alter table users add column if not exists onboarded boolean not null default false;
create unique index if not exists users_email_hash_uniq on users (email_hash) where email_hash is not null;

-- Existing users (joined with name + phone before this migration) count as onboarded.
update users set onboarded = true where phone is not null and not onboarded;

-- Calendar-confirmed connections are a new edge source.
alter table edges drop constraint if exists edges_source_check;
alter table edges add constraint edges_source_check
  check (source in ('bump','seed','stan','contact','qr','calendar'));
