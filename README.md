# Cottage Chants

Attached: the Fulham FC crest (Fulham_FC_(shield).svg.webp) and the ClickHouse logo (ClickHouse_Logo.svg.webp).

## What this is

Cottage Chants is an independent, fan-made app that tackles a real problem: the atmosphere at Craven Cottage is too quiet. New Fulham chants rarely catch on. Fans don't know the words, nobody knows when to start them, and new songs never spread beyond one block of the Hammersmith End. Cottage Chants takes a chant from one fan's head to the whole ground in four steps: Write it, Pick it, Learn it, Sing it. Fan outlets (podcasts, fanzines and the club app) amplify it by embedding it and running their own chant rounds.

This is a private prototype for a hack demo. Fulham only. Mobile first.

## Brand

- White and black with a red accent. A bold terrace feel with big type.
- Logos: use the two uploaded files only. Put the Fulham FC crest in the header. Credit ClickHouse in the footer and on the Noise Index page as Fulham's front-of-shirt partner. Never have the AI draw crests, badges or logos.
- Footer text: "Unofficial fan prototype. Not affiliated with Fulham FC, ClickHouse or the outlets named."

## Phase 1: build this now

Design the data model so that Phases 2 and 3 slot in later without rework.

Data: in a backend function, fetch the current Fulham squad and the next Fulham fixture from the Fantasy Premier League API (`https://fantasy.premierleague.com/api/bootstrap-static/` and `https://fantasy.premierleague.com/api/fixtures/?future=1`). The API blocks browser calls. Cache the results for an hour.

1. **Write.** Every chant is about a current or former Fulham player. Current players come from the FPL squad list. For a former player, the fan types the name. The fan names the tune it's sung to (any song, free text), describes the idea, and picks a mood (proud, funny, defiant). Lovable AI writes new words of 2 to 6 lines that scan to that tune and that a crowd could pick up after hearing it twice. The fan can edit any line by hand, regenerate, or tap "Make it punchier". Store the player, current or former, tune, words, author name, outlet (optional, for Phase 2) and created time.
2. **Pick.** A Song Sheet wall for the next fixture with a "We'll sing it" vote. The top chant becomes "The song for [opponent]" on the home page.
3. **Learn.** A Classics page of existing Fulham songs, so newcomers learn those too. Leave it with three placeholder entries that I'll replace. Every chant page shows the words with the beats marked, the tune name with a search link to hear the original, and a share card (1080x1350 image) plus a public link with copy, download and native share buttons. When a fan writes a chant, use embeddings to warn them if it's very close to an existing chant or classic.
4. **Sing.** A Matchday mode for the song of the fixture, with full-screen large lyrics, the moment to sing it (kick-off, first corner, after a goal) and an optional call and response between stands (Hammersmith End, Johnny Haynes Stand, Riverside Stand, Putney End). Add an "I sang it" button that records the stand and the match minute.

Record every action as an event in one events table: chant_created, vote, share, embed_view, sang_it. Each event has a timestamp, chant, player, outlet, stand, fixture and match minute. Phase 3 reads from this table.

## Phase 2: amplify (build when I say "Build Phase 2")

Make the app easy for fan outlets and the club to amplify.
- Add an outlets table with name, slug, logo, colours, round name (for example "Chant of the Week") and prize text.
- Seed three demo outlets, by name only and labelled "Demo": Fulhamish, Saturday White Fever and Fulham FC app.
- Each outlet gets:
  - a page at /o/[slug] with its own submission round, entries and winner
  - embeddable widgets at /embed/[slug]/submit and /embed/[slug]/song-of-the-week that work inside an iframe or an app webview
  - a CSV export of its submissions, for reading out on a podcast
  - a "Picked by [outlet]" label on chants it promotes
  - a button to push its winner to the Matchday song sheet

## Phase 3: Noise Index on ClickHouse (build when I say "Build Phase 3" and have added the secrets)

- A backend function sends every event to ClickHouse Cloud over its HTTPS interface, using the secrets CLICKHOUSE_URL, CLICKHOUSE_USER and CLICKHOUSE_PASSWORD. Create an `events` table with the MergeTree engine, ordered by fixture and timestamp.
- A Noise Index page queries ClickHouse and shows:
  - "I sang it" taps by stand and match minute
  - top chants by votes and shares
  - which outlets drove the most votes
- Show the SQL behind each chart on the page in a collapsible panel, so judges can see the queries.
- If the secrets are missing, show "Connect ClickHouse to see the Noise Index" and keep everything else working.

## Rules

- New words only. Never copy lines from the original song, and don't play the original song in the app.
- Only use player facts that the fan provides or that come from the data sources below. Never invent stats, goals or quotes.
- No abuse of players, rival fans or officials, nothing discriminatory, and no swearing. If asked for that, decline politely and suggest a cleaner angle.
- Show errors in plain English, including "Busy, try again in a minute" on 429 and "Out of AI credits" on 402. Never retry in a loop.
- Every feature must keep working if an outside data source fails.

## Library: Lovable AI (no API key needed, calls go through Lovable Cloud)

- **Text:** default GPT-6 Astra. Gemini 3.8 Flash is faster and cheaper, and Gemini 4 Argon is for the hardest reasoning. Claude models (Fable 5.1, Opus 5.5, Sonnet 5, Haiku 4.5) are available on newer apps. Use a fast model for chant drafts and "Make it punchier".
- **Images:** GPT Image 2.5 Sunburst (default), GPT Image 2.5 Flare (faster) and Gemini 3.1 Flash Lite Image (cheap drafts). Use them for share-card backgrounds only, with no text, crests or logos. Lay the words over the image in the app.
- **Audio and other:** speech-to-text (a fan can sing or say their chant idea into the phone), text-to-speech, embeddings (similar-chant check), music (Lyria 3 Clip Preview) and video (Gemini Omni 1.1 Flash). Don't use music to recreate any existing song.

## Library: football data (from the hack's resource repo)

Use these:
- **Fantasy Premier League API:** the current squad, positions, form, xG, injury news and fixtures. Public JSON, no key, unofficial, so call it gently. This is the main source.
- **TheSportsDB:** clubs, badges, artwork and events. Free key `123`. Use it for opponent names and fixture details, not for the Fulham crest (use the uploaded file).
- **football-data.co.uk:** results and match stats as CSV, for example `https://www.football-data.co.uk/mmz4281/2627/E0.csv` for this season's Premier League. Use it for the last result on the home page. ClickHouse can read it directly with `url()`.
- **openfootball (football.json):** fixtures and results, public domain, no key. A backup if FPL fails.
- **Transfermarkt datasets (github.com/dcaribou/transfermarkt-datasets):** players, appearances, goals and transfers. Optional, to check a former player's name and Fulham years.

Available, but not needed for this app:
- football-data.org (free token, 10 calls a minute)
- StatsBomb open data
- Wyscout public dataset
- SkillCorner open data
- Metrica Sports sample data
- SoccerNet labels (explore only, no stated licence)
- TfL Unified API

## Library: ClickHouse kit (from the hack's resource repo)

- ClickHouse Cloud: start free at clickhou.se/london-hack
- SQL Playground with public datasets: sql.clickhouse.com
- MCP server: github.com/ClickHouse/mcp-clickhouse
- Agent skills: `npx skills add clickhouse/agent-skills`
- Langfuse (tracing) and LibreChat (chat front end) are available. This app doesn't need them.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://cottage-chants.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e52d6508-acb8-4c7f-b953-dedd9e778791).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
