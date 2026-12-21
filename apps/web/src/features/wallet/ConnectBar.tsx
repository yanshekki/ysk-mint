import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useTranslation } from "react-i18next";
import { useAccount, useChainId, useDisconnect } from "wagmi";
import { evmEnabledChains } from "@ysk-mint/config";
import { LOCALES } from "../../lib/i18n.ts";
import { useSwitchLocale } from "../../app/LocaleLink.tsx";
import { canonicalLocale } from "../../lib/locale.ts";
import {
  connectAptos,
  connectBitcoin,
  connectCardano,
  connectKeplr,
  connectNear,
  connectSolana,
  connectStarknet,
  connectStellar,
  connectSui,
  connectTon,
  connectTron,
  connectXrpl,
  disconnectAptosWallet,
  disconnectBitcoinWallet,
  disconnectCardanoWallet,
  disconnectNearWallet,
  disconnectSolanaWallet,
  disconnectSuiWallet,
  disconnectTonWallet,
  disconnectKeplrWallet,
  disconnectStarknetWallet,
  disconnectStellarWallet,
  disconnectTronWallet,
  disconnectXrplWallet,
  listAptosWallets,
  listBitcoinWallets,
  listCardanoWallets,
  listSolanaWallets,
  listStarknetWallets,
  listSuiWallets,
  listXrplWallets,
  restoreCardanoSession,
  restoreNearSession,
  restoreSolanaSession,
  useNativeWallets,
  type CardanoWalletInfo,
  type ExtraWalletInfo,
  type SolanaWalletInfo,
} from "../../lib/nativeWallets.ts";
import "@near-wallet-selector/modal-ui/styles.css";
import "./nearModal.css";
import { humanDomainName, useDomainName } from "../../lib/domainNames/index.ts";
import { useResolvedTheme, useUserSettings } from "../../lib/userSettings.ts";
import { SolanaSelector, WalletPicker } from "./SolanaSelector.tsx";

function short(v: string, head = 6, tail = 4) {
  if (!v || v.length <= head + tail + 1) return v || "—";
  return `${v.slice(0, head)}…${v.slice(-tail)}`;
}

function chipLabel(name: string | undefined, address?: string) {
  const ens = humanDomainName(name, address);
  if (ens && ens.length <= 18) return ens;
  return address ? short(address, 4, 4) : "—";
}

type EcoRow = {
  id: string;
  title: string;
  icon: string;
  connected: boolean;
  displayAddr: string;
  rawAddr?: string;
  tier: "core" | "more";
  connectLabel: string;
  isBusy: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
};

