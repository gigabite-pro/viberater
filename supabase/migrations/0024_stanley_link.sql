-- Send to Stanley: push a creator's aggregate audience recap INTO Stanley (Stan's AI head of
-- content). Two ways in (see CONTEXT.md "Stanley inbound"):
--   1. Stanley's own MCP server (https://xapi.getstanley.ai/mcp, OAuth, scope "chat"): the
--      creator approves Vibe-Rater once on app.getstanley.ai; tokens are stored encrypted here.
--   2. Text: the number the creator texts Stanley on; recaps go through the normal outbox.
-- Either way: on demand from the creator dashboard, and once automatically when an event ends.
create table if not exists stanley_links (
  creator_id      uuid primary key references users(id) on delete cascade,
  phone           text,                          -- Stanley's number, E.164 (text route)
  auto_recap      boolean not null default true, -- send a recap when an event ends
  include_photos  boolean not null default true, -- add bump-photo links (UGC) to recaps
  mcp_token       text,                          -- AES-GCM sealed access token (MCP route)
  mcp_refresh     text,                          -- AES-GCM sealed refresh token
  mcp_expires_at  timestamptz,
  mcp_scope       text,
  mcp_tools       text[],                        -- tool names Stanley's MCP listed on connect
  mcp_connected_at timestamptz,
  updated_at      timestamptz not null default now()
);

-- Pending OAuth round trips (state -> PKCE verifier), 15 minutes.
create table if not exists stanley_oauth (
  state       text primary key,
  creator_id  uuid not null references users(id) on delete cascade,
  verifier    text not null,
  return_to   text,
  created_at  timestamptz not null default now()
);

create table if not exists stanley_sends (
  id         bigserial primary key,
  creator_id uuid not null references users(id) on delete cascade,
  lure_id    uuid references lures(id) on delete set null,
  kind       text not null check (kind in ('manual', 'recap')),
  channel    text,
  chars      integer not null default 0,
  reply      text,                             -- Stanley's answer (MCP route), first 2000 chars
  at         timestamptz not null default now()
);
create index if not exists stanley_sends_creator on stanley_sends (creator_id, at desc);
-- One automatic recap per event, ever (claimed before sending).
create unique index if not exists stanley_sends_recap_once on stanley_sends (lure_id) where kind = 'recap';
