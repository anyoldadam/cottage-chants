import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { submitClassicWords } from "@/lib/classics.functions";
import { getDeviceId } from "@/lib/device";
import { BTN, BTN_OUTLINE, FIELD, LABEL } from "@/lib/ui";
import { cn } from "@/lib/utils";

/** "Add the words" or "Suggest a fix" for a classic. Saved as pending until approved. */
export function WordsButton({
  classicId,
  title,
  lines,
}: {
  classicId: string;
  title: string;
  lines: string[];
}) {
  const hasWords = lines.length > 0;
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState(lines.join("\n"));
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const submit = useServerFn(submitClassicWords);
  const mutation = useMutation({
    mutationFn: (clean: string[]) =>
      submit({ data: { classicId, lines: clean, name, deviceId: getDeviceId() } }),
    onSuccess: (result) => {
      if (result.status === "ok") {
        setSent(true);
        setOpen(false);
      } else setMessage(result.message);
    },
    onError: () => setMessage("We couldn't save that. Please try again."),
  });

  const onSubmit = () => {
    const clean = words
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (clean.length === 0) {
      setMessage("Type the words first, one line at a time.");
      return;
    }
    if (clean.length > 12 || clean.some((l) => l.length > 200)) {
      setMessage("Keep it to 12 lines of up to 200 characters each.");
      return;
    }
    if (hasWords && clean.join("\n") === lines.join("\n")) {
      setMessage("Change the words first, then send your fix.");
      return;
    }
    setMessage(null);
    mutation.mutate(clean);
  };

  if (sent) {
    return (
      <p role="status" className="border-2 border-foreground px-3 py-3 text-sm font-bold">
        Thanks. Your words will show here once they've been approved.
      </p>
    );
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        className={cn(BTN_OUTLINE, "min-h-11 px-3 py-2 text-base")}
        onClick={() => setOpen((v) => !v)}
      >
        {hasWords ? "Suggest a fix" : "Add the words"}
      </button>
      {open ? (
        <form
          className="mt-3 space-y-3 border-2 border-foreground p-3"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <label className="block">
            <span className={LABEL}>Words for {title}, one line per row</span>
            <textarea
              className={cn(FIELD, "min-h-36")}
              value={words}
              maxLength={2600}
              onChange={(e) => setWords(e.target.value)}
            />
          </label>
          <label className="block">
            <span className={LABEL}>Your name (optional)</span>
            <input
              className={FIELD}
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {message ? (
            <p role="alert" className="text-sm font-bold text-accent">
              {message}
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            Your words are checked before they appear.
          </p>
          <button type="submit" className={cn(BTN, "w-full")} disabled={mutation.isPending}>
            {mutation.isPending ? "Sending…" : "Send for approval"}
          </button>
        </form>
      ) : null}
    </div>
  );
}
