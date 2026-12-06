import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { LocaleLink as Link } from "../../app/LocaleLink.tsx";
import { localePath } from "../../lib/locale.ts";
import { AddrIdCard } from "../settings/AddrFields.tsx";
import { PeekDialog } from "./PeekDialog.tsx";
import { MeQuoteRefresh } from "./MeQuoteRefresh.tsx";
import { NftDesk } from "./NftDesk.tsx";
import { TxDesk } from "./TxDesk.tsx";
import { useAddressTxs } from "../../lib/useAddressTxs.ts";
import { nftIndexed, useAddressNfts } from "../../lib/nfts.ts";
import { txIndexed } from "../../lib/txIndex.ts";
import { useActiveSnap, useAddressSets } from "../../lib/addressSets.ts";
import { SHARE_SOFT, applyPeekHash, peekGoBack, shareUrl, usePeekBack } from "../../lib/shareSet.ts";
import { formatUnits, parseAbiItem, type Address } from "viem";
import { useConfig } from "wagmi";
import { getPublicClient } from "wagmi/actions";
import { CHAINS, evmEnabledChains, featuredChains, isConfigured, type ChainDefinition } from "@ysk-mint/sdk";
import {
  useAptosHoldings,
  useBitcoinHoldings,
  useCardanoHoldings,
  useCelestiaHoldings,
  useCosmosHoldings,
  useEvmHoldings,
  useHyperCoreHoldings,
  useNearHoldings,
  useOsmosisHoldings,
  useSolanaHoldings,
  useStarknetHoldings,
  useStellarHoldings,
  useSuiHoldings,
  useTonHoldings,
  useTronHoldings,
  useXrplHoldings,
  type HoldingRow,
} from "../../lib/useHoldings.ts";
import { useNativeWallets } from "../../lib/nativeWallets.ts";
import { stakeFromPayment } from "../../lib/cardanoCip30.ts";
import { resolvedContracts } from "../../lib/launchStack.ts";
import { useWizard } from "../wizard/store.ts";
import { useUserSettings } from "../../lib/userSettings.ts";
import { isDefiEnabled } from "../../lib/defiScan.ts";
import { accountCache } from "../../lib/defi/cache.ts";
import { chainIcon } from "../../lib/chainIcon.ts";
import { Badge } from "../../shared/ui/TokenRow.tsx";
import { ChipBusy } from "../../shared/ui/LiveDock.tsx";
import { trackLive, useLiveStatus } from "../../lib/liveStatus.ts";
import { TOKEN_CATALOG, catalogToken, nativeDecimals } from "../../lib/tokenRegistry.ts";
import { DEX, isLst, SOL_NATIVE_MINT } from "../../lib/defiAddresses.ts";
import { fmtUsdc, quoteHoldsForUnknown, quoteKey, quoteSolMints, type Quote } from "../../lib/defiQuotes.ts";
import { oracleTokenUsdc } from "../../lib/oracle.ts";
import { invalidateHoldingsRefresh } from "../../lib/quoteRefresh.ts";
import { readAave, readUniV3, type AaveCard, type ProtocolLine, type UniCard } from "../../lib/defiPositions.ts";
import { dexBrandHref } from "../../lib/dexApp.ts";
import { lendAppHref, stakeAppHref, stakeBrandName } from "../../lib/lendApp.ts";
import { readExtraLending, type LendCard } from "../../lib/lendingExtra.ts";
import { readNativeLending } from "../../lib/lendingNative.ts";
import { SortHead, useSort, type SortDir } from "../../shared/ui/SortTable.tsx";
import { Metric } from "../../shared/ui/Metric.tsx";
import { SegmentedTabs } from "../../shared/ui/SegmentedTabs.tsx";
import { SkeletonRows } from "../../shared/ui/Skeleton.tsx";
import { readBurrow } from "../../lib/nearDex.ts";
import {
  lstStakeLines,
  readAdaStake,
  readNightThaw,
  NIGHT_UNIT,
  readBenqiMarkets,
  readCosmosStake,
  readLidoQueue,
  readNearStake,
  readPinnedLst,
  readSavaxUnlocks,
  readSolStake,
  readSkrStake,
  SKR_MINT,
  readSuiStake,
  readTronStake,
  readAvaxPStake,
  readEthBeaconStake,
  readHyperliquidDesk,
  stakeBadge,
  stakeSubtitle,
  type StakeLine,
} from "../../lib/stakingPositions.ts";
import { readAdaHoldingsLp, readEvmV2HoldingsLp, readNearHoldingsLp, readSolHoldingsLp } from "../../lib/holdingsLp.ts";
import { fmtApy } from "../../lib/lendFormat.ts";

const launchEvent = parseAbiItem(
  "event Launch(address indexed token, address indexed deployer, bytes32 indexed salt, string name, string symbol, uint8 supplyMode)",
);

const GROUPS = featuredChains();

type LaunchRow = { token: `0x${string}`; name: string; symbol: string; chainId: number; chain: string };

function short(v: string, head = 6, tail = 4) {
  if (!v || v.length <= head + tail + 1) return v || "—";
  return `${v.slice(0, head)}…${v.slice(-tail)}`;
}

function chainOf(chainId: number): ChainDefinition | undefined {
  return Object.values(CHAINS).find((c) => c.chainId === chainId);
}

function explorerFor(chainId: number, contract?: string) {
  const chain = chainOf(chainId);
  if (!chain || !contract) return undefined;
  if (chain.vm === "solana") {
    const base = chain.explorer.split("?")[0].replace(/\/$/, "");
    const q = chain.explorer.includes("cluster=") ? `?${chain.explorer.split("?")[1]}` : "";
    return `${base}/token/${contract}${q}`;
  }
  if (chain.vm === "near") return `${chain.explorer}/token/${contract}`;
  if (chain.vm === "cardano") return `${chain.explorer}/token/${contract}`;
  if (chain.vm === "tron") return `${chain.explorer}/#/token20/${contract}`;
  if (chain.vm === "sui") return `${chain.explorer}/mainnet/object/${contract}`;
  if (chain.vm === "ton") return `${chain.explorer}/${contract}`;
  if (chain.vm === "aptos") return `${chain.explorer}/fungible_asset/${contract}`;
  if (chain.vm === "hypercore") return chain.explorer;
  if (chain.vm === "bitcoin") return `${chain.explorer}/address/${contract}`;
  if (chain.vm === "xrpl") return `${chain.explorer}/accounts/${contract}`;
  if (chain.vm === "stellar") return `${chain.explorer}/account/${contract}`;
  if (chain.vm === "cosmos") return `${chain.explorer}/address/${contract}`;
  if (chain.vm === "starknet") return `${chain.explorer}/contract/${contract}`;
  return `${chain.explorer}/token/${contract}`;
}

function rowDecimals(r: HoldingRow) {
  return r.decimals ?? TOKEN_CATALOG.find((t) => t.id === r.id)?.decimals ?? 18;
}

function valued(raw: bigint, decimals: number, q?: Quote | null) {
  if (!q || !(q.usdc > 0) || !Number.isFinite(q.usdc)) return null;
  const n = Number(formatUnits(raw, decimals));
  return Number.isFinite(n) ? n * q.usdc : null;
}

function unknownToken(r: HoldingRow) {
  if (r.native) return false;
  return r.id.startsWith("disc-") || r.id.startsWith("ada-");
}

function listedHolding(r: HoldingRow, q: Quote | undefined, hideZero: boolean) {
  if (unknownToken(r)) {
    if (r.raw <= 0n || r.amount === "—") return false;
    const v = valued(r.raw, rowDecimals(r), q);
    if (v == null) return false;
    return quoteHoldsForUnknown(v, q?.depth);
  }
  if (!hideZero) return true;
  return r.raw > 0n && r.amount !== "—";
}

function lineKey(l: ProtocolLine) {
  const status = "status" in l ? String((l as StakeLine).status ?? "") : "";
  return `${l.chainId}:${(l.contract ?? l.id).toLowerCase()}:${l.side ?? ""}:${l.symbol}:${status}`;
}

function lineDecimals(l: ProtocolLine) {
  if (typeof l.decimals === "number" && l.decimals >= 0) return l.decimals;
  if (l.contract) {
    const hit = catalogToken(l.chainId, l.contract);
    if (hit) return hit.decimals;
  }
  const chain = chainOf(l.chainId);
  if (chain) return nativeDecimals(chain.vm, chain.nativeSymbol);
  return 18;
}

function fmtLineAmt(raw: bigint, line: ProtocolLine) {
  const dec = lineDecimals(line);
  const n = Number(formatUnits(raw, dec));
  if (!Number.isFinite(n)) return formatUnits(raw, dec);
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString(undefined, { maximumFractionDigits: 4 });
  return n.toLocaleString(undefined, { maximumFractionDigits: 6 });
}

