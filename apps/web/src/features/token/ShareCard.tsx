import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../shared/ui/Button.tsx";

export function ShareCard({
  name,
  symbol,
  chainName,
  supply,
  address,
  badges = [],
}: {
  name: string;
  symbol?: string;
  chainName?: string;
  supply?: string;
  address: string;
  badges?: string[];
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLCanvasElement>(null);

  function draw() {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;

    // Deep obsidian background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#080c14");
    bg.addColorStop(1, "#0f172a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Top signature gradient bar
    const accent = ctx.createLinearGradient(0, 0, W, 0);
    accent.addColorStop(0, "#2563eb");
    accent.addColorStop(0.55, "#0d9488");
    accent.addColorStop(1, "#10b981");
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 10);

    // Subtle border frame
    ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 28, W - 48, H - 52);

    // Header brand kicker
    ctx.fillStyle = "#60a5fa";
    ctx.font = "700 16px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(`YSK MINT · ${(chainName || "OMNICHAIN OFT").toUpperCase()}`, 52, 74);

    // Token Name & Symbol
    const title = [name || t("app.name"), symbol ? `(${symbol})` : ""].filter(Boolean).join(" ");
    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 44px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(title.slice(0, 32), 52, 136);

    // Supply line if present
    if (supply && supply !== "…") {
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 20px 'IBM Plex Mono', ui-monospace, monospace";
      ctx.fillText(`Supply: ${supply}${symbol ? ` ${symbol}` : ""}`, 52, 178);
    }

    // Safety badges
    const tags = badges.length ? badges : ["LayerZero OFT", "On-Chain Verified"];
    let tx = 52;
    ctx.font = "700 14px 'Plus Jakarta Sans', system-ui, sans-serif";
    for (const tag of tags.slice(0, 4)) {
      const w = ctx.measureText(tag).width + 24;
      ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
      ctx.fillRect(tx, 204, w, 32);
      ctx.fillStyle = "#34d399";
      ctx.fillText(tag, tx + 12, 225);
      tx += w + 10;
    }

    // Contract address & footer
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 16px 'IBM Plex Mono', ui-monospace, monospace";
    ctx.fillText(address, 52, H - 72);

    ctx.fillStyle = "#64748b";
    ctx.font = "600 15px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(`${t("token.shareMark")} · mint.ysk.hk`, 52, H - 42);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(symbol || name || "ysk-mint").toLowerCase().replace(/[^a-z0-9-]+/g, "-")}-card.png`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <canvas ref={ref} width={960} height={360} className="hidden" />
      <Button type="button" variant="ghost" onClick={draw}>
        {t("token.share")}
      </Button>
      <span className="field-note" style={{ marginTop: 0 }}>
        {t("token.shareNote")}
      </span>
    </div>
  );
}
