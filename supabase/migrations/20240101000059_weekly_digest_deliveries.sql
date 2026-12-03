-- A unique durable claim prevents concurrent cron runs from sending twice.
-- Failed or interrupted attempts are retained: SMTP cannot guarantee exactly-once
-- delivery, so an uncertain send is never retried automatically.
CREATE TABLE IF NOT EXISTS public.weekly_digest_deliveries (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  local_week text NOT NULL CHECK (local_week ~ '^\d{4}-W\d{2}$'),
  timezone text NOT NULL,
  status text NOT NULL DEFAULT 'attempted' CHECK (status IN ('attempted', 'sent', 'failed')),
  attempted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, local_week)
);
ALTER TABLE public.weekly_digest_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weekly_digest_deliveries FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.weekly_digest_deliveries TO service_role;
