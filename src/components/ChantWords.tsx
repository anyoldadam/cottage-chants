import { parseBeats } from "@/lib/chant-format";
import { maskSwears } from "@/lib/mask";
import { cn } from "@/lib/utils";

const SIZES = {
  md: "text-3xl",
  lg: "text-4xl sm:text-5xl",
  screen: "text-[clamp(2.75rem,12vw,6.5rem)]",
} as const;

/** Chant words with the beats (starred words) picked out in red. */
export function ChantLine({ line, plain = false }: { line: string; plain?: boolean }) {
  // Classics are shown as written, with swear words masked.
  if (plain) return <>{maskSwears(line)}</>;
  return (
    <>
      {parseBeats(line).map((seg, i) =>
        seg.beat ? (
          <span key={i} className="text-accent underline decoration-4 underline-offset-[0.18em]">
            {maskSwears(seg.text)}
          </span>
        ) : (
          <span key={i}>{maskSwears(seg.text)}</span>
        ),
      )}
    </>
  );
}

export function ChantWords({
  lines,
  size = "md",
  plain = false,
  className,
}: {
  lines: string[];
  plain?: boolean;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <div className={cn("font-display space-y-2 wrap-break-word", SIZES[size], className)}>
      {lines.map((line, i) => (
        <p key={i}>
          <ChantLine line={line} plain={plain} />
        </p>
      ))}
    </div>
  );
}

export function BeatsKey({ className }: { className?: string }) {
  return (
    <p className={cn("text-sm text-muted-foreground", className)}>
      <span className="font-bold text-accent underline decoration-2 underline-offset-2">Red</span>{" "}
      words are the beats: hit them hard, clap on them.
    </p>
  );
}
