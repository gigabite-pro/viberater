-- Profile photos. The phone uploads a 512px JPEG plus an 8px "tiny" JPEG (as a data
-- URL). Blurred 2nd-degree cards only ever receive the tiny one: a few colours, no face.
-- avatar_v bumps on every change so signed URLs bust caches.
alter table users add column if not exists avatar_jpeg bytea;
alter table users add column if not exists avatar_tiny text;
alter table users add column if not exists avatar_v integer not null default 0;
