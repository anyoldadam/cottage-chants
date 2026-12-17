ALTER TABLE public.events ADD COLUMN moment text;
ALTER TABLE public.events DROP CONSTRAINT events_event_type_check;
ALTER TABLE public.events ADD CONSTRAINT events_event_type_check
  CHECK (event_type IN ('chant_created','vote','share','embed_view','sang_it','classic_submitted','now_section_view','now_card_tap','live_moment','alert_sent','alert_opened'));

CREATE TABLE public.live_state (
  fixture_id uuid PRIMARY KEY REFERENCES public.fixtures(id) ON DELETE CASCADE,
  song_kind text CHECK (song_kind IN ('chant','classic')),
  song_id uuid,
  moment text,
  minute integer,
  scorer text,
  alert_seq integer NOT NULL DEFAULT 0,
  alert_message text,
  alert_count integer NOT NULL DEFAULT 0,
  last_alert_at timestamptz,
  fired text[] NOT NULL DEFAULT '{}',
  full_time_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.live_state TO anon, authenticated;
GRANT ALL ON public.live_state TO service_role;
ALTER TABLE public.live_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read live state" ON public.live_state FOR SELECT TO anon, authenticated USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_state;

CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  device_id text NOT NULL,
  muted_fixture_id uuid REFERENCES public.fixtures(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_subscriptions_device_idx ON public.push_subscriptions (device_id);
CREATE INDEX push_subscriptions_muted_idx ON public.push_subscriptions (muted_fixture_id);
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.claim_live_moment(p_fixture uuid, p_moment text)
RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
  INSERT INTO public.live_state (fixture_id) VALUES (p_fixture) ON CONFLICT DO NOTHING;
  UPDATE public.live_state SET fired = array_append(fired, p_moment)
    WHERE fixture_id = p_fixture AND NOT (p_moment = ANY (fired));
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END $$;
REVOKE EXECUTE ON FUNCTION public.claim_live_moment(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_live_moment(uuid, text) TO service_role;