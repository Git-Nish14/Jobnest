CREATE TABLE IF NOT EXISTS public.billing_customers (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id text NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS public.referral_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_event_id uuid NOT NULL REFERENCES public.user_referral_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invoice_id text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  currency text NOT NULL CHECK (currency ~ '^[a-z]{3}$'),
  stripe_transaction_id text UNIQUE,
  lease_token uuid,
  lease_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (referral_event_id, user_id)
);
CREATE TABLE IF NOT EXISTS public.pricing_experiment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id uuid NOT NULL,
  variant text NOT NULL CHECK (variant IN ('a', 'b')),
  event text NOT NULL CHECK (event IN ('impression', 'checkout', 'conversion')),
  event_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.billing_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_experiment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_customers, public.referral_rewards, public.pricing_experiment_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.billing_customers, public.referral_rewards, public.pricing_experiment_events TO service_role;

-- These original SECURITY DEFINER functions must never accept public callers.
REVOKE ALL ON FUNCTION public.increment_referral_clicks(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_referral_signup(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_referral_clicks(text), public.record_referral_signup(text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.attribute_new_referral()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE code text := lower(NEW.raw_user_meta_data->>'referral_code');
BEGIN
  IF code ~ '^[0-9a-f]{8}$' THEN PERFORM public.record_referral_signup(code, NEW.id); END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER attribute_new_referral AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.attribute_new_referral();
REVOKE ALL ON FUNCTION public.attribute_new_referral() FROM PUBLIC, anon, authenticated;

-- A row lock serializes qualifying invoices. Two immutable reward rows are
-- created in the same transaction as the conversion counter.
CREATE OR REPLACE FUNCTION public.prepare_referral_rewards(p_referee uuid, p_invoice text, p_amount integer, p_currency text)
RETURNS SETOF public.referral_rewards LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE referral public.user_referral_events%ROWTYPE;
BEGIN
  SELECT * INTO referral FROM public.user_referral_events WHERE referee_id = p_referee FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF referral.status = 'signed_up' THEN
    INSERT INTO public.referral_rewards(referral_event_id, user_id, invoice_id, amount, currency)
      VALUES (referral.id, referral.referrer_id, p_invoice, p_amount, p_currency),
             (referral.id, p_referee, p_invoice, p_amount, p_currency);
    UPDATE public.user_referral_events SET status = 'converted' WHERE id = referral.id;
    UPDATE public.user_referral_codes SET converted_count = converted_count + 1 WHERE code = referral.referral_code;
  END IF;
  RETURN QUERY SELECT * FROM public.referral_rewards WHERE referral_event_id = referral.id AND stripe_transaction_id IS NULL ORDER BY user_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.claim_referral_reward(p_id uuid, p_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.referral_rewards SET lease_token = p_token, lease_until = now() + interval '5 minutes'
    WHERE id = p_id AND stripe_transaction_id IS NULL AND (lease_until IS NULL OR lease_until < now());
  RETURN FOUND;
END;
$$;
CREATE OR REPLACE FUNCTION public.complete_referral_reward(p_id uuid, p_token uuid, p_transaction text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE event_id uuid;
BEGIN
  UPDATE public.referral_rewards SET stripe_transaction_id = p_transaction, lease_until = NULL
    WHERE id = p_id AND lease_token = p_token AND stripe_transaction_id IS NULL RETURNING referral_event_id INTO event_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reward lease lost'; END IF;
  UPDATE public.user_referral_events SET reward_granted = true WHERE id = event_id
    AND NOT EXISTS (SELECT 1 FROM public.referral_rewards WHERE referral_event_id = event_id AND stripe_transaction_id IS NULL);
END;
$$;
REVOKE ALL ON FUNCTION public.prepare_referral_rewards(uuid, text, integer, text), public.claim_referral_reward(uuid, uuid), public.complete_referral_reward(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_referral_rewards(uuid, text, integer, text), public.claim_referral_reward(uuid, uuid), public.complete_referral_reward(uuid, uuid, text) TO service_role;
