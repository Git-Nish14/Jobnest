-- Message logs belong to the same user as their parent contact.
CREATE UNIQUE INDEX IF NOT EXISTS contacts_id_user_id_key ON public.contacts (id, user_id);
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject text NOT NULL CHECK (length(btrim(subject)) BETWEEN 1 AND 200),
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 20000),
  sent_at timestamptz NOT NULL,
  reply_status text NOT NULL DEFAULT 'awaiting_reply'
    CHECK (reply_status IN ('awaiting_reply', 'replied', 'no_reply')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (contact_id, user_id) REFERENCES public.contacts(id, user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS contact_messages_history_idx ON public.contact_messages (user_id, contact_id, sent_at DESC);
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage contact messages" ON public.contact_messages
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
REVOKE ALL ON public.contact_messages FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact_messages TO authenticated;
CREATE TRIGGER contact_messages_updated_at BEFORE UPDATE ON public.contact_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
