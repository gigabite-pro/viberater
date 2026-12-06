-- Images can live in Cloudflare R2 (private bucket) instead of Postgres: the row keeps the
-- object key, and the bytea column stays null. Rows without a key still serve from bytea.
alter table users add column if not exists avatar_key text;
alter table edges add column if not exists photo_key text;
