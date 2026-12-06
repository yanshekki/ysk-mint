import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { parseUnits } from "viem";
import { useAccount } from "wagmi";
import { CHAINS } from "@ysk-mint/config";
import {
  ErrorCode,
  LaunchStep,
  LockMode,
  SupplyMode,
  type LaunchError,
  validateBasics,
  validateChainEnabled,
  validateLock,
  validateLpAmounts,
  validateName,
  validateSymbol,
  validateSupply,
} from "@ysk-mint/sdk";
import { Button } from "../../shared/ui/Button.tsx";
import { Badge } from "../../shared/ui/TokenRow.tsx";
import { useWizard } from "./store.ts";
import { sdkLocale } from "../../lib/locale.ts";
import { useNativeWallets } from "../../lib/nativeWallets.ts";
import { chainIcon } from "../../lib/chainIcon.ts";
import { homeEvm, selectedChains } from "../../lib/launchTargets.ts";
import { lpTokenAmount } from "./presets.ts";
import { STEP_FLOW, flowIndex, hasEvm, nextFlowStep, prevFlowStep } from "../../lib/wizardFlow.ts";
import {
  StepBasics,
  StepChains,
  StepLiquidity,
  StepOmnichain,
  StepReview,
  StepTokenomics,
  StepWallet,
} from "./steps.tsx";
import { StepExecute } from "./StepExecute.tsx";
import { StepSuccess } from "./StepSuccess.tsx";

