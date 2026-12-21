import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { LocaleLink as Link } from "../../app/LocaleLink.tsx";
import { localePath } from "../../lib/locale.ts";
import { useTranslation } from "react-i18next";
import { useAccount } from "wagmi";
import { featuredChains, isConfigured, launchContracts } from "@ysk-mint/config";
import { useLpFeed, type LpFilter, type LpRow } from "../../lib/useLpFeed.ts";
import { useDexMarkets, type MarketRow } from "../../lib/useDexMarkets.ts";
import { useDexLp, type MyLpRow } from "../../lib/useDexLp.ts";
import { fmtCompact, fmtDepthUsd, fmtQuoteUsd, fmtUsdc } from "../../lib/defiQuotes.ts";
import { chainIcon } from "../../lib/chainIcon.ts";
import { useNativeWallets } from "../../lib/nativeWallets.ts";
import { useCardanoHoldings } from "../../lib/useHoldings.ts";
import { ChipBusy } from "../../shared/ui/LiveDock.tsx";
import { useLiveStatus } from "../../lib/liveStatus.ts";
import { SortHead, useSort } from "../../shared/ui/SortTable.tsx";
import { Metric } from "../../shared/ui/Metric.tsx";
import { SegmentedTabs } from "../../shared/ui/SegmentedTabs.tsx";
import { SkeletonRows } from "../../shared/ui/Skeleton.tsx";
import { WipeButton } from "../../shared/ui/WipeButton.tsx";
import { useUserSettings } from "../../lib/userSettings.ts";
import { isTokenizedUsEquityPair } from "../../lib/usEquity.ts";

/** High-usage chains shown before 「更多」. Order follows featuredChains(). */
const PRIMARY_MARKET_IDS = new Set([1, 101, 56, 8453, 42161, 43114, 137, 784, 607, 637, 999, 146, 80094]);
const MARKET_PAGE = 50;
const MARKETS_KEY = "ysk-markets";

function tokenImgFallback(symbol: string) {
  return (e: { currentTarget: HTMLImageElement }) => {
    const el = e.currentTarget;
    if (el.dataset.fb) return;
    el.dataset.fb = "1";
    el.src = /usd/i.test(symbol) ? "/tokens/usdc.png" : "/tokens/eth.png";
  };
}
function parseChain(raw: string | null): number | "all" {
  if (!raw || raw === "all") return "all";
  const n = Number(raw);
  return Number.isFinite(n) ? n : "all";
}

function normTok(s: string) {
  return s.toLowerCase().replace(/^w/, "");
}

/** Whole-token match. "near" must not hit LINEAR. */
function symHit(sym: string, needle: string) {
  const s = normTok(sym);
  const n = needle.toLowerCase().replace(/^w/, "");
  if (!n) return false;
  if (s === n) return true;
  if (n === "usd") return s.startsWith("usd");
  return false;
}

export function persistMarketsQuery(q: string, chain: number | "all", n: number) {
  try {
    sessionStorage.setItem(MARKETS_KEY, JSON.stringify({ q, chain, n }));
  } catch {
    /* ignore */
  }
}

export function marketsHref() {
  try {
    const raw = sessionStorage.getItem(MARKETS_KEY);
    if (!raw) return localePath("/");
    const saved = JSON.parse(raw) as { q?: string; chain?: number | "all"; n?: number };
    const p = new URLSearchParams();
    if (saved.q) p.set("q", saved.q);
    if (saved.chain && saved.chain !== "all") p.set("chain", String(saved.chain));
    if (saved.n && saved.n !== MARKET_PAGE) p.set("n", String(saved.n));
    const s = p.toString();
    return localePath(s ? `/?${s}` : "/");
  } catch {
    return localePath("/");
  }
}

