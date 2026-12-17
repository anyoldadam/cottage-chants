import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Flag as FlagIcon, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { getDeviceId } from "@/lib/device";
import { makeFlagFn } from "@/lib/flags.functions";
import { flagWords } from "@/lib/song";
import { BTN, BTN_ACCENT, BTN_ON_DARK, BTN_OUTLINE } from "@/lib/ui";
import { cn } from "@/lib/utils";

const W = 1536;
const H = 1024;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapWords(ctx: CanvasRenderingContext2D, words: string[], maxWidth: number): string[] {
  const rows: string[] = [];
  let row = "";
  for (const word of words) {
    const next = row ? `${row} ${word}` : word;
    if (row && ctx.measureText(next).width > maxWidth) {
      rows.push(row);
      row = word;
    } else {
      row = next;
    }
  }
  if (row) rows.push(row);
  return rows;
}

async function drawFlag(canvas: HTMLCanvasElement, src: string, words: string): Promise<boolean> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const [art] = await Promise.all([
    loadImage(src),
    document.fonts.load('100px "Anton"').catch(() => undefined),
  ]);
  if (!art) return false;
  ctx.drawImage(art, 0, 0, W, H);
  const maxWidth = W - 200;
  const maxHeight = H - 260;
  const parts = words.split(/\s+/).filter(Boolean);
  let size = 300;
  let rows: string[] = [];
  for (; size >= 60; size -= 8) {
    ctx.font = `${size}px "Anton", Impact, sans-serif`;
    rows = wrapWords(ctx, parts, maxWidth);
    const widest = Math.max(...rows.map((r) => ctx.measureText(r).width), 0);
    if (rows.length <= 3 && widest <= maxWidth && rows.length * size * 1.08 <= maxHeight) break;
  }
  ctx.font = `${size}px "Anton", Impact, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const lineHeight = size * 1.08;
  const top = H / 2 - ((rows.length - 1) * lineHeight) / 2;
  rows.forEach((row, i) => {
    const y = top + i * lineHeight;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = Math.max(size * 0.16, 14);
    ctx.strokeText(row, W / 2, y);
    ctx.fillStyle = "#fff";
    ctx.fillText(row, W / 2, y);
  });
  return true;
}

export function Flag({
  kind,
  id,
  lines,
  flagUrl,
  path,
  onDark = false,
}: {
  kind: "chant" | "classic";
  id: string;
  lines: string[];
  flagUrl: string | null;
  /** Public path of the song's page, for sharing. */
  path: string;
  onDark?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const queryClient = useQueryClient();
  const run = useServerFn(makeFlagFn);
  const [made, setMade] = useState<{ id: string; url: string } | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const url = flagUrl ?? (made?.id === id ? made.url : null);
  const words = flagWords(lines, kind === "classic");

  const make = useMutation({
    mutationFn: () => run({ data: { kind, id, deviceId: getDeviceId() } }),
    onSuccess: (result) => {
      if (result.error !== null) {
        toast.error(result.error);
        return;
      }
      setMade({ id, url: result.flagUrl });
      void queryClient.invalidateQueries();
    },
    onError: () => toast.error("The flag maker isn't answering right now. Try again shortly."),
  });

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas || !url) return;
    setBlob(null);
    void drawFlag(canvas, url, words).then((ok) => {
      if (!ok) return;
      canvas.toBlob((b) => {
        if (!cancelled) setBlob(b);
      }, "image/png");
    });
    return () => {
      cancelled = true;
    };
  }, [url, words]);

  if (!url) {
    return (
      <div>
        <button
          type="button"
          className={cn(onDark ? BTN_ON_DARK : BTN_OUTLINE, "w-full")}
          onClick={() => make.mutate()}
          disabled={make.isPending}
        >
          <FlagIcon className="size-5" aria-hidden />
          {make.isPending ? "Making the flag…" : "Make the flag"}
        </button>
        {make.isPending ? (
          <p role="status" className={cn("mt-2 text-sm", onDark ? "text-background/70" : "text-muted-foreground")}>
            Painting it now. This can take up to a minute.
          </p>
        ) : null}
      </div>
    );
  }

  const filename = `cottage-chants-flag-${words.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}.png`;
  const download = () => {
    if (!blob) return;
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30_000);
  };
  const share = async () => {
    const link = `${window.location.origin}${path}`;
    try {
      const data: ShareData = { title: words, url: link };
      if (blob) {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) data.files = [file];
      }
      if (typeof navigator.share !== "function") {
        await navigator.clipboard.writeText(link);
        toast.success("Link copied");
        return;
      }
      await navigator.share(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      toast.error("Couldn't share the flag. Download it instead.");
    }
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        role="img"
        aria-label={`Flag: ${words}`}
        className={cn("aspect-[3/2] w-full border-2 bg-foreground", onDark ? "border-background" : "border-foreground")}
      />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className={BTN_ACCENT} onClick={share}>
          <Share2 className="size-5" aria-hidden /> Share flag
        </button>
        <button type="button" className={onDark ? BTN_ON_DARK : BTN} onClick={download} disabled={!blob}>
          <Download className="size-5" aria-hidden /> Download flag
        </button>
      </div>
    </div>
  );
}
