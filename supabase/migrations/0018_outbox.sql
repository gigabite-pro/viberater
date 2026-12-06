-- Outbox for the iMessage relay (SMS_TRANSPORT=relay). The web server enqueues texts here;
-- a relay agent on the Mac (scripts/imessage-relay.mts) claims them with a lease, sends them
-- through Messages.app and acks. A crashed relay's lease expires and the row is re-delivered;
-- the relay's local sent-ledger stops a re-delivered row from being sent twice.
create table if not exists outbox (
  id              bigserial primary key,
  phone           text not null,
  body            text not null,
  status          text not null default 'queued'
                  check (status in ('queued', 'sending', 'sent', 'failed')),
  attempts        int not null default 0,
  next_attempt_at timestamptz not null default now(),
  claim           uuid,                  -- lease id; an ack must quote it
  claimed_by      text,                  -- relay id
  claimed_until   timestamptz,           -- lease expiry
  dedupe_key      text unique,           -- optional: enqueue the same key twice = one text
  channel         text,                  -- how it finally went out: imessage | sms (Twilio fallback)
  error           text,                  -- last error code (never message content)
  created_at      timestamptz not null default now(),
  sent_at         timestamptz
);
-- Claimable rows: queued and due, or sending with an expired lease.
create index if not exists outbox_ready on outbox (id) where status in ('queued', 'sending');

-- Last heartbeat per relay agent (GET /api/relay/health).
create table if not exists relay_heartbeats (
  relay_id   text primary key,
  last_seen  timestamptz not null default now(),
  info       jsonb not null default '{}'::jsonb
);

-- Inbound messages already handed to handleInboundSms, keyed by the chat.db message guid,
-- so a relay retrying after a lost response never processes the same reply twice.
create table if not exists relay_inbound (
  guid        text primary key,
  received_at timestamptz not null default now()
);
