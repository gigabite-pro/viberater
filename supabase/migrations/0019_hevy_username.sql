-- Demo accounts can attach their public Hevy username: we read only the public workout count
-- from hevy.com/user/<u> (workouts themselves need Hevy login/Pro) and bucket it.
alter table users add column if not exists hevy_username text;