export function ConnectBar({ onOpenSearch }: { onOpenSearch?: () => void }) {
  const { t, i18n } = useTranslation();
  const switchLocale = useSwitchLocale();
  const resolvedTheme = useResolvedTheme();
  const patchSettings = useUserSettings((s) => s.patch);
  const { address, isConnected } = useAccount();
  const { disconnect } = useDisconnect();
  const chainId = useChainId();
  const native = useNativeWallets();
  const chain = evmEnabledChains().find((c) => c.chainId === chainId);
  const [open, setOpen] = useState(false);
  const [showMoreEco, setShowMoreEco] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [adaWallets, setAdaWallets] = useState<CardanoWalletInfo[]>([]);
  const [adaOpen, setAdaOpen] = useState(false);
  const [solWallets, setSolWallets] = useState<SolanaWalletInfo[]>([]);
  const [solOpen, setSolOpen] = useState(false);
  const [suiWallets, setSuiWallets] = useState<ExtraWalletInfo[]>([]);
  const [suiOpen, setSuiOpen] = useState(false);
  const [aptosWallets, setAptosWallets] = useState<ExtraWalletInfo[]>([]);
  const [aptosOpen, setAptosOpen] = useState(false);
  const [btcWallets, setBtcWallets] = useState<ExtraWalletInfo[]>([]);
  const [btcOpen, setBtcOpen] = useState(false);
  const [xrplWallets, setXrplWallets] = useState<ExtraWalletInfo[]>([]);
  const [xrplOpen, setXrplOpen] = useState(false);
  const [strkWallets, setStrkWallets] = useState<ExtraWalletInfo[]>([]);
  const [strkOpen, setStrkOpen] = useState(false);
  const [compactLang, setCompactLang] = useState(false);

  const hasNear = Boolean(native.nearAccount);
  const hasAda = Boolean(native.cardanoAddress);
  const hasSol = Boolean(native.solanaAddress);
  const hasTron = Boolean(native.tronAddress);
  const hasSui = Boolean(native.suiAddress);
  const hasTon = Boolean(native.tonAddress);
  const hasAptos = Boolean(native.aptosAddress);
  const hasBtc = Boolean(native.bitcoinAddress);
  const hasXrpl = Boolean(native.xrplAddress);
  const hasStellar = Boolean(native.stellarAddress);
  const hasKeplr = Boolean(native.cosmosAddress || native.osmosisAddress || native.celestiaAddress);
  const hasStark = Boolean(native.starknetAddress);
  const any =
    isConnected || hasNear || hasAda || hasSol || hasTron || hasSui || hasTon || hasAptos || hasBtc || hasXrpl || hasStellar || hasKeplr || hasStark;
  const evmName = useDomainName("evm", address);
  const adaName = useDomainName("cardano", native.cardanoAddress);
  const solName = useDomainName("solana", native.solanaAddress);

  useEffect(() => {
    void restoreNearSession();
    void restoreSolanaSession();
    void restoreCardanoSession();
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1024px)");
    const sync = () => setCompactLang(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    setAdaWallets(listCardanoWallets());
    void listSolanaWallets().then(setSolWallets);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const parts: string[] = [];
  if (isConnected) parts.push(chain?.short ?? "EVM");
  if (hasNear) parts.push("NEAR");
  if (hasAda) parts.push("ADA");
  if (hasSol) parts.push("SOL");
  if (hasTron) parts.push("TRX");
  if (hasSui) parts.push("SUI");
  if (hasTon) parts.push("TON");
  if (hasAptos) parts.push("APT");
  if (hasBtc) parts.push("BTC");
  if (hasXrpl) parts.push("XRP");
  if (hasStellar) parts.push("XLM");
  if (native.cosmosAddress) parts.push("ATOM");
  if (native.osmosisAddress) parts.push("OSMO");
  if (native.celestiaAddress) parts.push("TIA");
  if (hasStark) parts.push("STRK");

  const trigger =
    parts.length === 0
      ? t("wallet.connect")
      : parts.length === 1 && isConnected && address
        ? `${chain?.short ?? "EVM"} ${chipLabel(evmName, address)}`
        : parts.length === 1 && hasNear
          ? `NEAR ${chipLabel(undefined, native.nearAccount)}`
          : parts.length === 1 && hasAda
            ? `ADA ${chipLabel(adaName, native.cardanoAddress)}`
            : parts.length === 1 && hasSol
              ? `SOL ${chipLabel(solName, native.solanaAddress)}`
              : parts.join(" · ");

  const copyAddr = (id: string, val?: string) => {
    if (!val) return;
    void navigator.clipboard?.writeText(val).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    });
  };

  return (
    <div className="session-bar">
      {onOpenSearch ? (
        <button type="button" className="cmd-trigger" onClick={onOpenSearch} aria-label={t("nav.search")}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="cmd-trigger-text">{t("nav.search")}</span>
          <span className="cmd-kbd">⌘K</span>
        </button>
      ) : null}

      <button
        type="button"
        className="icon-btn"
        onClick={() => patchSettings({ theme: resolvedTheme === "dark" ? "light" : "dark" })}
        aria-label={resolvedTheme === "dark" ? "Light mode" : "Dark mode"}
        title={resolvedTheme === "dark" ? "Architectural Light" : "Obsidian Dark"}
      >
        {resolvedTheme === "dark" ? (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.9" />
            <path d="M12 3v2M12 19v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M3 12h2M19 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
          </svg>
        )}
      </button>

      <label className="lang-dd-wrap">
        <span className="sr-only">{t("nav.lang")}</span>
        <select
          className="lang-dd"
          value={LOCALES.some((l) => l.id === canonicalLocale(i18n.language)) ? canonicalLocale(i18n.language) : "zh-HK"}
          onChange={(e) => switchLocale(e.target.value as (typeof LOCALES)[number]["id"])}
        >
          {LOCALES.map((l) => (
            <option key={l.id} value={l.id}>
              {compactLang ? l.short : l.label}
            </option>
          ))}
        </select>
      </label>

      <ConnectButton.Custom>
        {({ account, mounted, openConnectModal, openChainModal }) => {
          if (!mounted) {
            return (
              <button type="button" className="ghost-btn" disabled>
                {t("wallet.connect")}
              </button>
            );
          }

          const ecosystems: EcoRow[] = [
            {
              id: "evm",
              title: `EVM · ${chain?.short ?? "ETH"}`,
              icon: "/tokens/eth.png",
              connected: Boolean(account),
              displayAddr: account ? chipLabel(evmName, address) : t("wizard.wallet.idle"),
              rawAddr: address,
              tier: "core",
              connectLabel: t("wallet.connect"),
              isBusy: false,
              onConnect: () => {
                setOpen(false);
                openConnectModal();
              },
              onDisconnect: () => disconnect(),
            },
            {
              id: "sol",
              title: "Solana",
              icon: "/tokens/sol.png",
              connected: hasSol,
              displayAddr: hasSol ? solName || short(native.solanaAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.solanaAddress,
              tier: "core",
              connectLabel: t("wallet.connectSolana"),
              isBusy: busy === "sol",
              onConnect: () => {
                setOpen(false);
                void listSolanaWallets().then(setSolWallets);
                setSolOpen(true);
              },
              onDisconnect: () => void disconnectSolanaWallet(),
            },
            {
              id: "ada",
              title: "Cardano",
              icon: "/tokens/ada.png",
              connected: hasAda,
              displayAddr: hasAda ? adaName || short(native.cardanoAddress, 10, 8) : t("wizard.wallet.idle"),
              rawAddr: native.cardanoAddress,
              tier: "core",
              connectLabel: t("wallet.connectCardano"),
              isBusy: busy === "ada",
              onConnect: () => {
                setOpen(false);
                setAdaWallets(listCardanoWallets());
                setAdaOpen(true);
              },
              onDisconnect: () => disconnectCardanoWallet(),
            },
            {
              id: "near",
              title: "NEAR",
              icon: "/tokens/near.png",
              connected: hasNear,
              displayAddr: hasNear ? short(native.nearAccount, 10, 8) : t("wizard.wallet.idle"),
              rawAddr: native.nearAccount,
              tier: "core",
              connectLabel: t("wallet.connectNear"),
              isBusy: busy === "near",
              onConnect: () => {
                setBusy("near");
                void connectNear().finally(() => setBusy(null));
              },
              onDisconnect: () => void disconnectNearWallet(),
            },
            {
              id: "sui",
              title: "Sui",
              icon: "/tokens/sui.png",
              connected: hasSui,
              displayAddr: hasSui ? short(native.suiAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.suiAddress,
              tier: "core",
              connectLabel: t("wallet.connectSui"),
              isBusy: busy === "sui",
              onConnect: () => {
                setOpen(false);
                void listSuiWallets().then(setSuiWallets);
                setSuiOpen(true);
              },
              onDisconnect: () => disconnectSuiWallet(),
            },
            {
              id: "ton",
              title: "TON",
              icon: "/tokens/ton.png",
              connected: hasTon,
              displayAddr: hasTon ? short(native.tonAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.tonAddress,
              tier: "core",
              connectLabel: t("wallet.connectTon"),
              isBusy: busy === "ton",
              onConnect: () => {
                setBusy("ton");
                void connectTon().finally(() => setBusy(null));
              },
              onDisconnect: () => void disconnectTonWallet(),
            },
            {
              id: "aptos",
              title: "Aptos",
              icon: "/tokens/apt.png",
              connected: hasAptos,
              displayAddr: hasAptos ? short(native.aptosAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.aptosAddress,
              tier: "more",
              connectLabel: t("wallet.connectAptos"),
              isBusy: busy === "aptos",
              onConnect: () => {
                setOpen(false);
                void listAptosWallets().then(setAptosWallets);
                setAptosOpen(true);
              },
              onDisconnect: () => disconnectAptosWallet(),
            },
            {
              id: "btc",
              title: "Bitcoin",
              icon: "/tokens/btc.png",
              connected: hasBtc,
              displayAddr: hasBtc ? short(native.bitcoinAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.bitcoinAddress,
              tier: "more",
              connectLabel: t("wallet.connectBtc"),
              isBusy: busy === "btc",
              onConnect: () => {
                setOpen(false);
                setBtcWallets(listBitcoinWallets());
                setBtcOpen(true);
              },
              onDisconnect: () => disconnectBitcoinWallet(),
            },
            {
              id: "tron",
              title: "Tron",
              icon: "/tokens/trx.png",
              connected: hasTron,
              displayAddr: hasTron ? short(native.tronAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.tronAddress,
              tier: "more",
              connectLabel: t("wallet.connectTron"),
              isBusy: busy === "tron",
              onConnect: () => {
                setBusy("tron");
                void connectTron().finally(() => setBusy(null));
              },
              onDisconnect: () => disconnectTronWallet(),
            },
            {
              id: "keplr",
              title: "Cosmos (Keplr)",
              icon: "/tokens/atom.png",
              connected: hasKeplr,
              displayAddr: hasKeplr ? short(native.cosmosAddress || native.osmosisAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.cosmosAddress || native.osmosisAddress,
              tier: "more",
              connectLabel: t("wallet.connectKeplr"),
              isBusy: busy === "keplr",
              onConnect: () => {
                setBusy("keplr");
                void connectKeplr().finally(() => setBusy(null));
              },
              onDisconnect: () => disconnectKeplrWallet(),
            },
            {
              id: "strk",
              title: "Starknet",
              icon: "/tokens/strk.png",
              connected: hasStark,
              displayAddr: hasStark ? short(native.starknetAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.starknetAddress,
              tier: "more",
              connectLabel: t("wallet.connectArgent"),
              isBusy: busy === "strk",
              onConnect: () => {
                setOpen(false);
                setStrkWallets(listStarknetWallets());
                setStrkOpen(true);
              },
              onDisconnect: () => disconnectStarknetWallet(),
            },
            {
              id: "xrpl",
              title: "XRP Ledger",
              icon: "/tokens/xrp.png",
              connected: hasXrpl,
              displayAddr: hasXrpl ? short(native.xrplAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.xrplAddress,
              tier: "more",
              connectLabel: t("wallet.connectXrpl"),
              isBusy: busy === "xrpl",
              onConnect: () => {
                setOpen(false);
                setXrplWallets(listXrplWallets());
                setXrplOpen(true);
              },
              onDisconnect: () => disconnectXrplWallet(),
            },
            {
              id: "xlm",
              title: "Stellar",
              icon: "/tokens/xlm.png",
              connected: hasStellar,
              displayAddr: hasStellar ? short(native.stellarAddress, 8, 8) : t("wizard.wallet.idle"),
              rawAddr: native.stellarAddress,
              tier: "more",
              connectLabel: t("wallet.connectStellar"),
              isBusy: busy === "xlm",
              onConnect: () => {
                setBusy("xlm");
                void connectStellar().finally(() => setBusy(null));
              },
              onDisconnect: () => disconnectStellarWallet(),
            },
          ];

          const connectedRows = ecosystems.filter((e) => e.connected);
          const availableCore = ecosystems.filter((e) => !e.connected && e.tier === "core");
          const availableMore = ecosystems.filter((e) => !e.connected && e.tier === "more");

          const renderRow = (row: EcoRow) => (
            <div key={row.id} className={`wallet-eco-row${row.connected ? " is-connected" : ""}`}>
              <span className="wallet-eco-ico">
                <img src={row.icon} alt="" />
              </span>
              <div className="wallet-eco-copy">
                <b>
                  {row.title}
                  {row.id === "evm" && row.connected ? (
                    <button
                      type="button"
                      className="addr-pill"
                      onClick={() => {
                        setOpen(false);
                        openChainModal();
                      }}
                    >
                      ⇄
                    </button>
                  ) : null}
                </b>
                <span className="num">{row.displayAddr}</span>
              </div>
              <div className="wallet-eco-acts">
                {row.connected ? (
                  <>
                    {row.rawAddr ? (
                      <button
                        type="button"
                        className="legal-copy"
                        onClick={() => copyAddr(row.id, row.rawAddr)}
                      >
                        {copiedId === row.id ? "✓" : t("me.copy", { defaultValue: "Copy" })}
                      </button>
                    ) : null}
                    <button type="button" className="ghost-btn" style={{ height: 32, padding: "0 10px", fontSize: 12 }} onClick={row.onDisconnect}>
                      {t("wallet.disconnect")}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="wallet-cta"
                    style={{ height: 34, padding: "0 12px", fontSize: 13 }}
                    disabled={row.isBusy}
                    onClick={row.onConnect}
                  >
                    {row.connectLabel}
                  </button>
                )}
              </div>
            </div>
          );

          const drawer = (
            <>
              <div className="wallet-drawer-backdrop" role="presentation" onClick={() => setOpen(false)} />
              <aside className="wallet-drawer" role="dialog" aria-modal="true" aria-label={t("wallet.session")}>
                <div className="wallet-drawer-head">
                  <div>
                    <h3>{t("wallet.session")}</h3>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {t("wallet.count", { n: connectedRows.length })}
                    </span>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
                    ✕
                  </button>
                </div>
                <div className="wallet-drawer-body">
                  {connectedRows.length > 0 ? (
                    <div>
                      <p className="wallet-sec-title">
                        <span>● {t("wallet.session")}</span>
                        <span>{connectedRows.length}</span>
                      </p>
                      <div className="wallet-eco-grid">{connectedRows.map(renderRow)}</div>
                    </div>
                  ) : null}

                  <div>
                    <p className="wallet-sec-title">
                      <span>{t("lp.markets")}</span>
                    </p>
                    <div className="wallet-eco-grid">{availableCore.map(renderRow)}</div>
                  </div>

                  {availableMore.length > 0 ? (
                    <div>
                      <button
                        type="button"
                        className="me-chip"
                        style={{ width: "100%", justifyContent: "center" }}
                        onClick={() => setShowMoreEco((v) => !v)}
                      >
                        {showMoreEco ? t("lp.lessChains") : t("lp.moreChains")}
                        <span className="me-count">{availableMore.length}</span>
                      </button>
                      {showMoreEco ? (
                        <div className="wallet-eco-grid" style={{ marginTop: 10 }}>
                          {availableMore.map(renderRow)}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </aside>
            </>
          );

          return (
            <div className="session-menu">
              <button
                type="button"
                className={any ? "wallet-session-btn on" : "wallet-cta"}
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
              >
                {any ? <span className="wallet-dot wallet-dot-on" /> : null}
                <span className="wallet-session-label">{trigger}</span>
              </button>
              {open ? createPortal(drawer, document.body) : null}
            </div>
          );
        }}
      </ConnectButton.Custom>

      <WalletPicker
        open={adaOpen}
        kicker="Cardano"
        title={t("wallet.connectCardano")}
        empty={t("wallet.noCip30")}
        mark="ADA"
        wallets={adaWallets}
        busy={busy === "ada"}
        onClose={() => setAdaOpen(false)}
        onPick={(w) => {
          if (!w.installed) {
            if (w.url) window.open(w.url, "_blank", "noopener,noreferrer");
            return;
          }
          setBusy("ada");
          void connectCardano(w.id)
            .then(() => setAdaOpen(false))
            .finally(() => setBusy(null));
        }}
      />
      <SolanaSelector
        open={solOpen}
        wallets={solWallets}
        busy={busy === "sol"}
        onClose={() => setSolOpen(false)}
        onPick={(w) => {
          if (!w.installed) {
            if (w.url) window.open(w.url, "_blank", "noopener,noreferrer");
            return;
          }
          setBusy("sol");
          void connectSolana(w.id)
            .then(() => setSolOpen(false))
            .finally(() => setBusy(null));
        }}
      />
      <WalletPicker
        open={suiOpen}
        kicker="Sui"
        title={t("wallet.connectSui")}
        empty={t("wallet.noSui")}
        mark="SUI"
        wallets={suiWallets}
        busy={busy === "sui"}
        onClose={() => setSuiOpen(false)}
        onPick={(w) => {
          if (!w.installed) {
            if (w.url) window.open(w.url, "_blank", "noopener,noreferrer");
            return;
          }
          setBusy("sui");
          void connectSui(w.id)
            .then(() => setSuiOpen(false))
            .finally(() => setBusy(null));
        }}
      />
      <WalletPicker
        open={aptosOpen}
        kicker="Aptos"
        title={t("wallet.connectAptos")}
        empty={t("wallet.noAptos")}
        mark="APT"
        wallets={aptosWallets}
        busy={busy === "aptos"}
        onClose={() => setAptosOpen(false)}
        onPick={(w) => {
          if (!w.installed) {
            if (w.url) window.open(w.url, "_blank", "noopener,noreferrer");
            return;
          }
          setBusy("aptos");
          void connectAptos(w.id)
            .then(() => setAptosOpen(false))
            .finally(() => setBusy(null));
        }}
      />
      <WalletPicker
        open={btcOpen}
        kicker="Bitcoin"
        title={t("wallet.connectBtc")}
        empty={t("wallet.noBtc")}
        mark="BTC"
        wallets={btcWallets}
        busy={busy === "btc"}
        onClose={() => setBtcOpen(false)}
        onPick={(w) => {
          if (!w.installed) {
            if (w.url) window.open(w.url, "_blank", "noopener,noreferrer");
            return;
          }
          setBusy("btc");
          void connectBitcoin(w.id)
            .then(() => setBtcOpen(false))
            .finally(() => setBusy(null));
        }}
      />
      <WalletPicker
        open={xrplOpen}
        kicker="XRPL"
        title={t("wallet.connectXrpl")}
        empty={t("wallet.noXrpl")}
        mark="XRP"
        wallets={xrplWallets}
        busy={busy === "xrpl"}
        onClose={() => setXrplOpen(false)}
        onPick={(w) => {
          if (!w.installed) {
            if (w.url) window.open(w.url, "_blank", "noopener,noreferrer");
            return;
          }
          setBusy("xrpl");
          void connectXrpl(w.id)
            .then(() => setXrplOpen(false))
            .finally(() => setBusy(null));
        }}
      />
      <WalletPicker
        open={strkOpen}
        kicker="Starknet"
        title={t("wallet.connectArgent")}
        empty={t("wallet.noArgent")}
        mark="STRK"
        wallets={strkWallets}
        busy={busy === "strk"}
        onClose={() => setStrkOpen(false)}
        onPick={(w) => {
          if (!w.installed) {
            if (w.url) window.open(w.url, "_blank", "noopener,noreferrer");
            return;
          }
          setBusy("strk");
          void connectStarknet(w.id)
            .then(() => setStrkOpen(false))
            .finally(() => setBusy(null));
        }}
      />
    </div>
  );
}
