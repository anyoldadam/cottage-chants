import { Link } from "@tanstack/react-router";
import { BarChart3, BookOpen, Flame, Home, ListMusic, Megaphone, PenLine } from "lucide-react";
import type { ReactNode } from "react";

import clickhouseLogo from "@/assets/clickhouse-logo.webp.asset.json";
import { LiveAlerts } from "@/components/LiveAlerts";
import crest from "@/assets/fulham-crest.webp.asset.json";

const TABS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/now", label: "Now", icon: Flame },
  { to: "/write", label: "Write", icon: PenLine },
  { to: "/song-sheet", label: "Pick", icon: ListMusic },
  { to: "/classics", label: "Learn", icon: BookOpen },
  { to: "/matchday", label: "Sing", icon: Megaphone },
  { to: "/noise", label: "Noise", icon: BarChart3 },
] as const;

export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b-4 border-foreground bg-background">
        <LiveAlerts />
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2">
          <Link to="/" className="flex min-w-0 items-center gap-3">
            <img
              src={crest.url}
              alt="Fulham FC crest"
              width={30}
              height={40}
              className="h-10 w-auto shrink-0"
            />
            <span className="font-display truncate text-2xl">
              Cottage <span className="text-accent">Chants</span>
            </span>
          </Link>
          <div className="ml-auto flex shrink-0 flex-col items-end">
            <span className="text-[0.5625rem] font-extrabold tracking-widest text-muted-foreground uppercase">
              Sponsored by
            </span>
            <img
              src={clickhouseLogo.url}
              alt="ClickHouse"
              width={96}
              height={29}
              className="h-6 w-auto"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1">{children}</main>

      <footer className="mx-auto w-full max-w-2xl border-t-4 border-foreground px-4 pt-6 pb-28">
        <div className="flex flex-col gap-2">
          <span className="kicker text-muted-foreground">Fulham's front-of-shirt partner</span>
          <img
            src={clickhouseLogo.url}
            alt="ClickHouse"
            width={160}
            height={48}
            loading="lazy"
            className="h-10 w-auto self-start"
          />
          <Link to="/noise" className="mt-1 self-start text-sm font-bold underline underline-offset-4">
            Noise Index
          </Link>
        </div>
        <p className="mt-5 text-sm text-muted-foreground">
          Unofficial fan prototype. Not affiliated with Fulham FC, ClickHouse or the outlets named.
        </p>
      </footer>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t-4 border-foreground bg-background"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-7">
          {TABS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                activeOptions={{ exact: to === "/" }}
                className="flex flex-col items-center gap-1 py-2.5 text-[0.625rem] font-extrabold tracking-wide min-[26rem]:text-[0.6875rem] text-muted-foreground uppercase"
                activeProps={{ className: "bg-foreground !text-background" }}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export function PageHeading({
  step,
  title,
  children,
}: {
  step?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-b-4 border-foreground px-4 py-6">
      {step ? <p className="kicker text-accent">{step}</p> : null}
      <h1 className="font-display mt-1 text-5xl sm:text-6xl">{title}</h1>
      {children ? <p className="mt-3 text-base text-muted-foreground">{children}</p> : null}
    </div>
  );
}
