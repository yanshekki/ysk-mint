import { useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { useTranslation } from "react-i18next";
import { OHLCV_BUCKET_SEC } from "../../lib/poolOhlcv.ts";
import { pickCandleBucket, swapsToCandles, type SwapCandle } from "../../lib/swapCandles.ts";
import type { SwapRow } from "../../lib/usePairSwaps.ts";
import { useResolvedTheme, useUserSettings } from "../../lib/userSettings.ts";
import { SkeletonChart } from "../../shared/ui/Skeleton.tsx";

type OhlcvTf = 900 | 3600 | 14400 | 86400;

function cssVar(name: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function aggregateCandles(src: SwapCandle[], bucketSec: number): SwapCandle[] {
  if (!src.length || bucketSec <= OHLCV_BUCKET_SEC) return src;
  const map = new Map<number, SwapCandle>();
  for (const c of src) {
    const slot = Math.floor(c.time / bucketSec) * bucketSec;
    const prev = map.get(slot);
    if (!prev) {
      map.set(slot, { ...c, time: slot });
    } else {
      prev.high = Math.max(prev.high, c.high);
      prev.low = Math.min(prev.low, c.low);
      prev.close = c.close;
      prev.volume += c.volume;
    }
  }
  return [...map.values()].sort((a, b) => a.time - b.time);
}

export function PairTradeChart({
  ohlcv = [],
  rows = [],
  waiting = false,
}: {
  ohlcv?: SwapCandle[];
  rows?: SwapRow[];
  waiting?: boolean;
}) {
  const { t } = useTranslation();
  const resolvedTheme = useResolvedTheme();
  const buyColor = useUserSettings((s) => s.buyColor);
  const sellColor = useUserSettings((s) => s.sellColor);
  const [tfSec, setTfSec] = useState<OhlcvTf>(900);
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const tickCandles = useMemo(() => swapsToCandles(rows), [rows]);
  const hasOhlcv = ohlcv.length > 0;
  const rawCandles = useMemo(() => {
    if (hasOhlcv) return aggregateCandles(ohlcv, tfSec);
    return waiting ? [] : tickCandles;
  }, [hasOhlcv, ohlcv, tfSec, tickCandles, waiting]);

  const bucket = hasOhlcv ? tfSec : pickCandleBucket(rows);
  const asArea = rawCandles.length > 0 && rawCandles.length < 8;

  useEffect(() => {
    const el = host.current;
    if (!el || !rawCandles.length) return;
    const buy = buyColor || cssVar("--trade-buy", "#10b981");
    const sell = sellColor || cssVar("--trade-sell", "#ef4444");
    const text = cssVar("--text-sub", resolvedTheme === "dark" ? "#94a3b8" : "#475569");
    const grid = resolvedTheme === "dark" ? "rgba(148, 163, 184, 0.09)" : "rgba(15, 23, 42, 0.06)";
    const bg = cssVar("--bg-white", resolvedTheme === "dark" ? "#0f1623" : "#ffffff");
    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        attributionLogo: true,
      },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { borderColor: grid },
      timeScale: { borderColor: grid, timeVisible: bucket < 86400, secondsVisible: bucket <= 60 },
      crosshair: { mode: CrosshairMode.Normal },
      autoSize: true,
    });
    chartRef.current = chart;
    const candleData = rawCandles.map((c) => ({
      time: c.time as UTCTimestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    const volData = rawCandles.map((c) => ({
      time: c.time as UTCTimestamp,
      value: c.volume,
      color: c.close >= c.open ? `${buy}88` : `${sell}88`,
    }));
    if (asArea) {
      const area = chart.addSeries(AreaSeries, {
        lineColor: buy,
        topColor: `${buy}44`,
        bottomColor: `${buy}00`,
        lineWidth: 2,
        priceLineVisible: true,
      });
      area.setData(candleData.map((c) => ({ time: c.time, value: c.close })));
    } else {
      const series = chart.addSeries(CandlestickSeries, {
        upColor: buy,
        downColor: sell,
        borderUpColor: buy,
        borderDownColor: sell,
        wickUpColor: buy,
        wickDownColor: sell,
      });
      series.setData(candleData);
    }
    const vol = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "vol",
    });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
    vol.setData(volData);
    chart.timeScale().fitContent();
    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [asArea, bucket, buyColor, rawCandles, resolvedTheme, sellColor]);

  if (waiting && !rawCandles.length) {
    return (
      <div className="pair-chart-wrap pair-chart-tall">
        <div className="me-card-head">
          <b>{t("lp.chart")}</b>
          <span className="me-count">{t("lp.chartTf15m")}</span>
        </div>
        <SkeletonChart height={320} />
      </div>
    );
  }

  if (!rawCandles.length) return null;

  const fallbackTf = bucket >= 900 ? t("lp.chartTf15m") : bucket >= 300 ? t("lp.chartTf5m") : t("lp.chartTf1m");
  const tfOptions: Array<[OhlcvTf, string]> = [
    [900, t("lp.chartTf15m")],
    [3600, "1H"],
    [14400, "4H"],
    [86400, "1D"],
  ];

  return (
    <div className="pair-chart-wrap pair-chart-tall">
      <div className="me-card-head">
        <b>{t("lp.chart")}</b>
        {hasOhlcv ? (
          <div style={{ marginInlineStart: "auto", display: "flex", gap: 4 }}>
            {tfOptions.map(([sec, lbl]) => (
              <button
                key={sec}
                type="button"
                className={`me-chip ${tfSec === sec ? "me-chip-on" : ""}`}
                style={{ height: 28, padding: "0 10px", fontSize: 12 }}
                onClick={() => setTfSec(sec)}
              >
                {lbl}
              </button>
            ))}
          </div>
        ) : (
          <span className="me-count">{fallbackTf}</span>
        )}
      </div>
      <div className="pair-chart" ref={host} />
    </div>
  );
}