function mergeLines(into: ProtocolLine[], extra: ProtocolLine[]): ProtocolLine[] {
  const map = new Map(into.map((l) => [lineKey(l), { ...l }]));
  for (const l of extra) {
    const k = lineKey(l);
    const prev = map.get(k);
    if (!prev) {
      map.set(k, { ...l });
      continue;
    }
    const raw = prev.raw + l.raw;
    const valueUsdc = prev.valueUsdc == null && l.valueUsdc == null ? null : (prev.valueUsdc ?? 0) + (l.valueUsdc ?? 0);
    const next: ProtocolLine = {
      ...prev,
      raw,
      decimals: prev.decimals ?? l.decimals,
      valueUsdc,
      apyPct: prev.apyPct ?? l.apyPct,
    };
    next.amount = fmtLineAmt(raw, next);
    map.set(k, next);
  }
  return [...map.values()];
}

function minHealth(a?: string, b?: string) {
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return String(Math.min(na, nb));
  return a || b || "—";
}

function mergeAave(cards: AaveCard[]): AaveCard[] {
  const by = new Map<number, AaveCard>();
  for (const c of cards) {
    const prev = by.get(c.chainId);
    if (!prev) {
      by.set(c.chainId, { ...c, lines: [...c.lines], aTokens: new Set(c.aTokens) });
      continue;
    }
    for (const x of c.aTokens) prev.aTokens.add(x);
    prev.lines = mergeLines(prev.lines, c.lines);
    prev.health = minHealth(prev.health, c.health);
  }
  return [...by.values()];
}

function mergeUni(cards: UniCard[]): UniCard[] {
  const by = new Map<string, UniCard>();
  for (const c of cards) {
    const k = `${c.chainId}:${c.protocol}`;
    const prev = by.get(k);
    if (!prev) {
      by.set(k, { ...c, lines: [...c.lines] });
      continue;
    }
    prev.lines = mergeLines(prev.lines, c.lines);
  }
  return [...by.values()];
}

function mergeLend(cards: LendCard[]): LendCard[] {
  const by = new Map<string, LendCard>();
  for (const c of cards) {
    const k = `${c.chainId}:${c.protocol}`;
    const prev = by.get(k);
    if (!prev) {
      by.set(k, { ...c, lines: [...c.lines], aTokens: new Set(c.aTokens) });
      continue;
    }
    for (const x of c.aTokens) prev.aTokens.add(x);
    prev.lines = mergeLines(prev.lines, c.lines);
    prev.health = minHealth(prev.health, c.health);
  }
  return [...by.values()];
}

type LineProps = {
  icon: string;
  tag?: string;
  title: string;
  subtitle: string;
  amount: string;
  price?: string;
  value?: string;
  zero?: boolean;
  href?: string;
  internal?: boolean;
  badge?: string;
  note?: boolean;
  brand?: string;
  brandHref?: string;
};

function Line(p: LineProps) {
  const { t } = useTranslation();
  const cls = `me-token me-token-5${p.zero ? " me-token-zero" : ""}`;
  const title =
    p.href && p.internal ? (
      <Link to={p.href}>{p.title}</Link>
    ) : p.href ? (
      <a href={p.href} target="_blank" rel="noreferrer">
        {p.title}
      </a>
    ) : (
      p.title
    );
  return (
    <div className={cls}>
      <span className="holding-ico-wrap">
        {p.icon.startsWith("/") ? <img src={p.icon} alt="" width={36} height={36} className="holding-ico" /> : <span className="holding-ico me-oft-mark">{p.icon}</span>}
        {p.tag ? <span className="holding-chain-tag">{p.tag}</span> : null}
      </span>
      <div className="holding-meta">
        <b>
          {title}
          {p.badge ? <Badge kind="info">{p.badge}</Badge> : null}
          {p.brandHref ? (
            <a className="me-brand-link" href={p.brandHref} target="_blank" rel="noreferrer">
              {p.brand}
            </a>
          ) : p.brand ? (
            <span className="me-brand-link">{p.brand}</span>
          ) : null}
        </b>
        <span className={`num${p.note ? " me-note" : ""}`}>{p.subtitle}</span>
      </div>
      <Metric className="num me-price" label={t("me.quote")}>
        {p.price ?? "—"}
      </Metric>
      <Metric className="num holding-amt" label={t("me.amount")}>
        {p.amount}
      </Metric>
      <Metric className="num me-value" label={t("me.value")}>
        {p.value ?? "—"}
      </Metric>
    </div>
  );
}

type ProtoChain = {
  chain: string;
  chainId: number;
  health?: string;
  lines: ProtocolLine[];
};

type ProtoBrand = {
  slug: string;
  protocol: string;
  href?: string;
  chains: ProtoChain[];
};

function protoSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
}

function chainValue(c: ProtoChain) {
  let sum = 0;
  let any = false;
  for (const l of c.lines) {
    if (l.valueUsdc == null) continue;
    any = true;
    sum += l.valueUsdc;
  }
  return any ? sum : null;
}

function brandValue(b: ProtoBrand) {
  let sum = 0;
  let any = false;
  for (const c of b.chains) {
    const v = chainValue(c);
    if (v == null) continue;
    any = true;
    sum += v;
  }
  return any ? sum : null;
}

function brandsUsd(list: ProtoBrand[]) {
  let sum = 0;
  let any = false;
  for (const b of list) {
    const v = brandValue(b);
    if (v == null) continue;
    any = true;
    sum += v;
  }
  return any ? sum : null;
}

function addBrand(
  by: Map<string, ProtoBrand>,
  protocol: string,
  chain: string,
  chainId: number,
  href: string | undefined,
  lines: ProtocolLine[],
  health?: string,
) {
  if (!lines.length) return;
  const slug = protoSlug(protocol);
  const prev = by.get(slug);
  if (!prev) {
    by.set(slug, { slug, protocol, href, chains: [{ chain, chainId, health, lines }] });
    return;
  }
  const hit = prev.chains.find((c) => c.chainId === chainId);
  if (hit) {
    hit.lines = mergeLines(hit.lines, lines);
    hit.health = minHealth(hit.health, health);
  } else prev.chains.push({ chain, chainId, health, lines });
  if (!prev.href) prev.href = href;
}

function sortBrands(by: Map<string, ProtoBrand>) {
  const out = [...by.values()];
  for (const b of out) b.chains.sort((a, c) => (chainValue(c) ?? -1) - (chainValue(a) ?? -1));
  out.sort((a, b) => (brandValue(b) ?? -1) - (brandValue(a) ?? -1));
  return out;
}

function filterBrands(brands: ProtoBrand[], filter: number | "all") {
  if (filter === "all") return brands;
  return brands
    .map((b) => ({ ...b, chains: b.chains.filter((c) => c.chainId === filter) }))
    .filter((b) => b.chains.length);
}

const ME_CHAIN = "ysk-me.chain";

function loadMeChain(): number | "all" {
  try {
    const v = sessionStorage.getItem(ME_CHAIN);
    if (!v || v === "all") return "all";
    const n = Number(v);
    return Number.isFinite(n) ? n : "all";
  } catch {
    return "all";
  }
}

function BrandHead({ name, chain, href, icon, right }: { name: string; chain?: string; href?: string; icon?: string; right?: ReactNode }) {
  return (
    <div className="lend-group-head">
      <span>
        {icon ? <img src={icon} alt="" width={16} height={16} /> : null}
        {href ? (
          <a className="me-brand-link" href={href} target="_blank" rel="noreferrer">
            {name}
          </a>
        ) : (
          name
        )}
        {chain ? ` · ${chain}` : ""}
      </span>
      {right ? <span>{right}</span> : null}
    </div>
  );
}

function ProtoSumRow({ kind, brand }: { kind: "lend" | "lp" | "stake"; brand: ProtoBrand }) {
  const { t } = useTranslation();
  const to = localePath(`/me/${kind}/${brand.slug}`);
  const icon = brand.chains[0]?.lines[0]?.icon ?? "/tokens/eth.png";
  const chains = brand.chains.map((c) => c.chain).join(" · ");
  return (
    <div className="me-token me-token-5 me-token-proto">
      <Link to={to} className="me-proto-hit" aria-label={brand.protocol} />
      <span className="holding-ico-wrap">
        <img src={icon} alt="" className="holding-ico" />
      </span>
      <div className="holding-meta">
        <b>
          {brand.href ? (
            <a className="me-brand-link" href={brand.href} target="_blank" rel="noreferrer">
              {brand.protocol}
            </a>
          ) : (
            brand.protocol
          )}
        </b>
        <span className="me-proto-sub">{chains}</span>
      </div>
      <Metric className="num me-value me-proto-go" label={t("me.value")}>
        {fmtUsdc(brandValue(brand))}
      </Metric>
    </div>
  );
}

