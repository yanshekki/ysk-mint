import { useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatUnits, isAddress, parseUnits, zeroAddress, type Address } from "viem";
import { useAccount, useChainId, useConfig, useReadContract, useReadContracts, useSwitchChain } from "wagmi";
import { getPublicClient, getWalletClient } from "wagmi/actions";
import {
  CHAINS,
  ModuleFlag,
  SupplyMode,
  decodeLaunchError,
  moduleBit,
  toPeerBytes32,
  yskOftAbi,
} from "@ysk-mint/sdk";
import { LocaleLink as Link } from "../../app/LocaleLink.tsx";
import { chainIcon } from "../../lib/chainIcon.ts";
import { shortAddr } from "../../lib/lendFormat.ts";
import { sdkLocale } from "../../lib/locale.ts";
import { useSeoExtra } from "../../lib/seo.ts";
import { Button } from "../../shared/ui/Button.tsx";
import { Badge } from "../../shared/ui/TokenRow.tsx";
import { ShareCard } from "./ShareCard.tsx";

export function TokenPage() {
  const { t, i18n } = useTranslation();
  const locale = sdkLocale(i18n.language);
  const { chainId, address: rawAddr } = useParams();
  const token = rawAddr && isAddress(rawAddr, { strict: false }) ? (rawAddr as Address) : undefined;
  const cid = Number(chainId);
  const chain = Object.values(CHAINS).find((c) => c.chainId === cid);
  const { address: walletAddr } = useAccount();
  const activeChainId = useChainId();
  const config = useConfig();
  const { switchChainAsync } = useSwitchChain();

  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [txMsg, setTxMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Owner console inputs
  const [mintTo, setMintTo] = useState("");
  const [mintAmt, setMintAmt] = useState("");
  const [buyTaxIn, setBuyTaxIn] = useState("0");
  const [sellTaxIn, setSellTaxIn] = useState("0");
  const [taxRecipIn, setTaxRecipIn] = useState("");
  const [maxTxIn, setMaxTxIn] = useState("");
  const [maxWalIn, setMaxWalIn] = useState("");
  const [blackAddr, setBlackAddr] = useState("");
  const [peerChainKey, setPeerChainKey] = useState<number>(1);
  const [peerAddr, setPeerAddr] = useState("");
  const [newOwnerIn, setNewOwnerIn] = useState("");

  const reads = useReadContracts({
    contracts:
      token && Number.isFinite(cid)
        ? [
            { address: token, abi: yskOftAbi, functionName: "name", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "symbol", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "decimals", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "totalSupply", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "owner", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "supplyMode", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "moduleFlags", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "paused", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "buyTaxBps", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "sellTaxBps", chainId: cid },
            { address: token, abi: yskOftAbi, functionName: "endpoint", chainId: cid },
          ]
        : [],
    query: { enabled: Boolean(token) && Number.isFinite(cid) },
  });

  const myBalRead = useReadContract({
    address: token,
    abi: yskOftAbi,
    functionName: "balanceOf",
    args: walletAddr ? [walletAddr] : undefined,
    chainId: Number.isFinite(cid) ? cid : undefined,
    query: { enabled: Boolean(token && walletAddr) && Number.isFinite(cid) },
  });

  const data = reads.data ?? [];
  const tokenName = data[0]?.result ? String(data[0].result) : "";
  const tokenSym = data[1]?.result ? String(data[1].result) : "";
  const dec = typeof data[2]?.result === "number" ? data[2].result : 18;
  const rawSupply = typeof data[3]?.result === "bigint" ? data[3].result : undefined;
  const ownerAddr = data[4]?.result ? String(data[4].result) : undefined;
  const sMode = typeof data[5]?.result === "number" ? data[5].result : undefined;
  const flags = typeof data[6]?.result === "number" ? data[6].result : 0;
  const isPaused = Boolean(data[7]?.result);
  const buyBps = typeof data[8]?.result === "number" ? data[8].result : 0;
  const sellBps = typeof data[9]?.result === "number" ? data[9].result : 0;
  const endpointAddr = data[10]?.result ? String(data[10].result) : undefined;
  const rawMyBal = typeof myBalRead.data === "bigint" ? myBalRead.data : undefined;

  const formattedSupply =
    rawSupply !== undefined
      ? Number(formatUnits(rawSupply, dec)).toLocaleString(undefined, { maximumFractionDigits: 4 })
      : "…";
  const formattedMyBal =
    rawMyBal !== undefined
      ? Number(formatUnits(rawMyBal, dec)).toLocaleString(undefined, { maximumFractionDigits: 4 })
      : null;

  const isRenounced = ownerAddr?.toLowerCase() === zeroAddress;
  const isOwner = Boolean(walletAddr && ownerAddr && walletAddr.toLowerCase() === ownerAddr.toLowerCase());
  const isFixed = sMode === SupplyMode.Fixed;

  const hasPause = (flags & moduleBit(ModuleFlag.Pause)) !== 0;
  const hasMaxTx = (flags & moduleBit(ModuleFlag.MaxTx)) !== 0;
  const hasMaxWallet = (flags & moduleBit(ModuleFlag.MaxWallet)) !== 0;
  const hasBlacklist = (flags & moduleBit(ModuleFlag.Blacklist)) !== 0;
  const hasTax = (flags & (moduleBit(ModuleFlag.BuyTax) | moduleBit(ModuleFlag.SellTax))) !== 0;

  const label = [tokenName, tokenSym].filter(Boolean).join(" ");
  useSeoExtra({
    title: label ? t("seo.tokenTitle", { name: label }) : undefined,
    description: label ? t("seo.tokenDesc", { name: label }) : undefined,
  });

  if (!token || !chainId || !Number.isFinite(cid)) {
    return <p className="workspace-scroll">{t("token.missing")}</p>;
  }

  const explorerBase = chain?.explorer.replace(/\/$/, "");
  const peerCandidates = Object.values(CHAINS).filter((c) => c.evm && c.eid > 0 && c.chainId !== cid && Boolean(c.testnet) === Boolean(chain?.testnet));

  async function execOwnerCall(
    tag: string,
    fn: "mint" | "setPaused" | "setTax" | "setLimits" | "setBlacklisted" | "setPeer" | "transferOwnership" | "renounceOwnership" | "renounceMinting",
    args: readonly unknown[],
  ) {
    if (!walletAddr || !token) return;
    setBusy(tag);
    setErrMsg(null);
    setTxMsg(null);
    try {
      if (activeChainId !== cid) {
        await switchChainAsync({ chainId: cid });
      }
      const client = getPublicClient(config, { chainId: cid });
      const signer = await getWalletClient(config, { chainId: cid });
      if (!client || !signer) throw new Error("Missing client");
      await client.simulateContract({
        account: walletAddr,
        address: token,
        abi: yskOftAbi,
        functionName: fn as never,
        args: args as never,
      });
      const hash = await signer.writeContract({
        address: token,
        abi: yskOftAbi,
        functionName: fn as never,
        args: args as never,
      });
      await client.waitForTransactionReceipt({ hash });
      setTxMsg(`${shortAddr(hash)} ✓`);
      void reads.refetch();
      void myBalRead.refetch();
    } catch (e) {
      const err = e as { data?: `0x${string}`; cause?: { data?: `0x${string}` }; shortMessage?: string; message?: string };
      const hex = err.data ?? err.cause?.data;
      if (hex && hex !== "0x") {
        setErrMsg(decodeLaunchError(hex, locale).message ?? String(hex));
      } else {
        setErrMsg((err.shortMessage || err.message || String(e)).slice(0, 220));
      }
    } finally {
      setBusy(null);
    }
  }

  const cardBadges = [
    isFixed ? t("wizard.review.fixed") : t("wizard.review.mintable"),
    isRenounced ? t("wizard.tokenomics.renounce") : "OFT V2",
    buyBps === 0 && sellBps === 0 ? "0% Tax" : `Tax ${(buyBps / 100).toFixed(1)}%/${(sellBps / 100).toFixed(1)}%`,
  ];

  return (
    <section className="workspace">
      <div className="workspace-head">
        <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-brand-blue to-brand-green text-sm font-black text-white" style={{ flexShrink: 0 }}>
            {(tokenSym || "OFT").slice(0, 3)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 2 }}>
              <Badge kind="info">LayerZero OFT</Badge>
              <Badge kind={isFixed ? "ok" : "warn"}>
                {isFixed ? t("wizard.review.fixed") : t("wizard.review.mintable")}
              </Badge>
              {isRenounced ? <Badge kind="ok">{t("wizard.tokenomics.renounce")}</Badge> : null}
              {isPaused ? <Badge kind="warn">{t("wizard.tokenomics.pause")}</Badge> : null}
            </div>
            <h1>
              {tokenName || "…"}{" "}
              <span className="text-text-muted">{tokenSym}</span>
            </h1>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
              {chain ? <img src={chainIcon(chain)} alt="" width={16} height={16} style={{ borderRadius: 999 }} /> : null}
              <span className="text-[13px] text-text-sub">{chain?.name ?? `Chain ${cid}`}</span>
              <span className="num text-[13px] text-text-muted">{shortAddr(token)}</span>
              <button
                type="button"
                className="legal-copy"
                onClick={() => {
                  void navigator.clipboard?.writeText(token).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1600);
                  });
                }}
              >
                {copied ? t("me.copied") : t("me.copy", { defaultValue: "Copy" })}
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {explorerBase ? (
            <a className="me-pool-btn me-pool-btn-explore" href={`${explorerBase}/token/${token}`} target="_blank" rel="noreferrer">
              {t("lp.explorerBtn")} ↗
            </a>
          ) : null}
          <Link to="/transfer" className="me-pool-btn me-pool-btn-dex">
            {t("nav.transfer")} →
          </Link>
        </div>
      </div>

      <div className="workspace-scroll">
        <div className="me-desk">
          <div className="kpi-strip">
            <div className="kpi-card">
              <span className="kpi-card-label">{t("wizard.basics.supply")}</span>
              <b className="kpi-card-val num">{formattedSupply}</b>
              <span className="kpi-card-sub num">{dec} {t("wizard.basics.decimals")}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-card-label">{t("wizard.tokenomics.ownership")}</span>
              <b className="kpi-card-val num">{isRenounced ? t("wizard.tokenomics.renounce") : ownerAddr ? shortAddr(ownerAddr) : "…"}</b>
              <span className="kpi-card-sub">{isOwner ? `● ${t("me.setMine")}` : chain?.short ?? "EVM"}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-card-label">{t("wizard.tokenomics.tax")}</span>
              <b className="kpi-card-val num">
                {hasTax ? `${(buyBps / 100).toFixed(1)}% / ${(sellBps / 100).toFixed(1)}%` : "0% / 0%"}
              </b>
              <span className="kpi-card-sub">{t("lp.tradeBuy")} / {t("lp.tradeSell")}</span>
            </div>
            {formattedMyBal !== null ? (
              <div className="kpi-card">
                <span className="kpi-card-label">{t("me.wallet")}</span>
                <b className="kpi-card-val num">{formattedMyBal}</b>
                <span className="kpi-card-sub">{tokenSym}</span>
              </div>
            ) : null}
          </div>

          <section className="me-card">
            <div className="me-card-head">
              <b>{t("wizard.review.rules")}</b>
              {endpointAddr && endpointAddr !== zeroAddress ? (
                <span className="me-count num">LZ Endpoint {shortAddr(endpointAddr)}</span>
              ) : null}
            </div>
            <div className="me-card-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <Badge kind={isFixed ? "ok" : "warn"}>
                  {t("wizard.tokenomics.supplyMode")}: {isFixed ? t("wizard.review.fixed") : t("wizard.review.mintable")}
                </Badge>
                <Badge kind={hasPause ? "warn" : "ok"}>
                  {t("wizard.tokenomics.pause")}: {hasPause ? (isPaused ? t("wizard.review.on") : t("wizard.review.off")) : t("wizard.review.off")}
                </Badge>
                <Badge kind={hasMaxTx || hasMaxWallet ? "info" : "ok"}>
                  {t("wizard.tokenomics.maxTx")}: {hasMaxTx || hasMaxWallet ? t("wizard.review.on") : t("wizard.review.off")}
                </Badge>
                <Badge kind={hasBlacklist ? "warn" : "ok"}>
                  Blacklist: {hasBlacklist ? t("wizard.review.on") : t("wizard.review.off")}
                </Badge>
              </div>
              <ShareCard
                name={tokenName}
                symbol={tokenSym}
                chainName={chain?.name}
                supply={formattedSupply}
                address={token}
                badges={cardBadges}
              />
            </div>
          </section>

          {isOwner ? (
            <section className="me-card">
              <div className="me-card-head">
                <b>⚙ {t("token.console")}</b>
                <Badge kind="info">Owner</Badge>
              </div>
              {txMsg ? <p className="set-note set-note-pad" style={{ color: "var(--brand-green)" }}>{txMsg}</p> : null}
              {errMsg ? <div className="me-errors">{errMsg}</div> : null}

              <div className="console-form-grid">
                {!isFixed ? (
                  <div className="console-box">
                    <b>{t("wizard.tokenomics.mintable")} (Mint)</b>
                    <input
                      className="field-text num"
                      style={{ height: 38, fontSize: 13 }}
                      placeholder={walletAddr ?? "0x…"}
                      value={mintTo}
                      onChange={(e) => setMintTo(e.target.value)}
                    />
                    <input
                      className="field-text num"
                      style={{ height: 38, fontSize: 13 }}
                      placeholder={t("me.amount")}
                      value={mintAmt}
                      onChange={(e) => setMintAmt(e.target.value)}
                    />
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Button
                        type="button"
                        variant="primary"
                        disabled={Boolean(busy) || !mintAmt}
                        onClick={() => {
                          const target = (mintTo.trim() || walletAddr) as Address;
                          if (!isAddress(target, { strict: false })) return;
                          const raw = parseUnits(mintAmt, dec);
                          void execOwnerCall("mint", "mint", [target, raw]);
                        }}
                      >
                        {t("token.mintBtn")}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={Boolean(busy)}
                        onClick={() => void execOwnerCall("fix", "renounceMinting", [])}
                      >
                        {t("wizard.review.fixed")}
                      </Button>
                    </div>
                  </div>
                ) : null}

                {hasPause ? (
                  <div className="console-box">
                    <b>{t("wizard.tokenomics.pause")}</b>
                    <p className="field-note" style={{ marginTop: 0 }}>
                      {isPaused ? t("wizard.review.on") : t("wizard.review.off")}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={Boolean(busy)}
                      onClick={() => void execOwnerCall("pause", "setPaused", [!isPaused])}
                    >
                      {isPaused ? t("token.resumeBtn") : t("wizard.tokenomics.pause")}
                    </Button>
                  </div>
                ) : null}

                {hasTax ? (
                  <div className="console-box">
                    <b>{t("wizard.tokenomics.tax")} (%)</b>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <input
                        className="field-text num"
                        style={{ height: 38, fontSize: 13 }}
                        placeholder="Buy %"
                        value={buyTaxIn}
                        onChange={(e) => setBuyTaxIn(e.target.value)}
                      />
                      <input
                        className="field-text num"
                        style={{ height: 38, fontSize: 13 }}
                        placeholder="Sell %"
                        value={sellTaxIn}
                        onChange={(e) => setSellTaxIn(e.target.value)}
                      />
                    </div>
                    <input
                      className="field-text num"
                      style={{ height: 38, fontSize: 13 }}
                      placeholder={walletAddr ?? "Recipient 0x…"}
                      value={taxRecipIn}
                      onChange={(e) => setTaxRecipIn(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={Boolean(busy)}
                      onClick={() => {
                        const recip = (taxRecipIn.trim() || walletAddr) as Address;
                        if (!isAddress(recip, { strict: false })) return;
                        const b = Math.round((Number(buyTaxIn) || 0) * 100);
                        const s = Math.round((Number(sellTaxIn) || 0) * 100);
                        void execOwnerCall("tax", "setTax", [b, s, recip]);
                      }}
                    >
                      {t("wizard.tokenomics.tax")}
                    </Button>
                  </div>
                ) : null}

                {hasMaxTx || hasMaxWallet ? (
                  <div className="console-box">
                    <b>{t("wizard.tokenomics.maxTx")}</b>
                    <input
                      className="field-text num"
                      style={{ height: 38, fontSize: 13 }}
                      placeholder={`Max Tx (${tokenSym})`}
                      value={maxTxIn}
                      onChange={(e) => setMaxTxIn(e.target.value)}
                    />
                    <input
                      className="field-text num"
                      style={{ height: 38, fontSize: 13 }}
                      placeholder={`Max Wallet (${tokenSym})`}
                      value={maxWalIn}
                      onChange={(e) => setMaxWalIn(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={Boolean(busy) || !maxTxIn || !maxWalIn}
                      onClick={() => {
                        void execOwnerCall("limits", "setLimits", [
                          parseUnits(maxTxIn, dec),
                          parseUnits(maxWalIn, dec),
                        ]);
                      }}
                    >
                      {t("wizard.tokenomics.maxTx")}
                    </Button>
                  </div>
                ) : null}

                {hasBlacklist ? (
                  <div className="console-box">
                    <b>Blacklist</b>
                    <input
                      className="field-text num"
                      style={{ height: 38, fontSize: 13 }}
                      placeholder="0x…"
                      value={blackAddr}
                      onChange={(e) => setBlackAddr(e.target.value)}
                    />
                    <div style={{ display: "flex", gap: 8 }}>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={Boolean(busy) || !isAddress(blackAddr.trim(), { strict: false })}
                        onClick={() => void execOwnerCall("bl-on", "setBlacklisted", [blackAddr.trim(), true])}
                      >
                        + Block
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={Boolean(busy) || !isAddress(blackAddr.trim(), { strict: false })}
                        onClick={() => void execOwnerCall("bl-off", "setBlacklisted", [blackAddr.trim(), false])}
                      >
                        − Unblock
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div className="console-box">
                  <b>{t("token.peerTitle")}</b>
                  <select
                    className="lang-dd"
                    style={{ maxWidth: "100%", height: 38 }}
                    value={peerChainKey}
                    onChange={(e) => setPeerChainKey(Number(e.target.value))}
                  >
                    {peerCandidates.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.name} (EID {c.eid})
                      </option>
                    ))}
                  </select>
                  <input
                    className="field-text num"
                    style={{ height: 38, fontSize: 13 }}
                    placeholder="Peer OFT 0x…"
                    value={peerAddr}
                    onChange={(e) => setPeerAddr(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={Boolean(busy) || !isAddress(peerAddr.trim(), { strict: false })}
                    onClick={() => {
                      const dst = CHAINS[peerChainKey as keyof typeof CHAINS];
                      if (!dst?.eid) return;
                      void execOwnerCall("peer", "setPeer", [dst.eid, toPeerBytes32(peerAddr.trim() as Address)]);
                    }}
                  >
                    {t("token.peerBtn")}
                  </Button>
                </div>

                <div className="console-box">
                  <b>{t("wizard.tokenomics.ownership")}</b>
                  <input
                    className="field-text num"
                    style={{ height: 38, fontSize: 13 }}
                    placeholder="Safe / Timelock 0x…"
                    value={newOwnerIn}
                    onChange={(e) => setNewOwnerIn(e.target.value)}
                  />
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={Boolean(busy) || !isAddress(newOwnerIn.trim(), { strict: false })}
                      onClick={() => void execOwnerCall("own-xfer", "transferOwnership", [newOwnerIn.trim()])}
                    >
                      {t("wizard.tokenomics.safe")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={Boolean(busy)}
                      onClick={() => void execOwnerCall("own-renounce", "renounceOwnership", [])}
                    >
                      {t("wizard.tokenomics.renounce")}
                    </Button>
                  </div>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </section>
  );
}
