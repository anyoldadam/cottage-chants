import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type ReactNode } from "react";

import { adminLoad } from "@/lib/classics.functions";
import { BTN, FIELD, LABEL } from "@/lib/ui";

const KEY = "cc_admin";

/** Asks for the admin passcode, checks it on the server, then shows the page. */
export function AdminGate({
  title,
  children,
}: {
  title: string;
  children: (passcode: string, signOut: () => void) => ReactNode;
}) {
  const [passcode, setPasscode] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const load = useServerFn(adminLoad);
  const check = useMutation({
    mutationFn: (value: string) => load({ data: { passcode: value } }).then((r) => ({ r, value })),
    onSuccess: ({ r, value }) => {
      if (r.access === "ok") {
        sessionStorage.setItem(KEY, value);
        setPasscode(value);
        setMessage(null);
      } else {
        sessionStorage.removeItem(KEY);
        setPasscode(null);
        setMessage(
          r.access === "not_configured"
            ? "The admin passcode hasn't been set yet. Add it in the project's secrets as ADMIN_PASSCODE."
            : "That passcode isn't right.",
        );
      }
    },
    onError: () => setMessage("Couldn't check the passcode. Please try again."),
  });
  const { mutate } = check;
  useEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    if (saved) mutate(saved);
  }, [mutate]);

  const signOut = () => {
    sessionStorage.removeItem(KEY);
    setPasscode(null);
  };

  if (passcode) return <>{children(passcode, signOut)}</>;
  return (
    <div className="px-4 py-8">
      <p className="kicker text-accent">Admin</p>
      <h1 className="font-display mt-1 text-5xl">{title}</h1>
      <form
        className="mt-6 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed) mutate(typed);
        }}
      >
        <label className="block">
          <span className={LABEL}>Passcode</span>
          <input
            type="password"
            autoComplete="current-password"
            className={FIELD}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </label>
        {message ? (
          <p role="alert" className="text-sm font-bold text-accent">
            {message}
          </p>
        ) : null}
        <button type="submit" className={BTN} disabled={!typed || check.isPending}>
          {check.isPending ? "Checking…" : "Open"}
        </button>
      </form>
    </div>
  );
}