function ValueHeads({ sort }: { sort: { key: string; dir: SortDir; toggle: (id: string) => void } }) {
  const { t } = useTranslation();
  return (
    <div className="me-cols me-cols-5">
      <SortHead id="name" label={t("me.token")} active={sort.key === "name"} dir={sort.dir} onToggle={sort.toggle} align="left" />
      <SortHead id="quote" label={t("me.quote")} active={sort.key === "quote"} dir={sort.dir} onToggle={sort.toggle} />
      <SortHead id="amount" label={t("me.amount")} active={sort.key === "amount"} dir={sort.dir} onToggle={sort.toggle} />
      <SortHead id="value" label={t("me.value")} active={sort.key === "value"} dir={sort.dir} onToggle={sort.toggle} />
    </div>
  );
}

function protocolSortGet(l: ProtocolLine, k: string) {
  if (k === "name") return l.symbol;
  if (k === "quote") return l.quote?.usdc ?? null;
  if (k === "amount") return Number(String(l.amount).replace(/,/g, ""));
  return l.valueUsdc ?? null;
}

function ProtocolTable({ lines, render }: { lines: ProtocolLine[]; render: (l: ProtocolLine) => ReactNode }) {
  const sort = useSort(lines, "value", protocolSortGet);
  return (
    <>
      <ValueHeads sort={sort} />
      <div className="me-list">{sort.sorted.map(render)}</div>
    </>
  );
}

