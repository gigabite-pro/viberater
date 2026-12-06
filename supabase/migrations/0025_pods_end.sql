-- "End pod time": the creator can close the current pod round instead of it staying live for
-- 30 minutes. Phones drop the pod screen on their next poll.
alter table pods add column if not exists ended_at timestamptz;
