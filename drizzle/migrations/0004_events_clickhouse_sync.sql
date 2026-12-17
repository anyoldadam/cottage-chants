ALTER TABLE public.events ADD COLUMN ch_synced_at timestamptz, ADD COLUMN ch_claimed_at timestamptz;
CREATE INDEX events_ch_pending_idx ON public.events (created_at) WHERE ch_synced_at IS NULL;

CREATE FUNCTION public.claim_events_for_clickhouse(p_limit integer)
RETURNS TABLE (id uuid, event_time timestamptz, event_type text, fixture text, chant_id text, chant_title text, player text, stand text, moment text, match_minute integer, outlet text, is_demo integer)
LANGUAGE sql VOLATILE SET search_path = public AS $$
  WITH picked AS (
    SELECT e.id FROM public.events e
    WHERE e.ch_synced_at IS NULL
      AND (e.ch_claimed_at IS NULL OR e.ch_claimed_at < now() - interval '2 minutes')
    ORDER BY e.created_at
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  ),
  claimed AS (
    UPDATE public.events e SET ch_claimed_at = now()
    FROM picked WHERE e.id = picked.id
    RETURNING e.id, e.created_at, e.event_type, e.fixture_id, e.chant_id, e.classic_id, e.player_name, e.stand, e.moment, e.match_minute, e.outlet_id, e.device_id
  )
  SELECT c.id, c.created_at, c.event_type,
    COALESCE(CASE WHEN f.is_home THEN 'Fulham v ' || f.opponent_name ELSE f.opponent_name || ' v Fulham' END, ''),
    COALESCE(c.chant_id::text, c.classic_id::text, ''),
    COALESCE(k.title, regexp_replace(ch.lines->>0, '[*]|[,.!?;:]+$', '', 'g'), ''),
    COALESCE(c.player_name, ''), COALESCE(c.stand, ''), COALESCE(c.moment, ''), c.match_minute,
    COALESCE(o.name, ''),
    CASE WHEN c.device_id LIKE 'demo-%' THEN 1 ELSE 0 END
  FROM claimed c
  LEFT JOIN public.fixtures f ON f.id = c.fixture_id
  LEFT JOIN public.chants ch ON ch.id = c.chant_id
  LEFT JOIN public.classics k ON k.id = c.classic_id
  LEFT JOIN public.outlets o ON o.id = c.outlet_id
  ORDER BY c.created_at;
$$;
REVOKE EXECUTE ON FUNCTION public.claim_events_for_clickhouse(integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_events_for_clickhouse(integer) TO service_role;