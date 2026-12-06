-- Stan lead-magnet onboarding by text: we text a welcome, any reply gets the app link.
alter table users add column if not exists stan_state text check (stan_state in ('welcomed', 'linked'));