function StudioPreviewCard() {
  const { t } = useTranslation();
  const w = useWizard();
  const picked = selectedChains(w.chains);
  const home = homeEvm(w.chains);
  const evm = hasEvm(w.chains);
  const nat = home?.nativeSymbol ?? "ETH";
  const lpTokens = Number(lpTokenAmount(w.totalSupply || "0", w.lpBps));
  const natNum = Number(w.lpNativeAmount || "0");
  const initPriceInNat = lpTokens > 0 && natNum > 0 ? natNum / lpTokens : null;

  const lockTxt =
    w.lockMode === LockMode.Burn
      ? t("wizard.liquidity.burn")
      : `${Math.round(w.lockDuration / 86400)}d`;

  return (
    <aside className="studio-preview" aria-label={t("wizard.review.token")}>
      <div className="studio-preview-banner">
        <div className="studio-preview-avatar">{(w.symbol || "YSK").slice(0, 3)}</div>
        <div style={{ minWidth: 0 }}>
          <b style={{ display: "block", fontSize: 18, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {w.name || t("wizard.basics.name")}
          </b>
          <span className="num" style={{ fontSize: 13, opacity: 0.9 }}>
            ${w.symbol || "SYMBOL"} · {w.decimals} dec
          </span>
        </div>
      </div>

      <div className="studio-preview-body">
        <div className="studio-kv">
          <span>{t("wizard.basics.supply")}</span>
          <b className="num">{Number(w.totalSupply || "0").toLocaleString()}</b>
        </div>
        {evm ? (
          <>
            <div className="studio-kv">
              <span>{t("wizard.liquidity.tokenBps")}</span>
              <b className="num">
                {(w.lpBps / 100).toFixed(0)}% ({lpTokens.toLocaleString()})
              </b>
            </div>
            <div className="studio-kv">
              <span>{t("wizard.liquidity.nativeAmount")}</span>
              <b className="num">
                {w.lpNativeAmount || "0"} {nat}
              </b>
            </div>
            <div className="studio-kv">
              <span>{t("lp.price")}</span>
              <b className="num">
                {initPriceInNat != null
                  ? `${initPriceInNat < 0.0001 ? initPriceInNat.toExponential(2) : initPriceInNat.toLocaleString(undefined, { maximumFractionDigits: 6 })} ${nat}`
                  : "—"}
              </b>
            </div>
            <div className="studio-kv">
              <span>{t("wizard.liquidity.mode")}</span>
              <b>{lockTxt}</b>
            </div>
          </>
        ) : null}

        {picked.length > 0 ? (
          <div>
            <span style={{ display: "block", fontSize: 12, color: "var(--text-muted)", marginBottom: 6 }}>
              {t("wizard.review.issuance")} ({picked.length})
            </span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {picked.map((c) => (
                <span key={c.key} className="basics-chip" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <img src={chainIcon(c)} alt="" width={14} height={14} style={{ borderRadius: 999 }} />
                  {c.short}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="studio-checks">
          <Badge kind={w.supplyMode === SupplyMode.Fixed ? "ok" : "warn"}>
            {w.supplyMode === SupplyMode.Fixed ? t("wizard.review.fixed") : t("wizard.review.mintable")}
          </Badge>
          {evm ? (
            <Badge kind={w.lockMode === LockMode.Burn ? "ok" : "info"}>
              LP: {lockTxt}
            </Badge>
          ) : null}
          {evm && w.moduleTax && w.taxBps > 0 ? (
            <Badge kind="warn">
              {t("wizard.tokenomics.tax")} {(w.taxBps / 100).toFixed(1)}%
            </Badge>
          ) : (
            <Badge kind="ok">0% Tax</Badge>
          )}
        </div>
      </div>
    </aside>
  );
}

export function CreatePage() {
  const { t, i18n } = useTranslation();
  const locale = sdkLocale(i18n.language);
  const w = useWizard();
  const { address, isConnected } = useAccount();
  const native = useNativeWallets();
  const [errors, setErrors] = useState<LaunchError[]>([]);

  const panel = useMemo(() => {
    switch (w.step) {
      case LaunchStep.Wallet:
        return <StepWallet />;
      case LaunchStep.Basics:
        return <StepBasics />;
      case LaunchStep.Tokenomics:
        return <StepTokenomics />;
      case LaunchStep.Chains:
        return <StepChains />;
      case LaunchStep.Liquidity:
        return <StepLiquidity />;
      case LaunchStep.Omnichain:
        return <StepOmnichain />;
      case LaunchStep.Review:
        return <StepReview />;
      case LaunchStep.Execute:
        return <StepExecute />;
      default:
        return <StepSuccess />;
    }
  }, [w.step]);

  function validateCurrent(): LaunchError[] {
    if (w.step === LaunchStep.Wallet) {
      if (!isConnected && !native.nearAccount && !native.cardanoAddress && !native.solanaAddress) {
        return [{ code: ErrorCode.RecipientZero, args: [], severity: "user", retryable: false }];
      }
      return [];
    }
    if (w.step === LaunchStep.Basics) {
      let supply = 0n;
      try {
        supply = parseUnits(w.totalSupply || "0", w.decimals);
      } catch {
        supply = 0n;
      }
      if (hasEvm(w.chains)) {
        return validateBasics({ name: w.name, symbol: w.symbol, decimals: w.decimals, totalSupply: supply }, locale);
      }
      return [...validateName(w.name, locale), ...validateSymbol(w.symbol, locale), ...validateSupply(supply, locale)];
    }
    if (w.step === LaunchStep.Chains) {
      if (!w.chains.length) {
        return [{ code: ErrorCode.InvalidChainKey, args: [0], severity: "user", retryable: false, message: t("wizard.chains.needOne") }];
      }
      const list = w.chains.flatMap((c) => validateChainEnabled(c, locale));
      const needsEvm = w.chains.some((c) => CHAINS[c as keyof typeof CHAINS]?.evm);
      if (needsEvm && !isConnected) {
        list.push({ code: ErrorCode.RecipientZero, args: [], severity: "user", retryable: false });
      }
      const picked = w.chains.map((k) => CHAINS[k as keyof typeof CHAINS]);
      if (picked.some((c) => c?.vm === "near") && !native.nearAccount) {
        list.push({ code: ErrorCode.RecipientZero, args: [], severity: "user", retryable: false });
      }
      if (picked.some((c) => c?.vm === "cardano") && !native.cardanoAddress) {
        list.push({ code: ErrorCode.RecipientZero, args: [], severity: "user", retryable: false });
      }
      if (picked.some((c) => c?.vm === "solana") && !native.solanaAddress) {
        list.push({ code: ErrorCode.RecipientZero, args: [], severity: "user", retryable: false });
      }
      return list;
    }
    if (w.step === LaunchStep.Liquidity) {
      if (!hasEvm(w.chains)) return [];
      let tokenAmt = 0n;
      let nativeAmt = 0n;
      try {
        tokenAmt = parseUnits(lpTokenAmount(w.totalSupply, w.lpBps), w.decimals);
        nativeAmt = parseUnits(w.lpNativeAmount || "0", 18);
      } catch {
        tokenAmt = 0n;
      }
      return [...validateLpAmounts(tokenAmt, nativeAmt, locale), ...validateLock(w.lockMode, w.lockDuration, locale)];
    }
    return [];
  }

  function next() {
    const list = validateCurrent();
    setErrors(list);
    if (list.length) return;
    if (w.step !== LaunchStep.Success) w.set({ step: nextFlowStep(w.step) });
  }

  const idx = flowIndex(w.step);

  useEffect(() => {
    document.querySelector(".me-chips-steps .me-chip-on")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [idx]);

  const showPreview = w.step !== LaunchStep.Wallet && w.step !== LaunchStep.Success;

  return (
    <section className="workspace">
      <div className="workspace-head">
        <div>
          <p className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-text-muted">{t("wizard.kicker")}</p>
          <h1>{t("nav.create")}</h1>
          <p className="mt-1 text-[15px] text-text-sub">{t("wizard.hint")}</p>
        </div>
        {w.name || w.symbol ? (
          <Button type="button" variant="ghost" onClick={() => w.reset()}>
            {t("settings.resetBtn")}
          </Button>
        ) : null}
      </div>
      <div className="workspace-scroll">
        <div className="me-desk">
          <div className="me-chips me-chips-steps" role="tablist" aria-label="wizard">
            {STEP_FLOW.filter((id) => id !== LaunchStep.Success).map((id) => {
              const i = flowIndex(id);
              const on = i === idx;
              const done = i < idx;
              return (
                <button
                  key={id}
                  type="button"
                  className={`me-chip ${on ? "me-chip-on" : ""}`}
                  disabled={i > idx}
                  onClick={() => {
                    if (i <= idx) w.set({ step: id });
                  }}
                >
                  {done ? "✓ " : `${i + 1}. `}
                  {t(`wizard.steps.${id}`)}
                </button>
              );
            })}
          </div>

          {w.step === LaunchStep.Wallet ? (
            panel
          ) : w.step === LaunchStep.Success ? (
            <section className="me-card">{panel}</section>
          ) : showPreview ? (
            <div className="studio-layout">
              <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
                <section className="me-card">
                  <div className="me-card-body">{panel}</div>
                </section>
                {errors.length ? (
                  <div className="me-errors">
                    <b>{t("wizard.errors")}</b>
                    <ul>
                      {errors.map((e) => (
                        <li key={e.code}>{e.message ?? e.code}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
              <StudioPreviewCard />
            </div>
          ) : null}

          {!showPreview && errors.length ? (
            <div className="me-errors">
              <b>{t("wizard.errors")}</b>
              <ul>
                {errors.map((e) => (
                  <li key={e.code}>{e.message ?? e.code}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
      {w.step < LaunchStep.Success ? (
        <div className="workspace-actions">
          {w.step === LaunchStep.Wallet ? (
            <div className="wallet-action-status">
              <span className={isConnected ? "on" : ""}>EVM</span>
              <span className={native.nearAccount ? "on" : ""}>NEAR</span>
              <span className={native.cardanoAddress ? "on" : ""}>ADA</span>
              <span className={native.solanaAddress ? "on" : ""}>SOL</span>
            </div>
          ) : null}
          {w.step !== LaunchStep.Wallet ? (
            <Button variant="ghost" type="button" onClick={() => w.set({ step: prevFlowStep(w.step) })}>
              {t("wizard.back")}
            </Button>
          ) : null}
          {w.step < LaunchStep.Execute ? (
            <Button
              variant="grad"
              type="button"
              onClick={next}
              disabled={w.step === LaunchStep.Wallet && !address && !native.nearAccount && !native.cardanoAddress && !native.solanaAddress}
            >
              {t("wizard.next")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
