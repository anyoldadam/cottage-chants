import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import clickhouseLogo from "@/assets/clickhouse-logo.webp.asset.json";
import { STANDS } from "@/lib/chant-format";
import type { ChartResult } from "@/lib/clickhouse.server";
import { LIVE_MOMENTS, inMatchWindow, matchPhase } from "@/lib/live";
import { maskSwears } from "@/lib/mask";
import { getNoise } from "@/lib/noise.functions";
import { liveStatusQuery, noiseQuery, noiseSeasonQuery } from "@/lib/queries";
import { BTN_OUTLINE } from "@/lib/ui";

export const Route = createFileRoute("/noise")({
  head: () => ({
    meta: [
      { title: "Noise Index: where the ground sang | Cottage Chants" },
      {
        name: "description",
        content: "Which stands sang, when, and whether the Cottage answered the call. Live on ClickHouse.",
      },
      { property: "og:title", content: "Noise Index | Cottage Chants" },
      {
        property: "og:description",
        content: "Which stands sang, when, and whether the Cottage answered the call. Live on ClickHouse.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  // Loader data travels with the page, so the first render matches the server exactly.
  loader: () => getNoise(),
  component: Noise,
});

const num = (value: string | number | null | undefined): number => Number(value ?? 0) || 0;
const text = (value: string | number | null | undefined): string => String(value ?? "");

function Chart({
  title,
  intro,
  result,
  children,
}: {
  title: string;
  intro: string;
  result: ChartResult;
  children: ReactNode;
}) {
  return (
    <section className="border-b-4 border-foreground px-4 py-6">
      <h2 className="font-display text-3xl">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{intro}</p>
      <div className="mt-4">
        {result.error ? (
          <p role="alert" className="border-2 border-accent p-3 text-sm font-bold">
            {result.error}
          </p>
        ) : result.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing to show yet.</p>
        ) : (
          children
        )}
      </div>
      <p className="kicker mt-4 text-muted-foreground">
        {result.rowsRead.toLocaleString("en-GB")} rows read · {result.elapsedMs} ms
      </p>
      <details className="mt-2">
        <summary className="kicker inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4">
          SQL
        </summary>
        <pre className="mt-2 overflow-x-auto bg-foreground p-3 text-xs leading-relaxed text-background">
          <code>{result.sql}</code>
        </pre>
      </details>
    </section>
  );
}

function Heatmap({ result }: { result: ChartResult }) {
  const buckets = Array.from({ length: 18 }, (_, i) => i * 5 + 1);
  const cells = new Map(result.rows.map((r) => [`${text(r["stand"])}|${num(r["minute_from"])}`, num(r["taps"])]));
  const max = Math.max(...result.rows.map((r) => num(r["taps"])), 1);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] border-separate border-spacing-0.5 text-xs">
        <thead>
          <tr>
            <th scope="col" className="w-28 text-left font-extrabold">
              Stand
            </th>
            {buckets.map((b) => (
              <th key={b} scope="col" className="font-normal text-muted-foreground">
                {b}'
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {STANDS.map((stand) => (
            <tr key={stand}>
              <th scope="row" className="pr-2 text-left font-extrabold">
                {stand}
              </th>
              {buckets.map((b) => {
                const taps = cells.get(`${stand}|${b}`) ?? 0;
                return (
                  <td
                    key={b}
                    title={`${stand}, minutes ${b} to ${b + 4}: ${taps} taps`}
                    className="h-9 border border-foreground/20 text-center font-bold"
                    style={{
                      backgroundColor: `color-mix(in oklab, var(--accent) ${Math.round((taps / max) * 100)}%, transparent)`,
                      color: taps / max > 0.5 ? "var(--accent-foreground)" : "var(--foreground)",
                    }}
                  >
                    {taps > 0 ? taps : ""}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Bar({ label, sub, value, max }: { label: string; sub?: string; value: number; max: number }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-sm font-extrabold">
          {label} {sub ? <span className="font-normal text-muted-foreground">{sub}</span> : null}
        </p>
        <p className="kicker shrink-0">{value}</p>
      </div>
      <div className="mt-1 h-4 border-2 border-foreground">
        <div className="h-full bg-accent" style={{ width: `${Math.round((value / max) * 100)}%` }} />
      </div>
    </li>
  );
}

function Noise() {
  const { data: status } = useQuery(liveStatusQuery);
  const [demoMatch, setDemoMatch] = useState(false);
  useEffect(() => {
    if (status?.fixtureId && inMatchWindow(matchPhase(status.kickoffAt, status.fullTimeAt, Date.now()))) {
      setDemoMatch(true);
    }
  }, [status]);
  const initial = Route.useLoaderData();
  const { data } = useQuery({
    ...noiseQuery,
    initialData: initial,
    refetchInterval: demoMatch ? 5000 : false,
  });
  const { data: seasonData } = useQuery({ ...noiseSeasonQuery, enabled: data.connected });

  const header = (
    <div className="border-b-4 border-foreground px-4 py-6">
      <p className="kicker text-accent">Powered by ClickHouse</p>
      <h1 className="font-display mt-1 text-5xl sm:text-6xl">Noise Index</h1>
      <div className="mt-4 flex flex-col gap-1">
        <span className="kicker text-muted-foreground">Fulham's front-of-shirt partner</span>
        <img src={clickhouseLogo.url} alt="ClickHouse" width={160} height={48} className="h-10 w-auto self-start" />
      </div>
    </div>
  );

  if (!data.connected) {
    return (
      <div>
        {header}
        <p className="font-display px-4 py-10 text-3xl">Connect ClickHouse to see the Noise Index</p>
      </div>
    );
  }

  const answerMax = Math.max(...data.answer.rows.map((r) => num(r["taps"])), 1);
  const topMax = Math.max(
    ...data.top.rows.map((r) => num(r["votes"]) + num(r["shares"]) + num(r["sang_it"])),
    1,
  );
  const season = seasonData?.connected ? seasonData.season : null;

  return (
    <div>
      {header}
      <div className="border-b-4 border-foreground px-4 py-4">
        <p className="text-sm">
          Every chart below is a query run just now on ClickHouse for{" "}
          <span className="font-extrabold">{data.fixture}</span>. Sample data is included and marked
          as demo in the table.
        </p>
        <label className="mt-3 flex min-h-11 items-center gap-3 text-sm font-bold">
          <input
            type="checkbox"
            className="size-6 accent-(--accent)"
            checked={demoMatch}
            onChange={(e) => setDemoMatch(e.target.checked)}
          />
          Demo match on: refresh every 5 seconds
        </label>
      </div>

      <Chart
        title="Where the ground sang"
        intro={'"I sang it" taps by stand, in five-minute blocks of the match.'}
        result={data.heatmap}
      >
        <Heatmap result={data.heatmap} />
      </Chart>

      <Chart
        title="Did the Cottage answer?"
        intro={'For each call from the conductor, the "I sang it" taps in the three minutes after it.'}
        result={data.answer}
      >
        <ul className="space-y-3">
          {data.answer.rows.map((r, i) => (
            <Bar
              key={i}
              label={LIVE_MOMENTS.find((m) => m.id === r["moment"])?.label ?? text(r["moment"])}
              sub={r["minute"] === null ? text(r["called_at"]).slice(11, 16) : `${num(r["minute"])}'`}
              value={num(r["taps"])}
              max={answerMax}
            />
          ))}
        </ul>
      </Chart>

      <Chart title="Top chants" intro={'Votes, shares and "I sang it" taps for each chant.'} result={data.top}>
        <ul className="space-y-3">
          {data.top.rows.map((r, i) => (
            <Bar
              key={i}
              label={maskSwears(text(r["chant_title"]))}
              sub={`${num(r["votes"])} votes · ${num(r["shares"])} shares · ${num(r["sang_it"])} sang`}
              value={num(r["votes"]) + num(r["shares"]) + num(r["sang_it"])}
              max={topMax}
            />
          ))}
        </ul>
      </Chart>

      {season?.error ? null : season ? (
        <Chart
          title="Fulham's season"
          intro="Real results, read by ClickHouse straight from football-data.co.uk. Newest first."
          result={season}
        >
          <table className="w-full text-sm">
            <tbody>
              {season.rows.map((r, i) => (
                <tr key={i} className="border-b border-foreground/20">
                  <td className="py-2 pr-2 text-muted-foreground">
                    {text(r["played"]).slice(8, 10)}/{text(r["played"]).slice(5, 7)}
                  </td>
                  <td className="py-2 text-right font-bold">{text(r["HomeTeam"])}</td>
                  <td className="px-2 py-2 text-center font-extrabold whitespace-nowrap">
                    {text(r["FTHG"])}-{text(r["FTAG"])}
                  </td>
                  <td className="py-2 font-bold">{text(r["AwayTeam"])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Chart>
      ) : (
        <p className="px-4 py-6 text-sm text-muted-foreground">Loading Fulham's season…</p>
      )}

      <div className="px-4 py-6">
        <Link to="/live" className={BTN_OUTLINE}>
          Back to Live
        </Link>
      </div>
    </div>
  );
}
