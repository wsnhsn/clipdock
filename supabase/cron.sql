-- Run in Supabase SQL Editor after enabling pg_cron. Review existing jobs first.
-- No public cleanup HTTP endpoint is exposed.
select cron.schedule('clipdock-cleanup','*/5 * * * *','select public.cleanup_expired_clips()');