export function MePage() {
  const { t } = useTranslation();
  const snap = useActiveSnap();
  const setActive = useAddressSets((s) => s.setActive);
  const watchSets = useAddressSets((s) => s.watch);
  const [shared, setShared] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const [peekOpen, setPeekOpen] = useState(false);
  const [showAllIds, setShowAllIds] = useState(false);
  const [deskTab, setDeskTab] = useState<"holdings" | "nft" | "txs">("holdings");
  const peeking = snap.activeId === "peek";
  const peekCanBack = usePeekBack();

  useEffect(() => {
    if (!peekOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPeekOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [peekOpen]);

  function goMine() {
    applyPeekHash(null);
    setActive("mine");
  }
  function goWatch(id: string) {
    applyPeekHash(null);
    setActive(id);
  }
  const native = useNativeWallets();
  const config = useConfig();
  const w = useWizard();
  const evmAddrs = snap.byKind.evm as Address[];
  const evm = useEvmHoldings(evmAddrs);
  const near = useNearHoldings(snap.byKind.near);
  const ada = useCardanoHoldings(
    snap.byKind.cardano,
    snap.isMine && native.cardanoAddress
      ? { addresses: native.cardanoAddresses, stake: native.cardanoStake, sync: native.cardanoSync }
      : undefined,
  );
  const sol = useSolanaHoldings(snap.byKind.solana);
  const tron = useTronHoldings(snap.byKind.tron);
  const sui = useSuiHoldings(snap.byKind.sui);
  const ton = useTonHoldings(snap.byKind.ton);
  const aptos = useAptosHoldings(snap.byKind.aptos);
  const btc = useBitcoinHoldings(snap.byKind.bitcoin);
  const xrpl = useXrplHoldings(snap.byKind.xrpl);
  const xlm = useStellarHoldings(snap.byKind.stellar);
  const atom = useCosmosHoldings(snap.byKind.cosmos);
  const osmo = useOsmosisHoldings(snap.byKind.osmosis);
  const tia = useCelestiaHoldings(snap.byKind.celestia);
  const strk = useStarknetHoldings(snap.byKind.starknet);
  const hyper = useHyperCoreHoldings(evmAddrs);
  const [filter, setFilterState] = useState<number | "all">(loadMeChain);
  function setFilter(next: number | "all") {
    setFilterState(next);
    try {
      sessionStorage.setItem(ME_CHAIN, String(next));
    } catch {
      /* ignore */
    }
  }
  const route = useParams();
  const protoKind = route.kind === "lend" || route.kind === "lp" || route.kind === "stake" ? route.kind : undefined;
  const protoSlugParam = route.protocol;
  const hideZero = useUserSettings((s) => s.hideZero);
  const txs = useAddressTxs(deskTab === "txs" ? snap.addrs : []);
  const nfts = useAddressNfts(evmAddrs, deskTab === "nft");
  const patchSettings = useUserSettings((s) => s.patch);
  const disabledChains = useUserSettings((s) => s.disabledChains);
  const disabledDefi = useUserSettings((s) => s.disabledDefi);
  const scanLendCore = isDefiEnabled("lendCore", disabledDefi);
  const scanLendExtra = isDefiEnabled("lendExtra", disabledDefi);
  const scanLpCore = isDefiEnabled("lpCore", disabledDefi);
  const scanLpExtra = isDefiEnabled("lpExtra", disabledDefi);
  const scanStakeCore = isDefiEnabled("stakeCore", disabledDefi);
  const scanStakeExtra = isDefiEnabled("stakeExtra", disabledDefi);
  const anyDefi = scanLendCore || scanLendExtra || scanLpCore || scanLpExtra || scanStakeCore || scanStakeExtra;
  const [launched, setLaunched] = useState<LaunchRow[]>([]);
  const [quotes, setQuotes] = useState<Map<string, Quote>>(new Map());
  const quotesRef = useRef(quotes);
  quotesRef.current = quotes;
  const [quoteEpoch, setQuoteEpoch] = useState(0);
  const [quoteAt, setQuoteAt] = useState<number | null>(null);
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [quoteArmed, setQuoteArmed] = useState(false);
  const [aave, setAave] = useState<AaveCard[]>([]);
  const [burrow, setBurrow] = useState<AaveCard[]>([]);
  const [benqi, setBenqi] = useState<AaveCard[]>([]);
  const [lendExtra, setLendExtra] = useState<LendCard[]>([]);
  const [uni, setUni] = useState<UniCard[]>([]);
  const [aTokens, setATokens] = useState<Set<string>>(new Set());
  const [stakeExtra, setStakeExtra] = useState<StakeLine[]>([]);
  const [adaStakeLines, setAdaStakeLines] = useState<StakeLine[]>([]);
  const [adaLp, setAdaLp] = useState<UniCard[]>([]);

  const anyWallet = snap.addrs.length > 0;

  const liveFactories = useMemo(() => evmEnabledChains().filter((c) => isConfigured(resolvedContracts(c))), []);

  useEffect(() => {
    let cancelled = false;
    const extras = (): LaunchRow[] => {
      const extra: LaunchRow[] = [];
      for (const [key, v] of Object.entries(w.perChain)) {
        if (!v.token) continue;
        const chain = evmEnabledChains().find((c) => c.key === Number(key));
        if (!chain) continue;
        extra.push({ token: v.token, name: w.name, symbol: w.symbol, chainId: chain.chainId, chain: chain.short });
      }
      return extra;
    };
    if (!evmAddrs.length) {
      setLaunched(snap.isMine ? extras() : []);
      return;
    }
    void Promise.all(
      evmAddrs.flatMap((address) =>
        liveFactories.map(async (c) => {
          const contracts = resolvedContracts(c);
          if (!isConfigured(contracts)) return [];
          const client = getPublicClient(config, { chainId: c.chainId });
          if (!client) return [];
          try {
            return await accountCache("lpfeed", c.chainId, address, "me-launch", async () => {
              const logs = await client.getLogs({
                address: contracts.factory,
                event: launchEvent,
                args: { deployer: address },
                fromBlock: 0n,
                toBlock: "latest",
              });
              return logs.map((l) => ({
                token: l.args.token as `0x${string}`,
                name: l.args.name ?? "",
                symbol: l.args.symbol ?? "",
                chainId: c.chainId,
                chain: c.short,
              }));
            });
          } catch {
            return [];
          }
        }),
      ),
    ).then((parts) => {
      if (cancelled) return;
      const fromLogs = parts.flat();
      const seen = new Set(fromLogs.map((r) => `${r.chainId}:${r.token.toLowerCase()}`));
      setLaunched([...extras().filter((r) => !seen.has(`${r.chainId}:${r.token.toLowerCase()}`)), ...fromLogs]);
    });
    return () => {
      cancelled = true;
    };
  }, [evmAddrs, config, liveFactories, snap.isMine, w.name, w.perChain, w.symbol]);

  const buckets = useMemo(() => {
    const map = new Map<number, HoldingRow[]>();
    const add = (rows: HoldingRow[], connected: boolean) => {
      if (!connected) return;
      for (const r of rows) {
        if (r.chainId == null) continue;
        if (!r.native && r.raw === 0n) continue;
        const list = map.get(r.chainId) ?? [];
        list.push(r);
        map.set(r.chainId, list);
      }
    };
    add(evm.rows, evmAddrs.length > 0);
    add(ada.rows, snap.byKind.cardano.length > 0);
    add(near.rows, snap.byKind.near.length > 0);
    add(sol.rows, snap.byKind.solana.length > 0);
    add(tron.rows, snap.byKind.tron.length > 0);
    add(sui.rows, snap.byKind.sui.length > 0);
    add(ton.rows, snap.byKind.ton.length > 0);
    add(aptos.rows, snap.byKind.aptos.length > 0);
    add(btc.rows, snap.byKind.bitcoin.length > 0);
    add(xrpl.rows, snap.byKind.xrpl.length > 0);
    add(xlm.rows, snap.byKind.stellar.length > 0);
    add(atom.rows, snap.byKind.cosmos.length > 0);
    add(osmo.rows, snap.byKind.osmosis.length > 0);
    add(tia.rows, snap.byKind.celestia.length > 0);
    add(strk.rows, snap.byKind.starknet.length > 0);
    add(hyper.rows, evmAddrs.length > 0);
    const connectedFor = (c: ChainDefinition) => {
      if (c.vm === "cardano") return snap.byKind.cardano.length > 0;
      if (c.vm === "near") return snap.byKind.near.length > 0;
      if (c.vm === "solana") return snap.byKind.solana.length > 0;
      if (c.vm === "tron") return snap.byKind.tron.length > 0;
      if (c.vm === "sui") return snap.byKind.sui.length > 0;
      if (c.vm === "ton") return snap.byKind.ton.length > 0;
      if (c.vm === "aptos") return snap.byKind.aptos.length > 0;
      if (c.vm === "bitcoin") return snap.byKind.bitcoin.length > 0;
      if (c.vm === "xrpl") return snap.byKind.xrpl.length > 0;
      if (c.vm === "stellar") return snap.byKind.stellar.length > 0;
      if (c.vm === "cosmos") {
        if (c.chainId === 118) return snap.byKind.cosmos.length > 0;
        if (c.chainId === 100001) return snap.byKind.osmosis.length > 0;
        if (c.chainId === 100002) return snap.byKind.celestia.length > 0;
        return false;
      }
      if (c.vm === "starknet") return snap.byKind.starknet.length > 0;
      return evmAddrs.length > 0;
    };
    const loadingFor = (c: ChainDefinition) => {
      if (c.vm === "cardano") return ada.loading;
      if (c.vm === "near") return near.loading;
      if (c.vm === "solana") return sol.loading;
      if (c.vm === "tron") return tron.loading;
      if (c.vm === "sui") return sui.loading;
      if (c.vm === "ton") return ton.loading;
      if (c.vm === "aptos") return aptos.loading;
      if (c.vm === "bitcoin") return btc.loading;
      if (c.vm === "xrpl") return xrpl.loading;
      if (c.vm === "stellar") return xlm.loading;
      if (c.vm === "cosmos") {
        if (c.chainId === 118) return atom.loading;
        if (c.chainId === 100001) return osmo.loading;
        if (c.chainId === 100002) return tia.loading;
        return false;
      }
      if (c.vm === "starknet") return strk.loading;
      if (c.vm === "hypercore") return hyper.loading;
      return evm.loading;
    };
    return GROUPS.map((c) => {
      const rows = map.get(c.chainId) ?? [];
      const connected = connectedFor(c);
      return {
        id: c.chainId,
        label: c.short,
        name: c.name,
        icon: chainIcon(c),
        rows,
        funded: rows.filter((r) => r.raw > 0n).length,
        loading: loadingFor(c),
        connected,
      };
    }).filter((g) => g.connected && !disabledChains.includes(g.id));
  }, [
    disabledChains,
    ada.loading,
    ada.rows,
    aptos.loading,
    aptos.rows,
    atom.loading,
    atom.rows,
    btc.loading,
    btc.rows,
    evm.loading,
    evm.rows,
    hyper.loading,
    hyper.rows,
    evmAddrs,
    snap.byKind,
    near.loading,
    near.rows,
    osmo.loading,
    osmo.rows,
    sol.loading,
    sol.rows,
    strk.loading,
    strk.rows,
    sui.loading,
    sui.rows,
    tia.loading,
    tia.rows,
    ton.loading,
    ton.rows,
    tron.loading,
    tron.rows,
    xlm.loading,
    xlm.rows,
    xrpl.loading,
    xrpl.rows,
  ]);

  const bucketsRef = useRef(buckets);
  bucketsRef.current = buckets;
  const holdingsKey = useMemo(
    () =>
      buckets
        .flatMap((g) => g.rows)
        .filter((r) => r.raw > 0n || r.native)
        .map((r) => `${r.chainId}:${r.native ? "n" : (r.contract ?? "").toLowerCase()}:${r.raw}`)
        .sort()
        .join("|"),
    [buckets],
  );
  const unstakeLiquid = t("me.unstakeLiquid");
  const liveJobs = useLiveStatus((s) => s.jobs);
  const adaStake = snap.addrs
    .filter((a) => a.kind === "cardano")
    .map((a) => a.cardanoStake || stakeFromPayment(a.value))
    .filter(Boolean)
    .join("|");
  const adaPays = snap.addrs
    .filter((a) => a.kind === "cardano")
    .flatMap((a) => a.cardanoAddresses?.length ? a.cardanoAddresses : [a.value])
    .filter(Boolean)
    .join("|");

  useEffect(() => {
    if (!anyWallet) {
      setQuotes(new Map());
      setAave([]);
      setBurrow([]);
      setBenqi([]);
      setLendExtra([]);
      setUni([]);
      setATokens(new Set());
      setStakeExtra([]);
      setAdaStakeLines([]);
      setAdaLp([]);
      setQuoteAt(null);
      setQuoteFailed(false);
      setQuoteArmed(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const snapshot = bucketsRef.current;
      const next = new Map<string, Quote>();
      const funded = snapshot.flatMap((g) => g.rows.filter((r) => r.raw > 0n || r.native));
      const evmRows = funded.filter((r) => r.chainId != null && DEX[r.chainId]);
      const clients = new Map<number, NonNullable<ReturnType<typeof getPublicClient>>>();
      for (const id of new Set(evmRows.map((r) => r.chainId!))) {
        const c = getPublicClient(config, { chainId: id });
        if (c) clients.set(id, c);
      }
      if (evmAddrs.length) {
        for (const id of [1, 8453, 42161, 56, 43114, 10, 137, 324, 59144, 999]) {
          if (clients.has(id)) continue;
          const c = getPublicClient(config, { chainId: id });
          if (c) clients.set(id, c);
        }
      }
      const quoteIds = [...new Set(funded.map((r) => r.chainId).filter((id): id is number => id != null))];
      for (const id of quoteIds) useLiveStatus.getState().start(`quote:${id}`, id, "quote", "wait");

      const quoteChain = async (id: number) => {
        const rows = funded.filter((r) => r.chainId === id);
        if (!rows.length) {
          useLiveStatus.getState().finish(`quote:${id}`, true);
          return;
        }
        await trackLive(`quote:${id}`, id, "quote", async () => {
          if (id === 101) {
            const solMints = rows.map((r) => (r.native ? SOL_NATIVE_MINT : r.contract || ""));
            if (!solMints.includes(SKR_MINT)) solMints.push(SKR_MINT);
            const jup = await quoteSolMints(solMints);
            for (const [mint, q] of jup) next.set(`101:${mint === SOL_NATIVE_MINT ? "native" : mint.toLowerCase()}`, q);
            return;
          }
          await Promise.all(
            rows.map(async (r) => {
              const client = clients.get(id);
              const q = await oracleTokenUsdc(
                client,
                id,
                r.contract as Address | undefined,
                rowDecimals(r),
                r.native,
              ).catch(() => null);
              if (q) next.set(quoteKey(id, r.contract, r.native), q);
            }),
          );
        }).catch(() => undefined);
      };
      await Promise.all(quoteIds.map(quoteChain));
      if (cancelled) return;
      if (next.size === 0 && quotesRef.current.size > 0) {
        setQuoteFailed(true);
      } else {
        setQuotes(new Map(next));
        setQuoteAt(Date.now());
        setQuoteFailed(false);
      }

      const extra: StakeLine[] = [];
      const aaveCards: AaveCard[] = [];
      const uniCards: UniCard[] = [];
      const lendCards: LendCard[] = [];
      const tokens = new Set<string>();
      const nearAccs = snap.byKind.near;
      const solAccs = snap.byKind.solana;
      const suiAccs = snap.byKind.sui;
      const tronAccs = snap.byKind.tron;
      const aptosAccs = snap.byKind.aptos;
      const cosmosAccs = snap.byKind.cosmos;
      const osmoAccs = snap.byKind.osmosis;
      const tiaAccs = snap.byKind.celestia;
      const defiIds = [
        ...clients.keys(),
        ...(nearAccs.length ? [397] : []),
        ...(solAccs.length ? [101] : []),
        ...(suiAccs.length ? [784] : []),
        ...(tronAccs.length ? [728126428] : []),
        ...(aptosAccs.length ? [637] : []),
        ...(cosmosAccs.length ? [118] : []),
        ...(osmoAccs.length ? [100001] : []),
        ...(tiaAccs.length ? [100002] : []),
      ];
      if (anyDefi) for (const id of defiIds) useLiveStatus.getState().start(`defi:${id}`, id, "defi", "wait");

      const burrowAll: AaveCard[] = [];
      const benqiAll: AaveCard[] = [];

      if (anyDefi) await Promise.all(
        [...new Set(defiIds)].map((id) =>
          trackLive(`defi:${id}`, id, "defi", async () => {
            if (id === 397) {
              for (const acc of nearAccs) {
                if (scanLendCore) {
                  const b = await readBurrow(acc).catch(() => null);
                  if (b) burrowAll.push(b);
                }
                if (scanStakeCore) extra.push(...(await readNearStake(acc).catch(() => [])));
                if (scanLpExtra) uniCards.push(...(await readNearHoldingsLp(acc).catch(() => [])));
              }
              return;
            }
            if (id === 101) {
              for (const acc of solAccs) {
                if (scanStakeCore) extra.push(...(await readSolStake(acc, next.get("101:native")?.usdc).catch(() => [])));
                if (scanStakeCore) extra.push(...(await readSkrStake(acc).catch(() => [])));
                if (scanLpExtra) uniCards.push(...(await readSolHoldingsLp(acc).catch(() => [])));
                if (scanLendCore || scanLendExtra) {
                  const more = await readNativeLending({ sol: acc, quotes: next, core: scanLendCore, extra: scanLendExtra }).catch(() => []);
                  for (const card of more) {
                    lendCards.push(card);
                    for (const x of card.aTokens) tokens.add(x);
                  }
                }
              }
              return;
            }
            if (id === 784) {
              for (const acc of suiAccs) {
                if (scanStakeCore) extra.push(...(await readSuiStake(acc).catch(() => [])));
                if (scanLendCore || scanLendExtra) {
                  const more = await readNativeLending({ sui: acc, quotes: next, core: scanLendCore, extra: scanLendExtra }).catch(() => []);
                  for (const card of more) {
                    lendCards.push(card);
                    for (const x of card.aTokens) tokens.add(x);
                  }
                }
              }
              return;
            }
            if (id === 728126428) {
              for (const acc of tronAccs) {
                if (scanStakeCore) extra.push(...(await readTronStake(acc).catch(() => [])));
                if (scanLendCore || scanLendExtra) {
                  const more = await readNativeLending({ tron: acc, quotes: next, core: scanLendCore, extra: scanLendExtra }).catch(() => []);
                  for (const card of more) {
                    lendCards.push(card);
                    for (const x of card.aTokens) tokens.add(x);
                  }
                }
              }
              return;
            }
            if (id === 118 || id === 100001 || id === 100002) {
              if (!scanStakeCore) return;
              const accs = id === 118 ? cosmosAccs : id === 100001 ? osmoAccs : tiaAccs;
              for (const acc of accs) extra.push(...(await readCosmosStake(id, acc).catch(() => [])));
              return;
            }
            if (id === 637) {
              if (!scanLendCore && !scanLendExtra) return;
              for (const acc of aptosAccs) {
                const more = await readNativeLending({ aptos: acc, quotes: next, core: scanLendCore, extra: scanLendExtra }).catch(() => []);
                for (const card of more) {
                  lendCards.push(card);
                  for (const x of card.aTokens) tokens.add(x);
                }
              }
              return;
            }
            const client = clients.get(id);
            if (!client || !evmAddrs.length) return;
            for (const address of evmAddrs) {
              if (scanLendCore) {
                const a = await readAave(client, id, address);
                if (a) {
                  aaveCards.push(a);
                  for (const x of a.aTokens) tokens.add(x);
                }
              }
              if (scanLpCore) uniCards.push(...(await readUniV3(client, id, address)));
              if (scanLpExtra) uniCards.push(...(await readEvmV2HoldingsLp(client, id, address, next).catch(() => [])));
              if (scanLendExtra) {
                const more = await readExtraLending(client, id, address, next).catch(() => []);
                for (const card of more) {
                  lendCards.push(card);
                  for (const x of card.aTokens) tokens.add(x);
                }
              }
              if (scanStakeCore) extra.push(...(await readPinnedLst(client, id, address, next, unstakeLiquid).catch(() => [])));
              if (scanStakeCore && id === 1) extra.push(...(await readEthBeaconStake(address, next.get(quoteKey(1, undefined, true))?.usdc ?? next.get("1:native")?.usdc).catch(() => [])));
              if (scanStakeExtra && id === 1) extra.push(...(await readLidoQueue(client, address, next.get(quoteKey(1, undefined, true))?.usdc ?? next.get("1:native")?.usdc).catch(() => [])));
              if (id === 43114) {
                if (scanStakeExtra) extra.push(...(await readSavaxUnlocks(client, address, next.get("43114:native")?.usdc).catch(() => [])));
                if (scanStakeExtra) extra.push(...(await readAvaxPStake(address, next.get("43114:native")?.usdc).catch(() => [])));
                if (scanLendCore || scanLpExtra) {
                  const b = await readBenqiMarkets(client, address, next).catch(() => null);
                  if (b) {
                    const lines = b.lines.filter((l) => (l.side === "lp" ? scanLpExtra : scanLendCore));
                    if (lines.length) benqiAll.push({ ...b, lines });
                  }
                }
              }
            }
          }).catch(() => undefined),
        ),
      );

      if (scanStakeCore && evmAddrs.length && !disabledChains.includes(998)) {
        for (const address of evmAddrs) {
          extra.push(...(await readHyperliquidDesk(address).catch(() => [])));
        }
      }

      if (cancelled) return;
      setAave(mergeAave(aaveCards));
      setBurrow(mergeAave(burrowAll));
      setBenqi(mergeAave(benqiAll));
      setLendExtra(mergeLend(lendCards));
      setUni(mergeUni(uniCards));
      setATokens(tokens);
      setStakeExtra(extra);
    })().finally(() => {
      if (!cancelled) setQuoteArmed(false);
    });
    return () => {
      cancelled = true;
      useLiveStatus.getState().clear("quote:");
      useLiveStatus.getState().clear("defi:");
    };
  }, [evmAddrs, anyWallet, holdingsKey, config, snap.byKind, unstakeLiquid, anyDefi, scanLendCore, scanLendExtra, scanLpCore, scanLpExtra, scanStakeCore, scanStakeExtra, disabledChains, quoteEpoch]);

  useEffect(() => {
    if (!adaStake && !adaPays) {
      setAdaStakeLines([]);
      setAdaLp([]);
      return;
    }
    if (!scanStakeCore && !scanLpExtra) {
      setAdaStakeLines([]);
      setAdaLp([]);
      return;
    }
    let cancelled = false;
    void trackLive("defi:1815", 1815, "defi", async () => {
      const stakes = adaStake ? adaStake.split("|") : [];
      const pays = adaPays ? adaPays.split("|") : [];
      const parts = scanStakeCore ? await Promise.all(stakes.map((s) => readAdaStake(s, pays))) : [];
      const night = scanStakeCore ? await readNightThaw(stakes, pays).catch(() => []) : [];
      const lp = scanLpExtra ? await readAdaHoldingsLp(pays).catch(() => []) : [];
      if (!cancelled) {
        setAdaStakeLines([...parts.flat(), ...night]);
        setAdaLp(lp);
      }
    }).catch(() => {
      /* keep last Cardano stake/LP — a failed reread is not a zero */
    });
    return () => {
      cancelled = true;
      useLiveStatus.getState().finish("defi:1815", true);
    };
  }, [adaStake, adaPays, scanStakeCore, scanLpExtra, quoteEpoch]);

  const walletRows = useMemo(() => {
    const rows = buckets.flatMap((g) =>
      g.rows.filter((r) => {
        if (scanStakeCore && r.chainId != null && isLst(r.chainId, r.contract)) return false;
        if (r.contract && aTokens.has(r.contract.toLowerCase())) return false;
        if (r.contract && benqi.some((c) => c.aTokens.has(r.contract!.toLowerCase()))) return false;
        return true;
      }),
    );
    const scoped = filter === "all" ? rows : rows.filter((r) => r.chainId === filter);
    return scoped.filter((r) => listedHolding(r, quotes.get(quoteKey(r.chainId ?? 0, r.contract, r.native)), hideZero));
  }, [aTokens, benqi, buckets, filter, hideZero, quotes, scanStakeCore]);

  const stakeAll = useMemo(() => {
    const lst = scanStakeCore ? buckets.flatMap((g) => lstStakeLines(g.id, g.rows, quotes, t("me.unstakeLiquid"))) : [];
    const merged = new Map<string, StakeLine>();
    for (const l of [...lst, ...stakeExtra, ...adaStakeLines]) {
      const k =
        l.id.includes("unlock") ||
        l.id.includes("unstk") ||
        l.id.includes("lido-q") ||
        l.id.includes("rew") ||
        l.id.includes("pending") ||
        l.id.includes("night-thaw")
          ? l.id
          : `${l.chainId}:${(l.contract || l.id).toLowerCase()}:${l.status}`;
      const prev = merged.get(k);
      if (!prev) merged.set(k, l);
      else if (!prev.underlyingAmount && l.underlyingAmount) {
        merged.set(k, { ...prev, underlyingAmount: l.underlyingAmount, underlyingSymbol: l.underlyingSymbol });
      }
    }
    return [...merged.values()];
  }, [buckets, quotes, stakeExtra, adaStakeLines, t, scanStakeCore]);
  const stake = filter === "all" ? stakeAll : stakeAll.filter((l) => l.chainId === filter);
  const walletGet = useCallback(
    (r: HoldingRow, k: string) => {
      const q = quotes.get(quoteKey(r.chainId ?? 0, r.contract, r.native));
      if (k === "name") return r.symbol;
      if (k === "quote") return q?.usdc ?? null;
      if (k === "amount") return Number(formatUnits(r.raw, rowDecimals(r)));
      return valued(r.raw, rowDecimals(r), q);
    },
    [quotes],
  );
  const walletSort = useSort(walletRows, "value", walletGet);

  const aaveCards = filter === "all" ? aave : aave.filter((c) => c.chainId === filter);
  const burrowCards = filter === "all" ? burrow : burrow.filter((c) => c.chainId === filter);
  const benqiCards = filter === "all" ? benqi : benqi.filter((c) => c.chainId === filter);
  const uniCards = filter === "all" ? uni : uni.filter((c) => c.chainId === filter);
  const adaLpCards = filter === "all" ? adaLp : adaLp.filter((c) => c.chainId === filter);
  const extraLendCards = filter === "all" ? lendExtra : lendExtra.filter((c) => c.chainId === filter);
  const lendBrandsAll = useMemo(() => {
    const by = new Map<string, ProtoBrand>();
    for (const c of aave) {
      addBrand(by, t("me.aave"), c.chain, c.chainId, lendAppHref("Aave", c.chainId), c.lines.filter((l) => l.side !== "lp"), c.health);
    }
    for (const c of lendExtra) {
      addBrand(by, c.protocol, c.chain, c.chainId, lendAppHref(c.protocol, c.chainId), c.lines.filter((l) => l.side !== "lp"), c.health);
    }
    for (const c of benqi) {
      addBrand(by, t("me.benqi"), c.chain, c.chainId, lendAppHref("BENQI", c.chainId), c.lines.filter((l) => l.side !== "lp"));
    }
    for (const c of burrow) {
      addBrand(by, t("me.burrow"), c.chain, c.chainId, lendAppHref("Burrow", c.chainId), c.lines.filter((l) => l.side !== "lp"), c.health);
    }
    return sortBrands(by);
  }, [aave, lendExtra, benqi, burrow, t]);
  const lpBrandsAll = useMemo(() => {
    const by = new Map<string, ProtoBrand>();
    for (const c of uni) {
      addBrand(by, c.protocol, c.chain, c.chainId, dexBrandHref(c.protocol, c.chainId), c.lines);
    }
    for (const c of adaLp) {
      addBrand(by, c.protocol, c.chain, c.chainId, dexBrandHref(c.protocol, c.chainId), c.lines);
    }
    for (const c of benqi) {
      addBrand(by, t("me.benqi"), c.chain, c.chainId, lendAppHref("BENQI", c.chainId), c.lines.filter((l) => l.side === "lp"));
    }
    return sortBrands(by);
  }, [uni, adaLp, benqi, t]);
  const stakeBrandsAll = useMemo(() => {
    const by = new Map<string, ProtoBrand>();
    for (const l of stakeAll) {
      addBrand(by, stakeBrandName(l), l.chain, l.chainId, stakeAppHref(l), [l]);
    }
    return sortBrands(by);
  }, [stakeAll]);
  const lendBrands = filterBrands(lendBrandsAll, filter);
  const lpBrands = filterBrands(lpBrandsAll, filter);
  const stakeBrands = filterBrands(stakeBrandsAll, filter);
  const protoBrand = useMemo(() => {
    if (!protoKind || !protoSlugParam) return undefined;
    const list = protoKind === "lend" ? lendBrandsAll : protoKind === "lp" ? lpBrandsAll : stakeBrandsAll;
    const found = list.find((b) => b.slug === protoSlugParam);
    if (!found) return undefined;
    if (filter === "all") return found;
    return { ...found, chains: found.chains.filter((c) => c.chainId === filter) };
  }, [filter, lendBrandsAll, lpBrandsAll, protoKind, protoSlugParam, stakeBrandsAll]);
  const visibleLaunched = filter === "all" ? launched : launched.filter((r) => r.chainId === filter);
  const launchedGet = useCallback((r: LaunchRow, k: string) => (k === "name" ? r.symbol : r.chain), []);
  const launchedSort = useSort(visibleLaunched, "name", launchedGet, "asc");

  const allValues: Array<number | null> = [];
  for (const r of walletRows) {
    if (r.raw === 0n && r.native) continue;
    allValues.push(valued(r.raw, rowDecimals(r), quotes.get(quoteKey(r.chainId ?? 0, r.contract, r.native))));
  }
  for (const c of aaveCards) for (const l of c.lines) allValues.push(l.valueUsdc ?? null);
  for (const c of burrowCards) for (const l of c.lines) allValues.push(l.valueUsdc ?? null);
  for (const c of benqiCards) for (const l of c.lines) allValues.push(l.valueUsdc ?? null);
  for (const c of uniCards) for (const l of c.lines) allValues.push(l.valueUsdc ?? null);
  for (const c of adaLpCards) for (const l of c.lines) allValues.push(l.valueUsdc ?? null);
  for (const c of extraLendCards) for (const l of c.lines) allValues.push(l.valueUsdc ?? null);
  for (const l of stake) {
    if (l.inWallet && !isLst(l.chainId, l.contract)) continue;
    allValues.push(l.valueUsdc ?? null);
  }
  const quoted = allValues.filter((v): v is number => v != null);
  const unquoted = allValues.filter((v) => v == null).length;
  const total = quoted.reduce((a, b) => a + b, 0);

  const walletUsd = walletRows.reduce(
    (n, r) => n + (valued(r.raw, rowDecimals(r), quotes.get(quoteKey(r.chainId ?? 0, r.contract, r.native))) ?? 0),
    0,
  );
  const lendUsd = Math.max(0, brandsUsd(lendBrands) ?? 0);
  const lpUsd = Math.max(0, brandsUsd(lpBrands) ?? 0);
  const stakeUsd = Math.max(0, brandsUsd(stakeBrands) ?? 0);
  const allocSum = walletUsd + lendUsd + lpUsd + stakeUsd;
  const anyChainLoading = buckets.some((g) => g.loading);

  const chipCount = (id: number | "all") => {
    const rows = id === "all" ? buckets.flatMap((g) => g.rows) : (buckets.find((g) => g.id === id)?.rows ?? []);
    const nWallet = rows.filter((r) => {
      if (r.raw <= 0n) return false;
      if (scanStakeCore && r.chainId != null && isLst(r.chainId, r.contract)) return false;
      if (r.contract && aTokens.has(r.contract.toLowerCase())) return false;
      return listedHolding(r, quotes.get(quoteKey(r.chainId ?? 0, r.contract, r.native)), hideZero);
    }).length;
    const nAave = (id === "all" ? aave : aave.filter((c) => c.chainId === id)).reduce((n, c) => n + c.lines.length, 0);
    const nBurrow = (id === "all" ? burrow : burrow.filter((c) => c.chainId === id)).reduce((n, c) => n + c.lines.length, 0);
    const nBenqi = (id === "all" ? benqi : benqi.filter((c) => c.chainId === id)).reduce((n, c) => n + c.lines.length, 0);
    const nUni = (id === "all" ? [...uni, ...adaLp] : [...uni, ...adaLp].filter((c) => c.chainId === id)).reduce((n, c) => n + c.lines.length, 0);
    const nLend = (id === "all" ? lendExtra : lendExtra.filter((c) => c.chainId === id)).reduce((n, c) => n + c.lines.length, 0);
    const nStake = id === "all" ? stakeAll.length : stakeAll.filter((l) => l.chainId === id).length;
    return nWallet + nAave + nBurrow + nBenqi + nUni + nLend + nStake;
  };
  const txCount = (id: number | "all") => (id === "all" ? txs.rows.length : txs.rows.filter((r) => r.chainId === id).length);
  const txCountLabel = (id: number | "all") => {
    if (id !== "all" && txs.failedChains.has(id) && txCount(id) === 0) return "—";
    return String(txCount(id));
  };
  const nftCountLabel = (id: number | "all") => {
    if (id !== "all" && nfts.failed.has(id) && nfts.pieceCount(id) === 0) return "—";
    if (nfts.loading && (id === "all" ? !nfts.sets.length : nfts.pieceCount(id) === 0 && nftIndexed(id))) return "…";
    return String(nfts.pieceCount(id));
  };
  const tabCount = (id: number | "all") => (deskTab === "txs" ? txCountLabel(id) : deskTab === "nft" ? nftCountLabel(id) : chipCount(id));
  const refreshQuotes = useCallback(() => {
    if (!anyWallet || quoteArmed) return;
    invalidateHoldingsRefresh();
    setQuoteFailed(false);
    setQuoteArmed(true);
    setQuoteEpoch((n) => n + 1);
  }, [anyWallet, quoteArmed]);

  return (
    <section className="workspace">
      <div className="workspace-head">
        <div>
          <p className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-text-muted">{t("me.kicker")}</p>
          <h1>{t("me.title")}</h1>
          <p className="mt-1 text-[15px] text-text-sub">
            {snap.isMine ? t("me.body") : t("me.watching", { name: snap.watchName ?? "" })}
          </p>
        </div>
        {anyWallet ? (
          <MeQuoteRefresh
            total={quoteAt == null ? "—" : t("me.about", { n: fmtUsdc(total) })}
            quoteAt={quoteAt}
            failed={quoteFailed}
            armed={quoteArmed}
            note={unquoted ? t("me.unquoted", { n: unquoted }) : t("me.dexNote")}
            onRefresh={refreshQuotes}
          />
        ) : null}
      </div>
      <div className="workspace-scroll">
        <div className="me-desk">
          <div className="me-sets">
            <div className="me-chips">
              <button
                type="button"
                className={`me-chip ${snap.isMine && !peeking ? "me-chip-on" : ""}`}
                onClick={goMine}
              >
                {t("me.setMine")}
                <span className="me-count">{t("me.addrN", { n: snap.mineCount })}</span>
              </button>
              {watchSets.map((set) => (
                <button
                  key={set.id}
                  type="button"
                  className={`me-chip ${!peeking && snap.activeId === set.id ? "me-chip-on" : ""}`}
                  onClick={() => goWatch(set.id)}
                >
                  {set.name}
                  <span className="me-count">{t("me.addrN", { n: set.addresses.length })}</span>
                </button>
              ))}
              {peeking ? (
                <button type="button" className="me-chip me-chip-on">
                  {snap.watchName || t("me.peek")}
                  <span className="me-count">{t("me.addrN", { n: snap.addrs.length })}</span>
                </button>
              ) : null}
            </div>
            <div className="me-sets-acts">
              <button type="button" className="me-pool-btn me-pool-btn-explore" onClick={() => setPeekOpen(true)}>
                {t("me.peek")}
              </button>
              <button
                type="button"
                className="me-pool-btn me-pool-btn-explore"
                disabled={!snap.addrs.length}
                onClick={() => {
                  const url = shareUrl({
                    name: snap.isMine ? t("me.setMine") : (snap.watchName ?? t("me.setMine")),
                    addrs: snap.addrs.map((a) => ({ kind: a.kind, value: a.value })),
                  });
                  const go = async () => {
                    try {
                      if (navigator.share) {
                        await navigator.share({ title: t("me.title"), url });
                      } else {
                        await navigator.clipboard.writeText(url);
                      }
                    } catch (e) {
                      if (e instanceof Error && e.name === "AbortError") return;
                      try {
                        await navigator.clipboard.writeText(url);
                      } catch {
                        return;
                      }
                    }
                    setShared(true);
                    setShareNote(url.length > SHARE_SOFT ? t("me.shareLong", { n: url.length }) : "");
                    window.setTimeout(() => {
                      setShared(false);
                      setShareNote("");
                    }, 2500);
                  };
                  void go();
                }}
              >
                {shared ? t("me.copied") : t("me.share")}
              </button>
              <Link to="/settings#addresses" className="me-pool-btn me-pool-btn-explore">
                {t("me.manageAddrs")}
              </Link>
            </div>
          </div>
          {shareNote ? <p className="me-watching">{shareNote}</p> : null}
          {!anyWallet ? (
            <section className="me-card">
              <p className="me-card-empty">{snap.isMine ? t("me.needAddr") : t("me.watchEmpty")}</p>
              <div className="me-empty-acts">
                {snap.isMine ? (
                  <Link to="/create" className="me-pool-btn me-pool-btn-dex">
                    {t("wallet.connect")}
                  </Link>
                ) : (
                  <Link to="/settings#addresses" className="me-pool-btn me-pool-btn-explore">
                    {t("me.manageAddrs")}
                  </Link>
                )}
              </div>
            </section>
          ) : (
            <>
              {deskTab === "holdings" && allocSum > 0 ? (
                <section className="cockpit-hero" aria-label={t("me.title")}>
                  <div className="alloc-wrap">
                    <div className="alloc-bar">
                      {walletUsd > 0 ? <span className="alloc-seg" style={{ width: `${(walletUsd / allocSum) * 100}%`, background: "#3b82f6" }} /> : null}
                      {stakeUsd > 0 ? <span className="alloc-seg" style={{ width: `${(stakeUsd / allocSum) * 100}%`, background: "#10b981" }} /> : null}
                      {lpUsd > 0 ? <span className="alloc-seg" style={{ width: `${(lpUsd / allocSum) * 100}%`, background: "#8b5cf6" }} /> : null}
                      {lendUsd > 0 ? <span className="alloc-seg" style={{ width: `${(lendUsd / allocSum) * 100}%`, background: "#f59e0b" }} /> : null}
                    </div>
                    <div className="alloc-legend">
                      <div className="alloc-item">
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 650 }}>
                          <i className="alloc-dot" style={{ background: "#3b82f6" }} />
                          {t("me.wallet")}
                        </span>
                        <b className="num">{fmtUsdc(walletUsd)}</b>
                      </div>
                      <div className="alloc-item">
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 650 }}>
                          <i className="alloc-dot" style={{ background: "#10b981" }} />
                          {t("me.catStake")}
                        </span>
                        <b className="num">{fmtUsdc(stakeUsd)}</b>
                      </div>
                      <div className="alloc-item">
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 650 }}>
                          <i className="alloc-dot" style={{ background: "#8b5cf6" }} />
                          {t("me.catLp")}
                        </span>
                        <b className="num">{fmtUsdc(lpUsd)}</b>
                      </div>
                      <div className="alloc-item">
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 650 }}>
                          <i className="alloc-dot" style={{ background: "#f59e0b" }} />
                          {t("me.catLend")}
                        </span>
                        <b className="num">{fmtUsdc(lendUsd)}</b>
                      </div>
                    </div>
                  </div>
                </section>
              ) : null}

              <div className="me-ids">
                {(showAllIds ? snap.addrs : snap.addrs.slice(0, 4)).map((a) => (
                  <AddrIdCard key={a.id} kind={a.kind} value={a.value} label={a.label} connected={a.source === "connected"} />
                ))}
                {snap.addrs.length > 4 ? (
                  <button type="button" className="me-chip" onClick={() => setShowAllIds((v) => !v)}>
                    {showAllIds ? t("lp.lessChains") : `+${snap.addrs.length - 4}`}
                  </button>
                ) : null}
              </div>

              {peekCanBack ? (
                <div className="me-tx-backbar">
                  <button type="button" className="me-pool-btn me-pool-btn-dex" onClick={() => peekGoBack()}>
                    {t("me.txBack")}
                  </button>
                  <span>{t("me.txBackHint")}</span>
                </div>
              ) : null}

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                <SegmentedTabs
                  ariaLabel={t("me.title")}
                  value={deskTab}
                  onChange={(next) => {
                    setDeskTab(next);
                    if (next === "nft" && filter !== "all" && !nftIndexed(filter)) setFilter("all");
                  }}
                  items={[
                    { id: "holdings", label: t("me.title"), badge: chipCount("all") || undefined },
                    {
                      id: "nft",
                      label: t("me.nftTitle"),
                      badge: deskTab === "nft" ? (nfts.loading && !nfts.sets.length ? "…" : nfts.pieceCount("all")) : undefined,
                    },
                    {
                      id: "txs",
                      label: t("me.txTitle"),
                      badge: deskTab === "txs" ? (txs.loading ? "…" : txs.rows.length) : undefined,
                    },
                  ]}
                />
                {deskTab === "holdings" ? (
                  <label className="me-hide-zero" style={{ marginInlineStart: 0 }}>
                    <input
                      type="checkbox"
                      checked={hideZero}
                      onChange={(e) => {
                        const on = e.target.checked;
                        patchSettings({ hideZero: on });
                        if (on && filter !== "all" && chipCount(filter) === 0) setFilter("all");
                      }}
                    />
                    {t("me.hideZero")}
                  </label>
                ) : null}
              </div>

              <div className="me-chips-bar">
                <div className="me-chips">
                  <button type="button" className={`me-chip ${filter === "all" ? "me-chip-on" : ""}`} onClick={() => setFilter("all")}>
                    {t("me.all")}
                    <span className="me-count">{(deskTab === "txs" && txs.loading && !txs.rows.length) || (deskTab === "nft" && nfts.loading && !nfts.sets.length) ? "…" : tabCount("all")}</span>
                  </button>
                  {buckets
                    .filter((g) =>
                      deskTab === "txs"
                        ? txIndexed(g.id) || txCount(g.id) > 0
                        : deskTab === "nft"
                          ? nftIndexed(g.id) || nfts.pieceCount(g.id) > 0
                          : !hideZero || chipCount(g.id) > 0,
                    )
                    .map((g) => (
                      <button key={g.id} type="button" className={`me-chip ${filter === g.id ? "me-chip-on" : ""}`} onClick={() => setFilter(g.id)}>
                        <img src={g.icon} alt="" width={20} height={20} />
                        {g.label}
                        <ChipBusy chainId={g.id} />
                        <span className="me-count">{tabCount(g.id)}</span>
                      </button>
                    ))}
                </div>
              </div>

              {deskTab === "txs" ? (
                <TxDesk
                  rows={txs.rows}
                  loading={txs.loading}
                  failed={filter === "all" ? txs.failed : txs.failedChains.has(filter)}
                  chainFilter={filter}
                />
              ) : deskTab === "nft" ? (
                <NftDesk
                  sets={nfts.sets}
                  loading={nfts.loading}
                  failed={filter === "all" ? nfts.failed.size > 0 : nfts.failed.has(filter)}
                  chainFilter={filter}
                />
              ) : protoKind ? (
              <section className="me-card">
                <div className="me-card-head">
                  <div>
                    <p className="me-proto-kicker">
                      <Link to="/me">{t("nav.me")}</Link>
                      {" · "}
                      {protoKind === "lend" ? t("me.catLend") : protoKind === "lp" ? t("me.catLp") : t("me.catStake")}
                    </p>
                    <b>
                      {protoBrand?.href ? (
                        <a className="me-brand-link" href={protoBrand.href} target="_blank" rel="noreferrer">
                          {protoBrand.protocol}
                        </a>
                      ) : (
                        protoBrand?.protocol ?? protoSlugParam
                      )}
                    </b>
                  </div>
                  <span className="me-count">{protoBrand ? fmtUsdc(brandValue(protoBrand)) : "—"}</span>
                </div>
                {!protoBrand || !protoBrand.chains.length ? (
                  <p className="me-card-empty">{t("me.emptyChain")}</p>
                ) : (
                  protoBrand.chains.map((c) => {
                    const ch = chainOf(c.chainId);
                    return (
                      <div key={c.chainId}>
                        <BrandHead
                          name={c.chain}
                          icon={ch ? chainIcon(ch) : undefined}
                          right={
                            <>
                              {c.health && c.health !== "—" ? (
                                <span className="me-proto-health">
                                  {t("me.health")} {c.health}
                                </span>
                              ) : null}
                              <span>{fmtUsdc(chainValue(c))}</span>
                            </>
                          }
                        />
                        <ProtocolTable
                          lines={c.lines}
                          render={(l) => {
                            const sl = l as StakeLine;
                            return (
                              <Line
                                key={l.id}
                                icon={l.icon}
                                tag={l.chain}
                                title={l.symbol}
                                subtitle={
                                  protoKind === "lend"
                                    ? [
                                        l.side === "borrow" ? t("me.borrowed") : t("me.supplied"),
                                        l.apyPct != null && Number.isFinite(l.apyPct) ? fmtApy(l.apyPct) : "",
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")
                                    : protoKind === "stake"
                                      ? stakeSubtitle(sl)
                                      : (l.extra ?? l.name)
                                }
                                amount={l.amount}
                                price={l.quote ? fmtUsdc(l.quote.usdc) : "—"}
                                value={l.valueUsdc == null ? "—" : fmtUsdc(l.valueUsdc)}
                                href={
                                  protoKind === "stake"
                                    ? l.chainId === 101
                                      ? `https://solscan.io/account/${l.contract}`
                                      : l.chainId === 397
                                        ? `https://nearblocks.io/address/${l.contract}`
                                        : l.id.startsWith("night-thaw")
                                          ? "https://redeem.midnight.gd/"
                                        : l.chainId === 1815 && l.contract?.startsWith("pool")
                                          ? `https://cardanoscan.io/pool/${l.contract}`
                                          : l.contract?.startsWith("P-avax")
                                            ? `https://subnets.avax.network/p-chain/address/${l.contract}`
                                            : explorerFor(l.chainId, l.contract)
                                    : explorerFor(l.chainId, l.contract)
                                }
                                badge={protoKind === "stake" ? stakeBadge(sl) : undefined}
                                note={protoKind === "stake"}
                              />
                            );
                          }}
                        />
                      </div>
                    );
                  })
                )}
              </section>
              ) : (
              <>
              <section className="me-card">
                <div className="me-card-head">
                  <b>{t("me.wallet")}</b>
                  <span className="me-count">{fmtUsdc(walletUsd)}</span>
                </div>
                <ValueHeads sort={walletSort} />
                {walletRows.length === 0 ? (
                  anyChainLoading ? (
                    <SkeletonRows count={6} />
                  ) : (
                    <p className="me-card-empty">{t("me.emptyChain")}</p>
                  )
                ) : (
                  <div className="me-list">
                    {walletSort.sorted.map((r) => {
                      const q = quotes.get(quoteKey(r.chainId ?? 0, r.contract, r.native));
                      const v = valued(r.raw, rowDecimals(r), q);
                      const loading = buckets.find((g) => g.id === r.chainId)?.loading;
                      const quoting = liveJobs.some((j) => j.chainId === r.chainId && j.kind === "quote" && j.phase !== "fail");
                      const nightSplit =
                        (r.contract || "").toLowerCase() === NIGHT_UNIT &&
                        stakeAll.some((l) => l.id.startsWith("night-thaw"));
                      const subtitle = r.native
                        ? r.name || t("wallet.nativeCoin")
                        : nightSplit
                          ? `${r.name} · ${t("stake.nightUnfrozen")}`
                          : `${r.name}${r.contract ? ` · ${short(r.contract)}` : ""}`;
                      return (
                        <Line
                          key={r.id}
                          icon={r.icon}
                          tag={r.chainTag}
                          title={r.symbol}
                          subtitle={subtitle}
                          amount={loading ? "…" : r.amount}
                          price={q ? fmtUsdc(q.usdc) : quoting ? "…" : "—"}
                          value={v == null ? (quoting ? "…" : "—") : fmtUsdc(v)}
                          zero={r.raw === 0n && !loading}
                          href={r.native ? undefined : explorerFor(r.chainId ?? 0, r.contract)}
                        />
                      );
                    })}
                  </div>
                )}
              </section>

              {lendBrands.length ? (
                <section className="me-card">
                  <div className="me-card-head">
                    <b>{t("me.catLend")}</b>
                    <span className="me-count">{fmtUsdc(brandsUsd(lendBrands))}</span>
                  </div>
                  <div className="me-list">
                    {lendBrands.map((b) => (
                      <ProtoSumRow key={b.slug} kind="lend" brand={b} />
                    ))}
                  </div>
                </section>
              ) : null}

              {lpBrands.length ? (
                <section className="me-card">
                  <div className="me-card-head">
                    <b>{t("me.catLp")}</b>
                    <span className="me-count">{fmtUsdc(brandsUsd(lpBrands))}</span>
                  </div>
                  <div className="me-list">
                    {lpBrands.map((b) => (
                      <ProtoSumRow key={b.slug} kind="lp" brand={b} />
                    ))}
                  </div>
                </section>
              ) : null}

              {stakeBrands.length ? (
                <section className="me-card">
                  <div className="me-card-head">
                    <b>{t("me.catStake")}</b>
                    <span className="me-count">{fmtUsdc(brandsUsd(stakeBrands))}</span>
                  </div>
                  <div className="me-list">
                    {stakeBrands.map((b) => (
                      <ProtoSumRow key={b.slug} kind="stake" brand={b} />
                    ))}
                  </div>
                </section>
              ) : null}

              {visibleLaunched.length ? (
                <section className="me-card">
                  <div className="me-card-head">
                    <span className="me-oft-mark">OFT</span>
                    <b>{t("me.launched")}</b>
                    <span className="me-count">{visibleLaunched.length}</span>
                  </div>
                  <div className="me-cols me-cols-5">
                    <SortHead id="name" label={t("me.token")} active={launchedSort.key === "name"} dir={launchedSort.dir} onToggle={launchedSort.toggle} align="left" />
                    <span>{t("me.quote")}</span>
                    <span>{t("me.amount")}</span>
                    <SortHead id="chain" label={t("lp.cols.chain")} active={launchedSort.key === "chain"} dir={launchedSort.dir} onToggle={launchedSort.toggle} />
                  </div>
                  <div className="me-list">
                    {launchedSort.sorted.map((r) => (
                      <Line
                        key={`${r.chainId}-${r.token}`}
                        icon={(r.symbol || "OFT").slice(0, 2)}
                        tag={r.chain}
                        title={r.symbol || "OFT"}
                        subtitle={`${r.chain} · ${short(r.token)}`}
                        amount={r.name}
                        badge="OFT"
                        internal
                        href={localePath(`/token/${r.chainId}/${r.token}`)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
              </>
              )}
            </>
          )}
        </div>
      </div>
      <PeekDialog
        open={peekOpen}
        onClose={() => setPeekOpen(false)}
        onView={(payload) => {
          applyPeekHash(payload);
          setPeekOpen(false);
        }}
      />
    </section>
  );
}
