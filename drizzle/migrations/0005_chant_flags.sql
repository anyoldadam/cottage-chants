ALTER TABLE public.chants ADD COLUMN flag_url text;
ALTER TABLE public.classics ADD COLUMN flag_url text;
ALTER TABLE public.events DROP CONSTRAINT events_event_type_check;
ALTER TABLE public.events ADD CONSTRAINT events_event_type_check
  CHECK (event_type IN ('chant_created','vote','share','embed_view','sang_it','classic_submitted','now_section_view','now_card_tap','live_moment','alert_sent','alert_opened','flag_made'));