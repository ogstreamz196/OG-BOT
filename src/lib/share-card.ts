// A share card for a winning trade (the Boss's to-do, 2026-12-05): drawn in the browser on a canvas in
// ogbot.co.uk's colours, then shared with the phone's share sheet, or saved as a picture where sharing
// files isn't supported. Browser only.

export type ShareCard = { title: string; figure: string; sub: string };

function draw(card: ShareCard): HTMLCanvasElement {
  const w = 1080;
  const h = 1080;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#040714");
  bg.addColorStop(1, "#0B1021");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // A rising line behind the figure.
  g.strokeStyle = "rgba(16,185,129,0.35)";
  g.lineWidth = 10;
  g.beginPath();
  const pts = [0.82, 0.78, 0.8, 0.7, 0.72, 0.6, 0.63, 0.5, 0.45, 0.38];
  pts.forEach((y, i) => {
    const x = 60 + (i / (pts.length - 1)) * (w - 120);
    if (i) g.lineTo(x, y * h);
    else g.moveTo(x, y * h);
  });
  g.stroke();
  g.strokeStyle = "rgba(47,107,225,0.8)";
  g.lineWidth = 6;
  g.strokeRect(30, 30, w - 60, h - 60);
  g.textAlign = "center";
  g.fillStyle = "#cbd5e1";
  g.font = "900 56px system-ui, sans-serif";
  g.fillText("OG B0T SIGNALS", w / 2, 170);
  g.fillStyle = "#f1f5f9";
  g.font = "800 60px system-ui, sans-serif";
  g.fillText(`✅ ${card.title}`, w / 2, 380);
  g.fillStyle = "#34d399";
  g.font = "900 150px system-ui, sans-serif";
  g.fillText(card.figure, w / 2, 590);
  g.fillStyle = "#94a3b8";
  g.font = "600 36px system-ui, sans-serif";
  g.fillText(card.sub, w / 2, 940);
  g.font = "500 28px system-ui, sans-serif";
  g.fillText("Trading is risky. Not financial advice.", w / 2, 990);
  return c;
}

/** Shares the card (or saves it). Resolves "shared", "saved" or "cancelled". */
export async function shareWinCard(card: ShareCard): Promise<"shared" | "saved" | "cancelled"> {
  const canvas = draw(card);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
  if (!blob) throw new Error("Couldn't make the picture.");
  const file = new File([blob], "og-b0t-win.png", { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: card.title, text: `${card.title}: ${card.figure}` });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "saved";
}