function fmtUnlock(ts: number) {
  if (!ts) return "—";
  return new Date(ts * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

function short(a: string) {
  if (!a || a.length < 10) return a || "—";
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

export function LpPage() {
  const { t } = useTranslation();
  const { address } = useAccount();
  const native = useNativeWallets();
  const ada = useCardanoHoldings(native.cardanoAddress, {
    addresses: native.cardanoAddresses,
    stake: native.cardanoStake,
    sync: native.cardanoSync,
  });
  const disabledChains = useUserSettings((s) => s.disabledChains);
  const featured = featuredChains().filter((c) => !disabledChains.includes(c.chainId));
  const [params, setParams] = useSearchParams();
  const filter = parseChain(params.get("chain"));
  const urlQ = params.get("q") ?? "";
  const [marketQ, setMarketQ] = useState(urlQ);
  const marketQRef = useRef(marketQ);
  marketQRef.current = marketQ;
  const searchFocused = useRef(false);
  const restored = useRef(false);
  const shownCap = Math.max(MARKET_PAGE, Number(params.get("n")) || MARKET_PAGE);
  const [moreChains, setMoreChains] = useState(false);
  const primaryChains = useMemo(() => featured.filter((c) => PRIMARY_MARKET_IDS.has(c.chainId)), [featured]);
  const extraChains = useMemo(() => featured.filter((c) => !PRIMARY_MARKET_IDS.has(c.chainId)), [featured]);
  const visibleChains = useMemo(() => {
    if (moreChains) return featured;
    const pinned = extraChains.filter((c) => c.chainId === filter);
    return pinned.length ? [...primaryChains, ...pinned] : primaryChains;
  }, [featured, moreChains, extraChains, primaryChains, filter]);
  const selected = filter === "all" ? undefined : featured.find((c) => c.chainId === filter);
  const lockFilter: LpFilter = filter === "all" ? "all" : (selected?.key ?? "all");
  const markets = useDexMarkets(filter);
  const adaUnitsKey = useMemo(
    () =>
      ada.rows
        .map((r) => r.contract)
        .filter((x): x is string => Boolean(x))
        .join("|"),
    [ada.rows],
  );
  const mine = useDexLp(address, filter, {
    near: native.nearAccount,
    cardanoUnits: adaUnitsKey ? adaUnitsKey.split("|") : [],
  });
  const locks = useLpFeed(lockFilter);
  const jobs = useLiveStatus((s) => s.jobs);
  const reading = useMemo(() => {
    const marketJobs = jobs.filter((j) => j.kind === "markets" && j.phase !== "fail");
    return marketJobs.find((j) => j.phase === "run") ?? marketJobs[0];
  }, [jobs]);
  const readingShort = featured.find((c) => c.chainId === reading?.chainId)?.short;
  const marketGet = useCallback((r: MarketRow, k: string) => {
    if (k === "name") return `${r.symbolA}/${r.symbolB}`;
    if (k === "quote") return r.price;
    if (k === "venues") return r.venues.length || r.venueNames.length;
    return r.depth;
  }, []);
  const marketFiltered = useMemo(() => {
    const rows = markets.rows.filter((r) => !isTokenizedUsEquityPair(r));
    const q = marketQ.trim().toLowerCase();
    if (!q) return rows;
    const addrQ = q.startsWith("0x") || (q.length >= 8 && /^[0-9a-f]+$/.test(q));
    const parts = q.split(/[/\s]+/).filter(Boolean);
    return rows.filter((r) => {
      if (parts.length >= 2) {
        const [qa, qb] = parts;
        return (symHit(r.symbolA, qa) && symHit(r.symbolB, qb)) || (symHit(r.symbolA, qb) && symHit(r.symbolB, qa));
      }
      if (symHit(r.symbolA, q) || symHit(r.symbolB, q)) return true;
      if (r.venueNames.some((n) => n.toLowerCase().includes(q))) return true;
      if (filter === "all" && r.chainShort.toLowerCase() === q) return true;
      if (addrQ && (r.tokenA.toLowerCase().includes(q) || r.tokenB.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [filter, marketQ, markets.rows]);
  const marketSort = useSort(marketFiltered, "depth", marketGet);
  const marketVisible = useMemo(() => marketSort.sorted.slice(0, shownCap), [shownCap, marketSort.sorted]);
  const marketMore = marketVisible.length < marketSort.sorted.length;
  useEffect(() => {
    if (filter !== "all" && !PRIMARY_MARKET_IDS.has(filter)) setMoreChains(true);
  }, [filter]);
  useEffect(() => {
    if (searchFocused.current) return;
    if (urlQ !== marketQRef.current) setMarketQ(urlQ);
  }, [urlQ]);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const here = new URLSearchParams(window.location.search);
    if (here.get("q") || here.get("chain") || here.get("n")) return;
    if (searchFocused.current || marketQRef.current) return;
    try {
      const raw = sessionStorage.getItem(MARKETS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { q?: string; chain?: number | "all"; n?: number };
      const p = new URLSearchParams();
      if (saved.q) p.set("q", saved.q);
      if (saved.chain && saved.chain !== "all") p.set("chain", String(saved.chain));
      if (saved.n && saved.n !== MARKET_PAGE) p.set("n", String(saved.n));
      if (![...p.keys()].length) return;
      if (saved.q) setMarketQ(saved.q);
      setParams(p, { replace: true });
    } catch {
      /* ignore */
    }
  }, [setParams]);
  const writeSearch = useCallback(
    (q: string) => {
      const cur = new URLSearchParams(window.location.search).get("q") ?? "";
      if (cur === q) return;
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (!q) p.delete("q");
          else p.set("q", q);
          p.delete("n");
          return p;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  useEffect(() => {
    persistMarketsQuery(marketQ, filter, shownCap);
  }, [filter, marketQ, shownCap]);
  useEffect(() => {
    const handle = window.setTimeout(() => writeSearch(marketQ), 250);
    return () => window.clearTimeout(handle);
  }, [marketQ, writeSearch]);

  function setChainFilter(next: number | "all") {
    persistMarketsQuery(marketQ, next, shownCap);
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      if (next === "all") p.delete("chain");
      else p.set("chain", String(next));
      p.delete("n");
      return p;
    });
  }
  const lpGet = useCallback((r: MyLpRow, k: string) => {
    if (k === "name") return `${r.symbolA}/${r.symbolB}`;
    if (k === "venues") return r.venueCount;
    const n = Number(r.valueHint);
    return Number.isFinite(n) ? n : null;
  }, []);
  const lpSort = useSort(mine.rows, "value", lpGet);
  const lockGet = useCallback((r: LpRow, k: string) => {
    if (k === "name") return r.symbol;
    if (k === "unlock") return r.unlockAt;
    return Number(r.liquidity);
  }, []);
  const lockSort = useSort(locks.rows, "amount", lockGet);
  const marketStats = useMemo(() => {
    let totalDepth = 0;
    const chainsSet = new Set<number>();
    for (const r of marketFiltered) {
      if (r.depth && Number.isFinite(r.depth)) totalDepth += r.depth;
      chainsSet.add(r.chainId);
    }
    return { totalDepth, pairs: marketFiltered.length, chains: chainsSet.size };
  }, [marketFiltered]);

  const tickerPairs = useMemo(() => {
    if (!marketFiltered.length) return [];
    return marketFiltered
      .slice()
      .sort((a, b) => (b.depth || 0) - (a.depth || 0))
      .slice(0, 12);
  }, [marketFiltered]);

  const fallbackTicker = useMemo(
    () => [t("app.tagline"), t("lp.kicker"), t("home.honesty"), t("nav.lp"), t("nav.stocks"), t("nav.lend"), t("nav.create"), t("nav.transfer")],
    [t],
  );

  const renderTickerGroup = (suffix: string, hidden?: boolean) => (
    <div style={{ display: "flex", alignItems: "center" }} aria-hidden={hidden || undefined}>
      {tickerPairs.length > 0
        ? tickerPairs.map((r) => (
            <Link
              key={`${r.pairId}-${suffix}`}
              to={`/pair/${r.chainId}/${encodeURIComponent(r.tokenA)}/${encodeURIComponent(r.tokenB)}`}
              className="ysk-ticker-item"
              tabIndex={hidden ? -1 : undefined}
            >
              <span className="ysk-ticker-sym">
                {r.symbolA}/{r.symbolB}
              </span>
              <span className="ysk-ticker-chain">{r.chainShort}</span>
              <span className="ysk-ticker-price">{r.price == null ? "—" : fmtQuoteUsd(r.price)}</span>
            </Link>
          ))
        : fallbackTicker.map((txt, idx) => (
            <span key={`${idx}-${suffix}`} className="ysk-ticker-item">
              <span className="ysk-ticker-sym">{txt}</span>
            </span>
          ))}
    </div>
  );

  return (
    <section className="workspace">
      {/* Compact Architectural Hero Band (ysk.hk layout rhythm) */}
      <div className="ysk-hero">
        <div className="arch-shell">
          <div className="ysk-hero-grid">
            <div className="ysk-hero-lead">
              <p className="ysk-hero-kicker">
                {t("lp.kicker")} · {t("app.name")}
              </p>
              <h1 className="display-hero">{t("home.title")}</h1>
              <p className="ysk-hero-body">{t("lp.hint")}</p>
            </div>
            <div className="ysk-hero-side">
              <div className="ysk-hero-actions">
                <WipeButton to="/create" variant="primary">
                  ✦ {t("home.cta")}
                </WipeButton>
                <WipeButton to="/me" variant="secondary">
                  {t("nav.me")}
                </WipeButton>
              </div>
              <p className="ysk-hero-note">
                {t("home.honesty")} · {t("app.tagline")}
              </p>
            </div>
          </div>

          <div className="ysk-hero-kpis">
            <div className="ysk-hero-kpi">
              <span className="ysk-hero-kpi-label">{t("lp.depth")}</span>
              <b className="display-metric num">
                {markets.loading && !marketStats.totalDepth ? "…" : marketStats.totalDepth > 0 ? `$${fmtCompact(marketStats.totalDepth)}` : "—"}
              </b>
            </div>
            <div className="ysk-hero-kpi">
              <span className="ysk-hero-kpi-label">{t("lp.markets")}</span>
              <b className="display-metric num">{markets.loading && !marketStats.pairs ? "…" : marketStats.pairs}</b>
            </div>
            <div className="ysk-hero-kpi">
              <span className="ysk-hero-kpi-label">{t("lp.cols.chain")}</span>
              <b className="display-metric num">{markets.loading && !marketStats.chains ? "…" : marketStats.chains || visibleChains.length}</b>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Infinite Ticker Marquee Strip */}
      <div className="ysk-ticker" aria-label={t("lp.markets")}>
        <div className="marquee-track">
          {renderTickerGroup("a")}
          {renderTickerGroup("b", true)}
        </div>
      </div>

      <div className="workspace-scroll">
        <div className="me-desk">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
            <SegmentedTabs
              value="crypto"
              items={[
                { id: "crypto", label: t("nav.lp"), href: "/" },
                { id: "stocks", label: t("nav.stocks"), href: "/stocks" },
              ]}
            />
          </div>
          <div className="me-chips">
            <button type="button" className={`me-chip ${filter === "all" ? "me-chip-on" : ""}`} onClick={() => setChainFilter("all")}>
              {t("lp.all")}
            </button>
            {visibleChains.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`me-chip ${filter === c.chainId ? "me-chip-on" : ""}`}
                onClick={() => setChainFilter(c.chainId)}
              >
                <img src={chainIcon(c)} alt="" width={20} height={20} />
                {c.short}
                <ChipBusy chainId={c.chainId} />
              </button>
            ))}
            {extraChains.length ? (
              <button type="button" className={`me-chip ${moreChains ? "me-chip-on" : ""}`} onClick={() => setMoreChains((v) => !v)}>
                {moreChains ? t("lp.lessChains") : t("lp.moreChains")}
                <span className="me-count">{extraChains.length}</span>
              </button>
            ) : null}
          </div>

          {mine.rows.length ? (
            <section className="me-card">
              <div className="me-card-head">
                <b>{t("lp.myLp")}</b>
                <span className="me-count">{mine.rows.length}</span>
              </div>
              <div className="me-cols me-cols-5">
                <SortHead id="name" label={t("lp.myLp")} active={lpSort.key === "name"} dir={lpSort.dir} onToggle={lpSort.toggle} align="left" />
                <SortHead id="venues" label={t("lp.poolCount")} active={lpSort.key === "venues"} dir={lpSort.dir} onToggle={lpSort.toggle} />
                <SortHead id="value" label={t("me.value")} active={lpSort.key === "value"} dir={lpSort.dir} onToggle={lpSort.toggle} />
                <span />
              </div>
              <div className="me-list">
                {lpSort.sorted.map((r) => (
                  <Link key={r.pairId} to={`/pair/${r.chainId}/${encodeURIComponent(r.tokenA)}/${encodeURIComponent(r.tokenB)}`} className="me-token me-token-5">
                    <span className="holding-ico-wrap">
                      <img src={r.iconA} alt="" className="holding-ico" onError={tokenImgFallback(r.symbolA)} />
                      <span className="holding-chain-tag">{r.symbolB.slice(0, 3)}</span>
                    </span>
                    <div className="holding-meta">
                      <b>
                        {r.symbolA}/{r.symbolB}
                      </b>
                      <span>{r.venueNames.join(" · ") || t("lp.venues")}</span>
                    </div>
                    <span className="num me-price">{r.venueCount}</span>
                    <span className="num holding-amt">{r.valueHint === "—" ? "—" : fmtUsdc(Number(r.valueHint))}</span>
                    <span className="num me-value" />
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          <section className="me-card">
            <div className="me-card-head">
              <b>{t("lp.markets")}</b>
              <input
                className="me-filter"
                type="text"
                value={marketQ}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                onFocus={() => {
                  searchFocused.current = true;
                }}
                onBlur={() => {
                  searchFocused.current = false;
                  writeSearch(marketQRef.current);
                }}
                onChange={(e) => setMarketQ(e.target.value)}
                placeholder={t("lp.search")}
                aria-label={t("lp.search")}
              />
              <span className="me-count">{markets.loading && !markets.rows.length ? "…" : marketSort.sorted.length}</span>
            </div>
            {markets.error && !markets.rows.length ? (
              <p className="me-card-empty">{t("lp.rpcError")}</p>
            ) : !markets.rows.length && markets.loading ? (
              <SkeletonRows count={8} />
            ) : !markets.rows.length ? (
              <p className="me-card-empty">{t("lp.emptyMarkets")}</p>
            ) : !marketSort.sorted.length ? (
              <p className="me-card-empty">{t("lp.emptyFilter")}</p>
            ) : (
              <div className="me-list">
                <div className="me-cols me-cols-5 me-cols-markets">
                  <SortHead id="name" label={t("lp.markets")} active={marketSort.key === "name"} dir={marketSort.dir} onToggle={marketSort.toggle} align="left" />
                  <SortHead id="quote" label={t("me.quote")} active={marketSort.key === "quote"} dir={marketSort.dir} onToggle={marketSort.toggle} />
                  <SortHead id="venues" label={t("lp.poolCount")} active={marketSort.key === "venues"} dir={marketSort.dir} onToggle={marketSort.toggle} />
                  <SortHead id="depth" label={t("lp.depth")} active={marketSort.key === "depth"} dir={marketSort.dir} onToggle={marketSort.toggle} />
                </div>
                {markets.loading && readingShort ? <p className="me-card-empty">{t("lp.loadingChain", { chain: readingShort })}</p> : null}
                {marketVisible.map((r) => (
                  <Link key={r.pairId} to={`/pair/${r.chainId}/${encodeURIComponent(r.tokenA)}/${encodeURIComponent(r.tokenB)}`} className="me-token me-token-5 me-token-markets">
                    <span className="holding-ico-wrap">
                      <img src={r.iconA} alt="" className="holding-ico" onError={tokenImgFallback(r.symbolA)} />
                      <span className="holding-chain-tag">{r.chainShort}</span>
                    </span>
                    <div className="holding-meta">
                      <b>
                        {r.symbolA}/{r.symbolB}
                      </b>
                      <span>{r.venueNames.join(" · ")}</span>
                    </div>
                    <Metric className="num me-price" label={t("me.quote")}>
                      {r.price == null ? "—" : fmtQuoteUsd(r.price)}
                    </Metric>
                    <Metric className="num holding-amt" label={t("lp.poolCount")}>
                      {r.venues.length || r.venueNames.length}
                    </Metric>
                    <Metric className="num me-value" label={t("lp.depth")}>
                      {r.depth ? fmtDepthUsd(r.depth) : "—"}
                    </Metric>
                  </Link>
                ))}
                {marketMore ? (
                  <button
                    type="button"
                    className="me-more-rows"
                    onClick={() =>
                      setParams((prev) => {
                        const p = new URLSearchParams(prev);
                        p.set("n", String(shownCap + MARKET_PAGE));
                        return p;
                      })
                    }
                  >
                    {t("lp.moreRows")}
                  </button>
                ) : null}
                <p className="me-shown">{t("lp.shown", { shown: marketVisible.length, total: marketSort.sorted.length })}</p>
              </div>
            )}
          </section>

          {locks.rows.length ? (
            <section className="me-card">
              <div className="me-card-head">
                <b>{t("lp.productLocks")}</b>
                <span className="me-count">{locks.rows.length}</span>
              </div>
              <div className="me-cols me-cols-5">
                <SortHead id="name" label={t("lp.cols.token")} active={lockSort.key === "name"} dir={lockSort.dir} onToggle={lockSort.toggle} align="left" />
                <SortHead id="unlock" label={t("lp.cols.unlock")} active={lockSort.key === "unlock"} dir={lockSort.dir} onToggle={lockSort.toggle} />
                <SortHead id="amount" label={t("lp.cols.amount")} active={lockSort.key === "amount"} dir={lockSort.dir} onToggle={lockSort.toggle} />
                <span />
              </div>
              <div className="me-list">
                {lockSort.sorted.map((r) => (
                  <div key={`${r.chainId}-${r.lockId}-${r.lpToken}`} className="me-token me-token-5">
                    <span className="holding-ico-wrap">
                      <span className="holding-ico me-oft-mark">LP</span>
                    </span>
                    <div className="holding-meta">
                      <b>{r.symbol}</b>
                      <span className="num">
                        {r.chainShort} · {short(r.lpToken)} · {r.mode === 1 ? t("lp.burn") : t("lp.timed")}
                      </span>
                    </div>
                    <span className="num me-price">{r.mode === 1 ? "—" : fmtUnlock(r.unlockAt)}</span>
                    <span className="num holding-amt">{Number(r.liquidity).toLocaleString(undefined, { maximumFractionDigits: 4 })}</span>
                    <span className="num me-value">
                      {isConfigured(launchContracts(r.chainKey)) ? (
                        <a href={`${r.explorer}/address/${r.lpToken}`} target="_blank" rel="noreferrer">
                          {t("lp.open")}
                        </a>
                      ) : null}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </section>
  );
}
