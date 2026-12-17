<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Cottage Chants architecture

- **Writes go through server functions.** Browsers only read; `src/lib/chants.functions.ts` validates input and `chants.server.ts` writes with the admin client. Why: there is no sign-in, so no table accepts direct writes. On saving a chant only the safety check may decline it; the similar-song check, the event log and ClickHouse must never stop the save (`saveChantWithChecks`).
- **Every fan action calls `recordEvent`** (`chants.server.ts`) into the single `events` table. Why: Phase 3 (Noise Index on ClickHouse) reads only that table.
- **Football data comes from `getFootball()`** (`football.server.ts`): FPL first, football-data.co.uk for results, openfootball as backup, cached in `api_cache`. It never throws. Why: every feature must work when an outside source fails.
- **AI calls live in `ai.server.ts`** and use `@lovable.dev/ai-gateway`; failures map to plain-English messages via `aiErrorMessage`, with no retry loops, and gateway calls are never aborted. AI never writes or rewrites a chant: `checkRhythm` (optional, asked for by the fan) returns beats, notes and suggestions beside the fan's words, and `checkWords` is the safety check on save. Why: the owner wants fans' own words on the sheet, untouched.
- **Beats** are `*starred*` whole words in a chant line; render with `ChantLine`, strip with `stripBeats`. Fan chants are stored exactly as typed (`wordsToLines`), so stars inside a word ("f***") are the fan's words and are never treated as beats. Why: saved words must match what the fan typed.
- **Outlets**: `outlets` table and `chants.outlet_id` / `events.outlet_id` already exist for Phase 2; add to them rather than creating parallel tables.
- **Classics** are owner-supplied rows in `classics`; fan corrections go to `classic_submissions` (pending) and only change a classic when approved in `/admin/classics`. Why: the owner's words are shown verbatim and nothing unreviewed is public.
- **Admin pages** (`/admin`, `/admin/classics`, `/admin/live`) use `AdminGate`; every admin server function re-checks the `ADMIN_PASSCODE` secret with `checkPasscode`. Why: there are no accounts, so the passcode is the only gate and must be enforced server-side.
- **"Who is current" has one source**: `loadEverything()` in `now.server.ts` plus `matchCurrent` in `squad-match.ts` (FPL squad, the `current_manager` setting, nicknames). Classics filters, "Sing them now" and Live all use it. Why: the squad must never be guessed in more than one way.
- **Swear masking happens at display** via `maskSwears` (`mask.ts`): `ChantLine`, share cards, song titles and alert text. Stored words are never altered. `isRivalry`/`isRivalryWords` (aimed at a rival club) decide what is hidden on Classics and excluded from Live; `isStrongLanguage` (swearing only) just adds a label.
- **Live** state is one row per fixture in `live_state`, changed only by `fireMoment` (`live.server.ts`) and pushed to browsers with Realtime (`LiveAlerts`). Match-window, alert-limit and wording rules are pure functions in `live.ts`. A 5-minute schedule calls `/api/public/jobs/live-tick` for the automatic moments.
- **Web push** uses `public/push-sw.js` (notifications only, no caching) registered only from the "Get match alerts" button; VAPID keys are derived from the `VAPID_PRIVATE_SEED` secret in `push.server.ts`.
- **A song** shown in Matchday or Live is a `Song` (`song.ts`), built from a chant or a classic; classics are `plain` (no beat markup).
- **ClickHouse** is reached only from `clickhouse.server.ts` (HTTPS, basic auth from the `CLICKHOUSE_*` secrets). `recordEvent` calls `syncEventsToClickHouse`, which sends rows whose `events.ch_synced_at` is empty; the live-tick schedule retries leftovers. `/noise` chart SQL lives there too. Why: Postgres stays the source of truth, so a ClickHouse failure never loses or blocks an event.
- **Flags**: `flags.server.ts` generates text-free artwork, stores it in the private `flags` bucket and saves `/api/flags/$kind/$id` in `flag_url` on the chant or classic; `Flag.tsx` draws the first line over it on a canvas. Why: public buckets are blocked in this workspace, and lettering stays in the app so masking applies.
