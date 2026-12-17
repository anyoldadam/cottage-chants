import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Download, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import bgDefiant from "@/assets/terrace-defiant.jpg.asset.json";
import bgFunny from "@/assets/terrace-funny.jpg.asset.json";
import bgProud from "@/assets/terrace-proud.jpg.asset.json";
import { parseBeats, stripBeats } from "@/lib/chant-format";
import { logShare } from "@/lib/chants.functions";
import type { ChantDTO } from "@/lib/chants.server";
import { getDeviceId } from "@/lib/device";
import { BTN, BTN_ACCENT, BTN_OUTLINE } from "@/lib/ui";

const W = 1080;
const H = 1350;
const PAD = 80;
const RED = "#e0192d";

function backgroundFor(mood: string): string {
  if (mood === "funny") return bgFunny.url;
  if (mood === "defiant") return bgDefiant.url;
  return bgProud.url;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

type Word = { text: string; beat: boolean; spaceBefore: boolean };
/** Splits a line into drawable pieces, keeping punctuation glued to the word it follows. */
function toWords(line: string): Word[] {
  const out: Word[] = [];
  let pendingSpace = false;
  for (const seg of parseBeats(line)) {
    for (const part of seg.text.toUpperCase().split(/(\s+)/)) {
      if (part.length === 0) continue;
      if (/^\s+$/.test(part)) {
        pendingSpace = true;
        continue;
      }
      out.push({ text: part, beat: seg.beat, spaceBefore: pendingSpace && out.length > 0 });
      pendingSpace = false;
    }
  }
  return out;
}

function wrap(ctx: CanvasRenderingContext2D, words: Word[], maxWidth: number): Word[][] {
  const space = ctx.measureText(" ").width;
  const rows: Word[][] = [];
  let row: Word[] = [];
  let width = 0;
  for (const w of words) {
    const ww = ctx.measureText(w.text).width;
    if (row.length > 0 && w.spaceBefore && width + space + ww > maxWidth) {
      rows.push(row);
      row = [];
      width = 0;
    }
    width += (row.length > 0 && w.spaceBefore ? space : 0) + ww;
    row.push(w);
  }
  if (row.length > 0) rows.push(row);
  return rows;
}

/** Draws one line of text, shrinking it until it fits the width. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: (size: number) => string,
  startSize: number,
) {
  let size = startSize;
  ctx.font = font(size);
  while (size > 16 && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = font(size);
  }
  ctx.fillText(text, x, y);
}

async function drawCard(canvas: HTMLCanvasElement, chant: ChantDTO): Promise<void> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const [bg] = await Promise.all([
    loadImage(backgroundFor(chant.mood)),
    document.fonts.load('100px "Anton"').catch(() => undefined),
    document.fonts.load('800 30px "Archivo"').catch(() => undefined),
  ]);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  if (bg) ctx.drawImage(bg, 0, 0, W, H);
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, "rgba(0,0,0,0.55)");
  shade.addColorStop(0.35, "rgba(0,0,0,0.78)");
  shade.addColorStop(1, "rgba(0,0,0,0.88)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = "top";
  ctx.fillStyle = RED;
  ctx.fillRect(PAD, PAD, 120, 14);
  ctx.fillStyle = "#fff";
  fitText(
    ctx,
    `A CHANT FOR ${chant.player_name.toUpperCase()}`,
    PAD,
    PAD + 40,
    W - PAD * 2,
    (n) => `800 ${n}px "Archivo", sans-serif`,
    34,
  );

  const top = PAD + 130;
  const bottom = H - 250;
  const maxWidth = W - PAD * 2;
  const lineWords = chant.lines.map(toWords);
  let size = 132;
  let layout: Word[][][] = [];
  for (; size >= 40; size -= 4) {
    ctx.font = `${size}px "Anton", Impact, sans-serif`;
    layout = lineWords.map((words) => wrap(ctx, words, maxWidth));
    const rows = layout.reduce((n, l) => n + l.length, 0);
    const height = rows * size * 1.12 + (layout.length - 1) * size * 0.35;
    if (height <= bottom - top) break;
  }
  ctx.font = `${size}px "Anton", Impact, sans-serif`;
  const space = ctx.measureText(" ").width;
  let y = top;
  for (const rows of layout) {
    for (const row of rows) {
      let x = PAD;
      row.forEach((word, i) => {
        if (i > 0 && word.spaceBefore) x += space;
        ctx.fillStyle = word.beat ? RED : "#fff";
        ctx.fillText(word.text, x, y);
        x += ctx.measureText(word.text).width;
      });
      y += size * 1.12;
    }
    y += size * 0.35;
  }

  ctx.fillStyle = "#fff";
  fitText(
    ctx,
    `TO THE TUNE OF ${chant.tune.toUpperCase()}`,
    PAD,
    H - 210,
    W - PAD * 2,
    (n) => `800 ${n}px "Archivo", sans-serif`,
    32,
  );
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  fitText(
    ctx,
    `Words by ${chant.author_name}`,
    PAD,
    H - 162,
    W - PAD * 2,
    (n) => `500 ${n}px "Archivo", sans-serif`,
    28,
  );
  ctx.fillStyle = RED;
  ctx.fillRect(PAD, H - 112, W - PAD * 2, 4);
  ctx.fillStyle = "#fff";
  ctx.font = '60px "Anton", Impact, sans-serif';
  ctx.fillText("COTTAGE CHANTS", PAD, H - 96);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = '500 22px "Archivo", sans-serif';
  ctx.textAlign = "right";
  ctx.fillText("Unofficial fan prototype", W - PAD, H - 62);
  ctx.textAlign = "left";
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function ShareCard({ chant }: { chant: ChantDTO }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const log = useServerFn(logShare);
  const shared = useMutation({
    mutationFn: () => log({ data: { chantId: chant.id, deviceId: getDeviceId() } }),
  });

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBlob(null);
    void drawCard(canvas, chant).then(() => {
      canvas.toBlob((b) => {
        if (!cancelled) setBlob(b);
      }, "image/png");
    });
    return () => {
      cancelled = true;
    };
  }, [chant]);

  const filename = `cottage-chant-${chant.player_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  const link = () => `${window.location.origin}/chant/${chant.id}`;
  const text = () =>
    `${chant.lines.map(stripBeats).join("\n")}\n\nA chant for ${chant.player_name}, to the tune of ${chant.tune}.`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link());
      toast.success("Link copied");
      shared.mutate();
    } catch {
      toast.error("Couldn't copy the link. Copy it from the address bar instead.");
    }
  };

  const download = () => {
    if (!blob) return;
    downloadBlob(blob, filename);
    shared.mutate();
  };

  const share = async () => {
    const data: ShareData = { title: `A chant for ${chant.player_name}`, text: text(), url: link() };
    try {
      if (blob) {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) data.files = [file];
      }
      if (typeof navigator.share !== "function") {
        await copyLink();
        return;
      }
      await navigator.share(data);
      shared.mutate();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      await copyLink();
    }
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        role="img"
        aria-label={`Share card with the chant for ${chant.player_name}`}
        className="aspect-[4/5] w-full border-2 border-foreground bg-foreground"
      />
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <button type="button" className={BTN_ACCENT} onClick={share}>
          <Share2 className="size-5" aria-hidden /> Share
        </button>
        <button type="button" className={BTN} onClick={download} disabled={!blob}>
          <Download className="size-5" aria-hidden /> Download card
        </button>
        <button type="button" className={BTN_OUTLINE} onClick={copyLink}>
          <Copy className="size-5" aria-hidden /> Copy link
        </button>
      </div>
    </div>
  );
}
