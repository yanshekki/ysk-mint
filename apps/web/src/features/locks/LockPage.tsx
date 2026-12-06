import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatUnits, isAddress, zeroAddress, type Address } from "viem";
import { useAccount, useChainId, useConfig, useReadContract, useReadContracts, useSwitchChain } from "wagmi";
import { getPublicClient, getWalletClient } from "wagmi/actions";
import { LockMode, decodeLaunchError, liquidityLockerAbi } from "@ysk-mint/sdk";
import { chainIcon } from "../../lib/chainIcon.ts";
import { erc20MetaAbi } from "../../lib/defi/evm/abis.ts";
import { resolvedContracts } from "../../lib/launchStack.ts";
import { chainByEvmId } from "../../lib/launchTargets.ts";
import { shortAddr } from "../../lib/lendFormat.ts";
import { sdkLocale } from "../../lib/locale.ts";
import { useSeoExtra } from "../../lib/seo.ts";
import { Button } from "../../shared/ui/Button.tsx";
import { Badge } from "../../shared/ui/TokenRow.tsx";
import { ShareCard } from "../token/ShareCard.tsx";

const EXTEND_DAYS = [30, 90, 180, 365] as const;

function fmtRemaining(sec: number) {
  if (sec <= 0) return "0m";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function LockPage() {
  const { t, i18n } = useTranslation();
  const locale = sdkLocale(i18n.language);
  const { chainId, lockId } = useParams();
  const cid = Number(chainId);
  const def = Number.isFinite(cid) ? chainByEvmId(cid) : undefined;
  const contracts = def ? resolvedContracts(def) : undefined;
  const lockerAddr = contracts?.locker && contracts.locker !== zeroAddress ? contracts.locker : undefined;
  const id = lockId && /^\d+$/.test(lockId) ? BigInt(lockId) : undefined;

  const { address: walletAddr } = useAccount();
  const activeChainId = useChainId();
  const config = useConfig();
  const { switchChainAsync } = useSwitchChain();

  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [extDays, setExtDays] = useState<(typeof EXTEND_DAYS)[number]>(90);
  const [transferTo, setTransferTo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [txMsg, setTxMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const lock = useReadContract({
    address: lockerAddr,
    abi: liquidityLockerAbi,
    functionName: "getLock",
    args: id !== undefined ? [id] : undefined,
    chainId: Number.isFinite(cid) ? cid : undefined,
    query: {
      enabled: Boolean(lockerAddr) && id !== undefined && Number.isFinite(cid),
    },
  });

  const lpToken = lock.data?.token && lock.data.token !== zeroAddress ? lock.data.token : undefined;
  const lpMeta = useReadContracts({
    contracts: lpToken
      ? [
          { address: lpToken, abi: erc20MetaAbi, functionName: "symbol", chainId: cid },
          { address: lpToken, abi: erc20MetaAbi, functionName: "decimals", chainId: cid },
        ]
      : [],
    query: { enabled: Boolean(lpToken) && Number.isFinite(cid) },
  });

  useSeoExtra({
    title: lockId ? t("seo.lockTitle", { id: lockId }) : undefined,
    description: t("seo.lockDesc"),
  });

  if (!lockId || id === undefined) return <p className="workspace-scroll">{t("lock.missing")}</p>;

  const lpSym = lpMeta.data?.[0]?.result ? String(lpMeta.data[0].result) : "LP";
  const lpDec = typeof lpMeta.data?.[1]?.result === "number" ? lpMeta.data[1].result : 18;
  const item = lock.data;
  const isBurn = item?.mode === LockMode.Burn;
  const isWithdrawn = Boolean(item?.withdrawn);
  const unlockAt = item ? Number(item.unlockAt) : 0;
  const remSec = isBurn ? Infinity : Math.max(0, unlockAt - nowSec);
  const isMature = !isBurn && !isWithdrawn && item != null && nowSec >= unlockAt;
  const isBeneficiary = Boolean(walletAddr && item?.owner && walletAddr.toLowerCase() === item.owner.toLowerCase());

  const formattedAmt =
    item != null
      ? Number(formatUnits(item.amount, lpDec)).toLocaleString(undefined, { maximumFractionDigits: 6 })
      : "…";

  const unlockStr = isBurn
    ? t("lp.burn")
    : unlockAt > 0
      ? `${new Date(unlockAt * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`
      : "—";

  // Ring progress: 100% if burned or unlocked, otherwise bounded visual arc
  const ringPct = isBurn ? 100 : isWithdrawn ? 0 : isMature ? 100 : Math.max(12, Math.min(95, 100 - Math.round((remSec / (365 * 86400)) * 100)));
  const r = 38;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ - (ringPct / 100) * circ;
  const explorerBase = def?.explorer.replace(/\/$/, "");

  async function execLocker(fn: "withdraw" | "extend" | "transferLock", args: readonly unknown[]) {
    if (!walletAddr || !lockerAddr) return;
    setBusy(fn);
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
        address: lockerAddr,
        abi: liquidityLockerAbi,
        functionName: fn as never,
        args: args as never,
      });
      const hash = await signer.writeContract({
        address: lockerAddr,
        abi: liquidityLockerAbi,
        functionName: fn as never,
        args: args as never,
      });
      await client.waitForTransactionReceipt({ hash });
      setTxMsg(`${shortAddr(hash)} ✓`);
      void lock.refetch();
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

  return (
    <section className="workspace">
      <div className="workspace-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <Badge kind={isBurn ? "ok" : isWithdrawn ? "warn" : "info"}>
              {isBurn ? t("lp.burn") : t("lp.timed")}
            </Badge>
            {isMature ? <Badge kind="ok">Ready</Badge> : null}
            {def ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13, color: "var(--text-sub)" }}>
                <img src={chainIcon(def)} alt="" width={16} height={16} style={{ borderRadius: 999 }} />
                {def.name}
              </span>
            ) : null}
          </div>
          <h1>
            {t("lp.cols.lock")} #{lockId}
          </h1>
        </div>
        {lockerAddr && explorerBase ? (
          <a className="me-pool-btn me-pool-btn-explore" href={`${explorerBase}/address/${lockerAddr}`} target="_blank" rel="noreferrer">
            {t("lp.explorerBtn")} ↗
          </a>
        ) : null}
      </div>

      <div className="workspace-scroll">
        <div className="me-desk">
          {!lockerAddr ? (
            <section className="me-card">
              <p className="me-card-empty">{t("lp.emptyUndeployed")}</p>
            </section>
          ) : (
            <>
              <div className="cert-grid">
                <section className="me-card">
                  <div className="lock-ring-wrap">
                    <svg className="lock-ring" viewBox="0 0 96 96" aria-hidden="true">
                      <circle cx="48" cy="48" r={r} fill="none" stroke="var(--bg-subtle)" strokeWidth="8" />
                      <circle
                        cx="48"
                        cy="48"
                        r={r}
                        fill="none"
                        stroke={isBurn || isMature ? "var(--brand-green)" : "var(--brand-blue)"}
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={circ}
                        strokeDashoffset={dashOffset}
                        transform="rotate(-90 48 48)"
                      />
                      <text x="48" y="52" textAnchor="middle" fill="var(--text-main)" fontSize="13" fontWeight="800">
                        {isBurn ? "🔥" : isWithdrawn ? "OUT" : isMature ? "100%" : fmtRemaining(remSec)}
                      </text>
                    </svg>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                      <span className="kpi-card-label">{t("lp.cols.amount")}</span>
                      <b className="num" style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.03em" }}>
                        {formattedAmt} {lpSym}
                      </b>
                      <span className="num" style={{ fontSize: 13, color: "var(--text-sub)" }}>
                        {t("lp.cols.unlock")}: {unlockStr}
                      </span>
                      {lpToken ? (
                        <span className="num" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          LP: {shortAddr(lpToken)}{" "}
                          {explorerBase ? (
                            <a href={`${explorerBase}/address/${lpToken}`} target="_blank" rel="noreferrer" style={{ color: "var(--brand-blue)" }}>
                              ↗
                            </a>
                          ) : null}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div style={{ padding: "0 20px 20px" }}>
                    <ShareCard
                      name={`${lpSym} Lock #${lockId}`}
                      symbol={isBurn ? "BURNED" : "LOCKED"}
                      chainName={def?.name}
                      supply={formattedAmt}
                      address={lpToken ?? lockerAddr}
                      badges={[isBurn ? t("lp.burn") : unlockStr, `Lock #${lockId}`]}
                    />
                  </div>
                </section>

                <section className="me-card">
                  <div className="me-card-head">
                    <b>{t("wizard.tokenomics.ownership")}</b>
                    {isBeneficiary ? <Badge kind="ok">{t("me.setMine")}</Badge> : null}
                  </div>
                  <div className="me-card-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div className="studio-kv">
                      <span>{t("lock.beneficiary")}</span>
                      <b className="num">{item?.owner ? shortAddr(item.owner) : "—"}</b>
                    </div>
                    <div className="studio-kv">
                      <span>{t("lock.locker")}</span>
                      <b className="num">{shortAddr(lockerAddr)}</b>
                    </div>
                    <div className="studio-kv">
                      <span>{t("lock.status")}</span>
                      <b>{isBurn ? t("lp.burn") : isWithdrawn ? t("lock.withdrawn") : isMature ? t("lock.unlocked") : t("lp.timed")}</b>
                    </div>

                    {txMsg ? <p className="field-note" style={{ color: "var(--brand-green)" }}>{txMsg}</p> : null}
                    {errMsg ? <div className="me-errors">{errMsg}</div> : null}

                    {isBeneficiary && !isBurn && !isWithdrawn ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 8, borderTop: "1px solid var(--border-light)" }}>
                        <Button
                          type="button"
                          variant="grad"
                          disabled={Boolean(busy) || !isMature}
                          onClick={() => void execLocker("withdraw", [id])}
                        >
                          {isMature ? t("lock.withdrawBtn", { sym: lpSym }) : `${t("lp.cols.unlock")}: ${fmtRemaining(remSec)}`}
                        </Button>

                        <div className="console-box">
                          <b>{t("lock.extendTitle")}</b>
                          <div className="me-chips">
                            {EXTEND_DAYS.map((d) => (
                              <button
                                key={d}
                                type="button"
                                className={`me-chip ${extDays === d ? "me-chip-on" : ""}`}
                                style={{ height: 30, padding: "0 10px", fontSize: 12 }}
                                onClick={() => setExtDays(d)}
                              >
                                +{d}d
                              </button>
                            ))}
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={Boolean(busy)}
                            onClick={() => void execLocker("extend", [id, BigInt(extDays * 86400)])}
                          >
                            {t("lock.extendBtn", { d: extDays })}
                          </Button>
                        </div>

                        <div className="console-box">
                          <b>{t("lock.transferTitle")}</b>
                          <input
                            className="field-text num"
                            style={{ height: 38, fontSize: 13 }}
                            placeholder="0x…"
                            value={transferTo}
                            onChange={(e) => setTransferTo(e.target.value)}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={Boolean(busy) || !isAddress(transferTo.trim(), { strict: false })}
                            onClick={() => void execLocker("transferLock", [id, transferTo.trim() as Address])}
                          >
                            {t("lock.transferBtn")}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
