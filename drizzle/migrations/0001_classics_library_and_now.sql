ALTER TABLE public.classics
  ADD COLUMN subject text NOT NULL DEFAULT 'Fulham',
  ADD COLUMN subject_type text NOT NULL DEFAULT 'club' CHECK (subject_type IN ('player','manager','chairman','club')),
  ADD COLUMN category text NOT NULL DEFAULT 'Club anthem' CHECK (category IN ('Club anthem','Player and manager','Rivalry')),
  ADD COLUMN source_url text,
  ADD COLUMN status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved','pending')),
  ADD COLUMN tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN nicknames text[] NOT NULL DEFAULT '{}';
CREATE INDEX classics_status_sort_idx ON public.classics (status, sort_order);

ALTER POLICY "Anyone can read classics" ON public.classics USING (status = 'approved');

ALTER TABLE public.chants ADD COLUMN nicknames text[] NOT NULL DEFAULT '{}';

CREATE TABLE public.classic_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  classic_id uuid NOT NULL REFERENCES public.classics(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'add' CHECK (kind IN ('add','fix')),
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  submitter_name text NOT NULL DEFAULT 'A Fulham fan',
  device_id text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX classic_submissions_status_idx ON public.classic_submissions (status, created_at);
CREATE INDEX classic_submissions_classic_idx ON public.classic_submissions (classic_id);
GRANT ALL ON public.classic_submissions TO service_role;
ALTER TABLE public.classic_submissions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.classic_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  classic_id uuid NOT NULL REFERENCES public.classics(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (classic_id, device_id)
);
CREATE INDEX classic_votes_created_idx ON public.classic_votes (created_at);
GRANT ALL ON public.classic_votes TO service_role;
ALTER TABLE public.classic_votes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.app_settings (key, value) VALUES ('current_manager', 'Álvaro Arbeloa');

ALTER TABLE public.events ADD COLUMN classic_id uuid REFERENCES public.classics(id) ON DELETE SET NULL;
CREATE INDEX events_classic_idx ON public.events (classic_id);
ALTER TABLE public.events DROP CONSTRAINT events_event_type_check;
ALTER TABLE public.events ADD CONSTRAINT events_event_type_check
  CHECK (event_type IN ('chant_created','vote','share','embed_view','sang_it','classic_submitted','now_section_view','now_card_tap'));
CREATE INDEX votes_created_idx ON public.votes (created_at);

CREATE OR REPLACE FUNCTION public.match_similar_songs(query_embedding extensions.vector(3072), match_threshold double precision, match_count integer)
RETURNS TABLE (id uuid, kind text, title text, lines jsonb, similarity double precision)
LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  SELECT s.id, s.kind, s.title, s.lines, s.similarity FROM (
    SELECT c.id, 'chant'::text AS kind, c.player_name || ' (to ' || c.tune || ')' AS title, c.lines,
           1 - (c.embedding <=> query_embedding) AS similarity
    FROM public.chants c WHERE c.embedding IS NOT NULL
    UNION ALL
    SELECT k.id, 'classic'::text, k.title, k.lines, 1 - (k.embedding <=> query_embedding)
    FROM public.classics k WHERE k.embedding IS NOT NULL AND k.status = 'approved'
  ) s
  WHERE s.similarity >= match_threshold
  ORDER BY s.similarity DESC
  LIMIT match_count;
$$;

CREATE FUNCTION public.now_scores()
RETURNS TABLE (kind text, id uuid, score bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT s.kind, s.id, count(*) AS score FROM (
    SELECT 'chant'::text AS kind, v.chant_id AS id FROM public.votes v
      WHERE v.created_at > now() - interval '30 days'
    UNION ALL
    SELECT 'classic'::text, cv.classic_id FROM public.classic_votes cv
      WHERE cv.created_at > now() - interval '30 days'
    UNION ALL
    SELECT CASE WHEN e.classic_id IS NOT NULL THEN 'classic' ELSE 'chant' END,
           COALESCE(e.classic_id, e.chant_id)
      FROM public.events e
      WHERE e.event_type = 'sang_it' AND e.created_at > now() - interval '30 days'
        AND (e.classic_id IS NOT NULL OR e.chant_id IS NOT NULL)
  ) s
  GROUP BY s.kind, s.id;
$$;
REVOKE EXECUTE ON FUNCTION public.now_scores() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.now_scores() TO service_role;