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

- **Writes go through server functions.** Browsers only read; `src/lib/chants.functions.ts` validates input and `chants.server.ts` writes with the admin client. Why: there is no sign-in, so no table accepts direct writes.
- **Every fan action calls `recordEvent`** (`chants.server.ts`) into the single `events` table. Why: Phase 3 (Noise Index on ClickHouse) reads only that table.
- **Football data comes from `getFootball()`** (`football.server.ts`): FPL first, football-data.co.uk for results, openfootball as backup, cached in `api_cache`. It never throws. Why: every feature must work when an outside source fails.
- **AI calls live in `ai.server.ts`** and use `@lovable.dev/ai-gateway`; failures map to plain-English messages via `aiErrorMessage`, with no retry loops.
- **Beats are stored inline** as `*starred*` words in each chant line; render with `ChantLine`, strip with `stripBeats`. Why: fans can hand-edit beats in a plain text field.
- **Outlets**: `outlets` table and `chants.outlet_id` / `events.outlet_id` already exist for Phase 2; add to them rather than creating parallel tables.
