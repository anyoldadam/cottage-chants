CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE public.outlets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  logo_url text,
  primary_color text,
  secondary_color text,
  round_name text,
  prize_text text,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.fixtures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_key text NOT NULL UNIQUE,
  source text NOT NULL DEFAULT 'fpl',
  opponent_name text NOT NULL,
  opponent_short text,
  is_home boolean NOT NULL DEFAULT true,
  kickoff_at timestamptz,
  gameweek integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX fixtures_kickoff_idx ON public.fixtures (kickoff_at);

CREATE TABLE public.chants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_name text NOT NULL,
  player_is_current boolean NOT NULL DEFAULT true,
  fpl_player_id integer,
  tune text NOT NULL,
  idea text NOT NULL DEFAULT '',
  mood text NOT NULL DEFAULT 'proud',
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  author_name text NOT NULL DEFAULT 'A Fulham fan',
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  fixture_id uuid REFERENCES public.fixtures(id) ON DELETE SET NULL,
  sing_moment text NOT NULL DEFAULT 'kick_off',
  vote_count integer NOT NULL DEFAULT 0,
  embedding extensions.vector(3072),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chants_fixture_votes_idx ON public.chants (fixture_id, vote_count DESC, created_at);
CREATE INDEX chants_outlet_idx ON public.chants (outlet_id);

CREATE TABLE public.classics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  tune text NOT NULL DEFAULT '',
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  note text,
  is_placeholder boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  embedding extensions.vector(3072),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chant_id uuid NOT NULL REFERENCES public.chants(id) ON DELETE CASCADE,
  fixture_id uuid REFERENCES public.fixtures(id) ON DELETE SET NULL,
  device_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chant_id, device_id)
);
CREATE INDEX votes_fixture_idx ON public.votes (fixture_id);

CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  event_type text NOT NULL CHECK (event_type IN ('chant_created','vote','share','embed_view','sang_it')),
  chant_id uuid REFERENCES public.chants(id) ON DELETE SET NULL,
  player_name text,
  outlet_id uuid REFERENCES public.outlets(id) ON DELETE SET NULL,
  stand text,
  fixture_id uuid REFERENCES public.fixtures(id) ON DELETE SET NULL,
  match_minute integer,
  device_id text
);
CREATE INDEX events_fixture_time_idx ON public.events (fixture_id, created_at);
CREATE INDEX events_chant_idx ON public.events (chant_id);
CREATE INDEX events_outlet_idx ON public.events (outlet_id);
CREATE INDEX events_type_idx ON public.events (event_type, created_at);

CREATE TABLE public.api_cache (
  cache_key text PRIMARY KEY,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.outlets, public.fixtures, public.chants, public.classics TO anon, authenticated;
GRANT ALL ON public.outlets, public.fixtures, public.chants, public.classics, public.votes, public.events, public.api_cache TO service_role;

ALTER TABLE public.outlets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fixtures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read outlets" ON public.outlets FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can read fixtures" ON public.fixtures FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can read chants" ON public.chants FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can read classics" ON public.classics FOR SELECT TO anon, authenticated USING (true);

CREATE FUNCTION public.bump_chant_votes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.chants SET vote_count = vote_count + 1 WHERE id = NEW.chant_id;
    RETURN NEW;
  ELSE
    UPDATE public.chants SET vote_count = GREATEST(vote_count - 1, 0) WHERE id = OLD.chant_id;
    RETURN OLD;
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.bump_chant_votes() FROM public, anon, authenticated;
CREATE TRIGGER votes_bump_count AFTER INSERT OR DELETE ON public.votes
FOR EACH ROW EXECUTE FUNCTION public.bump_chant_votes();

CREATE FUNCTION public.match_similar_songs(query_embedding extensions.vector(3072), match_threshold double precision, match_count integer)
RETURNS TABLE (id uuid, kind text, title text, lines jsonb, similarity double precision)
LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  SELECT s.id, s.kind, s.title, s.lines, s.similarity FROM (
    SELECT c.id, 'chant'::text AS kind, c.player_name || ' (to ' || c.tune || ')' AS title, c.lines,
           1 - (c.embedding <=> query_embedding) AS similarity
    FROM public.chants c WHERE c.embedding IS NOT NULL
    UNION ALL
    SELECT k.id, 'classic'::text, k.title, k.lines, 1 - (k.embedding <=> query_embedding)
    FROM public.classics k WHERE k.embedding IS NOT NULL
  ) s
  WHERE s.similarity >= match_threshold
  ORDER BY s.similarity DESC
  LIMIT match_count;
$$;
REVOKE EXECUTE ON FUNCTION public.match_similar_songs(extensions.vector, double precision, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_similar_songs(extensions.vector, double precision, integer) TO service_role;

INSERT INTO public.classics (title, tune, lines, note, is_placeholder, sort_order) VALUES
  ('Placeholder classic one', 'Tune name goes here', '["First line of the song goes *here*","Second line of the song goes *here*"]'::jsonb, 'Placeholder. The real words will be added soon.', true, 1),
  ('Placeholder classic two', 'Tune name goes here', '["First line of the song goes *here*","Second line of the song goes *here*"]'::jsonb, 'Placeholder. The real words will be added soon.', true, 2),
  ('Placeholder classic three', 'Tune name goes here', '["First line of the song goes *here*","Second line of the song goes *here*"]'::jsonb, 'Placeholder. The real words will be added soon.', true, 3);