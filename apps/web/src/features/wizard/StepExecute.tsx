import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isAddress, keccak256, parseEther, parseUnits, stringToBytes, zeroAddress, type Address } from "viem";
import { useAccount, useConfig, useSwitchChain } from "wagmi";
import { getPublicClient, getWalletClient } from "wagmi/actions";
import {
  ErrorCode,
  LaunchStep,
  OwnershipAction,
  decodeLaunchError,
  isConfigured,
  liquidityManagerAbi,
  tokenFactoryAbi,
  yskOftAbi,
  planPeerCalls,
  CHAINS,
  validateLaunchDraft,
  validateLock,
  validateLpAmounts,
  type ChainDefinition,
  type LaunchContracts,
  type LaunchError,
} from "@ysk-mint/sdk";
import { lpTokenAmount } from "./presets.ts";
import { packFlags } from "./flags.ts";
import { Button } from "../../shared/ui/Button.tsx";
import { sdkLocale } from "../../lib/locale.ts";
import { useWizard } from "./store.ts";
import { chainIcon } from "../../lib/chainIcon.ts";
import { canWalletDeploy, ensureStack, needsMockRouter, resolvedContracts } from "../../lib/launchStack.ts";
import { shortAddr } from "../../lib/lendFormat.ts";
import {
  blockedEvm,
  deployableEvm,
  homeEvm,
  issuanceGroups,
  selectedEvm,
} from "../../lib/launchTargets.ts";

const ZERO_PEER = `0x${"00".repeat(32)}` as const;

export function StepExecute() {
  const { t, i18n } = useTranslation();
  const locale = sdkLocale(i18n.language);
  const w = useWizard();
  const { address } = useAccount();
  const config = useConfig();
  const { switchChainAsync } = useSwitchChain();
  const [busy, setBusy] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<number | null>(null);
  const [errors, setErrors] = useState<LaunchError[]>([]);

  const selected = new Set(w.chains);
  const groups = issuanceGroups()
    .map((g) => ({
      vm: g.vm,
      main: g.main.filter((c) => selected.has(c.key)),
      test: g.test.filter((c) => selected.has(c.key)),
    }))
    .filter((g) => g.main.length || g.test.length);
  const evmTargets = selectedEvm(w.chains).filter((c) => isConfigured(resolvedContracts(c)) || canWalletDeploy(c));
  const toDeploy = deployableEvm(w.chains);
  const blocked = blockedEvm(w.chains);
  const home = homeEvm(w.chains);
  const canRun = Boolean(address && evmTargets.length);
  const nativeCount = groups.filter((g) => g.vm !== "evm").reduce((n, g) => n + g.main.length + g.test.length, 0);
  const useMockLp = toDeploy.some((c) => needsMockRouter(c));

  function evmStatus(c: ChainDefinition) {
    if (w.perChain[c.key]?.token) return `✓ ${shortAddr(w.perChain[c.key]!.token!)}`;
    if (isConfigured(resolvedContracts(c))) return t("wizard.execute.ready");
    if (canWalletDeploy(c)) return t("wizard.execute.willDeploy");
    return t("wizard.execute.mainnetZero");
  }

  async function run() {
    if (!address || !home || evmTargets.length === 0) {
      setErrors([{ code: ErrorCode.RecipientZero, args: [], severity: "user", retryable: false }]);
      return;
    }
    const supply = parseUnits(w.totalSupply || "0", w.decimals);
    const tokenLp = parseUnits(lpTokenAmount(w.totalSupply, w.lpBps), w.decimals);
    const nativeLp = parseEther(w.lpNativeAmount || "0");
    const flags = packFlags(w);
    const collected = [
      ...validateLaunchDraft(
        {
          name: w.name,
          symbol: w.symbol,
          decimals: w.decimals,
          totalSupply: supply,
          supplyMode: w.supplyMode,
          moduleFlags: flags,
          owner: address,
          chains: w.chains,
        },
        locale,
      ),
      ...validateLock(w.lockMode, w.lockDuration, locale),
      ...validateLpAmounts(tokenLp, nativeLp, locale),
    ];
    if (collected.length) {
      setErrors(collected);
      return;
    }
    setErrors([]);
    const stamp = Date.now();
    const perChain: Record<number, { token?: `0x${string}`; tx?: `0x${string}` }> = { ...w.perChain };
    let lastCreate: `0x${string}` | undefined = w.createTx;
    let lastLp: `0x${string}` | undefined = w.lpTx;
    let lockId: string | undefined = w.lockId;
    let lpTokenAddr: `0x${string}` | undefined = w.lpToken;
    let homeToken: `0x${string}` | undefined = w.tokenAddress;
    const ordered = [home, ...evmTargets.filter((c) => c.key !== home.key)];

    try {
      for (const chain of ordered) {
        setActiveKey(chain.key);
        await switchChainAsync({ chainId: chain.chainId });
        const publicClient = getPublicClient(config, { chainId: chain.chainId });
        const wallet = await getWalletClient(config, { chainId: chain.chainId });
        if (!publicClient || !wallet) continue;
        if (canWalletDeploy(chain) && !isConfigured(resolvedContracts(chain))) setBusy("deploying");
        const contracts = await ensureStack({ chain, publicClient, wallet, account: address });
        const isHome = chain.key === home.key;

        // Resumable checkpoint: check if token already deployed on this chain in current draft
        let currentToken = perChain[chain.key]?.token;
        if (currentToken) {
          const existingCode = await publicClient.getCode({ address: currentToken }).catch(() => undefined);
          if (!existingCode || existingCode === "0x") currentToken = undefined;
        }

        if (!currentToken) {
          const created = await deployOFT({
            chain,
            contracts,
            amount: isHome ? supply : 0n,
            stamp,
          });
          currentToken = created.token;
          perChain[chain.key] = { token: created.token, tx: created.createHash };
          lastCreate = created.createHash;
        }

        if (isHome) {
          homeToken = currentToken;
          if (!lastLp) {
            const lp = await lockLp({ chain, contracts, token: currentToken, tokenLp, nativeLp });
            lastLp = lp.lpHash;
            lockId = lp.lockId;
            lpTokenAddr = lp.lpToken;
          }
          // Configure initial Tax & Limits AFTER LP is seeded so LP provisioning never hits limits
          if (w.moduleTax && w.taxBps > 0) {
            if (lpTokenAddr && lpTokenAddr !== zeroAddress) {
              await publicClient
                .simulateContract({
                  account: address,
                  address: currentToken,
                  abi: yskOftAbi,
                  functionName: "setDexPair",
                  args: [lpTokenAddr, true],
                })
                .then(async () => {
                  const h = await wallet.writeContract({
                    address: currentToken!,
                    abi: yskOftAbi,
                    functionName: "setDexPair",
                    args: [lpTokenAddr!, true],
                  });
                  await publicClient.waitForTransactionReceipt({ hash: h });
                })
                .catch(() => undefined);
            }
            const halfBps = Math.floor(w.taxBps);
            const h = await wallet.writeContract({
              address: currentToken,
              abi: yskOftAbi,
              functionName: "setTax",
              args: [halfBps, halfBps, address],
            });
            await publicClient.waitForTransactionReceipt({ hash: h });
          }
          if (w.moduleMaxTx && w.maxWalletBps > 0) {
            const maxWal = (supply * BigInt(w.maxWalletBps)) / 10_000n;
            const maxTx = maxWal / 2n > 0n ? maxWal / 2n : maxWal;
            const h = await wallet.writeContract({
              address: currentToken,
              abi: yskOftAbi,
              functionName: "setLimits",
              args: [maxTx, maxWal],
            });
            await publicClient.waitForTransactionReceipt({ hash: h });
          }
        }
        w.set({ perChain, createTx: lastCreate, tokenAddress: homeToken, lpTx: lastLp, lockId, lpToken: lpTokenAddr });
      }

      const deployed = Object.entries(perChain)
        .filter(([, v]) => v.token)
        .map(([key, v]) => ({ chainKey: Number(key), address: v.token as `0x${string}` }));
      const peerCalls = planPeerCalls(deployed);
      for (const call of peerCalls) {
        const chain = CHAINS[call.fromChainKey as keyof typeof CHAINS];
        if (!chain?.evm) continue;
        setActiveKey(chain.key);
        setBusy("sending");
        await switchChainAsync({ chainId: chain.chainId });
        const publicClient = getPublicClient(config, { chainId: chain.chainId });
        const wallet = await getWalletClient(config, { chainId: chain.chainId });
        if (!publicClient || !wallet) continue;
        // Skip if peer was already set in a previous attempt
        const existingPeer = await publicClient
          .readContract({
            address: call.from,
            abi: yskOftAbi,
            functionName: "peers",
            args: [call.dstEid],
          })
          .catch(() => ZERO_PEER);
        if (existingPeer && existingPeer !== ZERO_PEER) continue;

        await publicClient.simulateContract({
          account: address,
          address: call.from,
          abi: yskOftAbi,
          functionName: "setPeer",
          args: [call.dstEid, call.peer],
        });
        const peerHash = await wallet.writeContract({
          address: call.from,
          abi: yskOftAbi,
          functionName: "setPeer",
          args: [call.dstEid, call.peer],
        });
        await publicClient.waitForTransactionReceipt({ hash: peerHash });
      }

      // Optional final Ownership Action on Home chain (if contract supports v2 ownership methods)
      if (homeToken && w.ownershipAction !== OwnershipAction.Keep) {
        await switchChainAsync({ chainId: home.chainId });
        const publicClient = getPublicClient(config, { chainId: home.chainId });
        const wallet = await getWalletClient(config, { chainId: home.chainId });
        if (publicClient && wallet) {
          if (w.ownershipAction === OwnershipAction.Renounce) {
            await publicClient
              .simulateContract({
                account: address,
                address: homeToken,
                abi: yskOftAbi,
                functionName: "renounceOwnership",
              })
              .then(async () => {
                const h = await wallet.writeContract({
                  address: homeToken!,
                  abi: yskOftAbi,
                  functionName: "renounceOwnership",
                });
                await publicClient.waitForTransactionReceipt({ hash: h });
              })
              .catch(() => undefined);
          } else if (isAddress(w.ownershipTarget.trim(), { strict: false })) {
            const target = w.ownershipTarget.trim() as Address;
            await publicClient
              .simulateContract({
                account: address,
                address: homeToken,
                abi: yskOftAbi,
                functionName: "transferOwnership",
                args: [target],
              })
              .then(async () => {
                const h = await wallet.writeContract({
                  address: homeToken!,
                  abi: yskOftAbi,
                  functionName: "transferOwnership",
                  args: [target],
                });
                await publicClient.waitForTransactionReceipt({ hash: h });
              })
              .catch(() => undefined);
          }
        }
      }

      w.set({ step: LaunchStep.Success, perChain, createTx: lastCreate, tokenAddress: homeToken, lpTx: lastLp, lockId, lpToken: lpTokenAddr });
    } catch (e) {
      const err = e as { data?: `0x${string}`; cause?: { data?: `0x${string}` }; shortMessage?: string; message?: string };
      const data = err.data ?? err.cause?.data;
      if (data && data !== "0x") {
        setErrors([decodeLaunchError(data, locale)]);
      } else {
        const msg = (err.shortMessage || err.message || String(e)).slice(0, 280);
        setErrors([{ code: ErrorCode.Unknown, args: [], severity: "user", retryable: true, message: msg }]);
      }
    } finally {
      setBusy(null);
      setActiveKey(null);
    }
  }

  async function deployOFT({
    chain,
    contracts,
    amount,
    stamp,
  }: {
    chain: ChainDefinition;
    contracts: LaunchContracts;
    amount: bigint;
    stamp: number;
  }) {
    if (!address) throw new Error("no account");
    setBusy("sending");
    await switchChainAsync({ chainId: chain.chainId });
    const publicClient = getPublicClient(config, { chainId: chain.chainId });
    const wallet = await getWalletClient(config, { chainId: chain.chainId });
    if (!publicClient || !wallet) throw new Error("missing client");
    const salt = keccak256(stringToBytes(`${address}:${w.symbol}:${chain.chainId}:${stamp}`));
    const params = {
      name: w.name,
      symbol: w.symbol,
      decimals: w.decimals,
      totalSupply: amount,
      owner: address,
      supplyMode: w.supplyMode,
      moduleFlags: packFlags(w),
    } as const;
    setBusy("simulating");
    await publicClient.simulateContract({
      account: address,
      address: contracts.factory,
      abi: tokenFactoryAbi,
      functionName: "createToken",
      args: [params, salt],
    });
    setBusy("sending");
    const createHash = await wallet.writeContract({
      address: contracts.factory,
      abi: tokenFactoryAbi,
      functionName: "createToken",
      args: [params, salt],
    });
    const createReceipt = await publicClient.waitForTransactionReceipt({ hash: createHash });
    const launchLog = createReceipt.logs.find((l) => l.address.toLowerCase() === contracts.factory.toLowerCase());
    const token = launchLog?.topics[1] ? (`0x${launchLog.topics[1].slice(26)}` as `0x${string}`) : undefined;
    if (!token || token === zeroAddress) throw new Error("missing token");
    return { token, createHash };
  }

  async function lockLp({
    chain,
    contracts,
    token,
    tokenLp,
    nativeLp,
  }: {
    chain: ChainDefinition;
    contracts: LaunchContracts;
    token: `0x${string}`;
    tokenLp: bigint;
    nativeLp: bigint;
  }) {
    if (!address) throw new Error("no account");
    const publicClient = getPublicClient(config, { chainId: chain.chainId });
    const wallet = await getWalletClient(config, { chainId: chain.chainId });
    if (!publicClient || !wallet) throw new Error("missing client");
    setBusy("simulating");
    await publicClient.simulateContract({
      account: address,
      address: token,
      abi: yskOftAbi,
      functionName: "approve",
      args: [contracts.manager, tokenLp],
    });
    setBusy("sending");
    const approveHash = await wallet.writeContract({
      address: token,
      abi: yskOftAbi,
      functionName: "approve",
      args: [contracts.manager, tokenLp],
    });
    await publicClient.waitForTransactionReceipt({ hash: approveHash });
    setBusy("simulating");
    await publicClient.simulateContract({
      account: address,
      address: contracts.manager,
      abi: liquidityManagerAbi,
      functionName: "addAndLock",
      args: [token, contracts.v2Router, tokenLp, 0n, 0n, w.lockMode, BigInt(w.lockDuration)],
      value: nativeLp,
    });
    setBusy("sending");
    const lpHash = await wallet.writeContract({
      address: contracts.manager,
      abi: liquidityManagerAbi,
      functionName: "addAndLock",
      args: [token, contracts.v2Router, tokenLp, 0n, 0n, w.lockMode, BigInt(w.lockDuration)],
      value: nativeLp,
    });
    const lpReceipt = await publicClient.waitForTransactionReceipt({ hash: lpHash });
    const launched = lpReceipt.logs.find((l) => l.address.toLowerCase() === contracts.manager.toLowerCase());
    const lockId = launched?.data ? BigInt(launched.data.slice(0, 66)).toString() : undefined;
    const lpToken = launched?.topics[2] ? (`0x${launched.topics[2].slice(26)}` as `0x${string}`) : undefined;
    return { lpHash, lockId, lpToken };
  }

  return (
    <div className="review-desk">
      <header className="oft-head">
        <p className="oft-lede">
          {home ? t("wizard.execute.home", { name: home.name }) : t("wizard.execute.needEvm")}
        </p>
      </header>

      <div className="tx-stepper">
        {groups.flatMap((g) =>
          [...g.main, ...g.test].map((c, i) => {
            const done = Boolean(w.perChain[c.key]?.token);
            const active = activeKey === c.key;
            return (
              <div key={c.key} className={`tx-step-row ${done ? "is-done" : active ? "is-active" : ""}`}>
                <span className="tx-step-num">{done ? "✓" : i + 1}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <img src={chainIcon(c)} alt="" width={28} height={28} style={{ borderRadius: 8 }} />
                  <div style={{ minWidth: 0 }}>
                    <b style={{ display: "block", fontSize: 14 }}>{c.name}</b>
                    <span className="num" style={{ fontSize: 12, color: "var(--text-sub)" }}>
                      {c.evm
                        ? `${home && c.key === home.key ? t("wizard.execute.homeTag") : t("wizard.execute.spokeTag")} · ${evmStatus(c)}`
                        : t("wizard.execute.nativeSkip")}
                    </span>
                  </div>
                </div>
                {active && busy ? <i className="live-spin" /> : null}
              </div>
            );
          }),
        )}
      </div>

      <section className="chain-group">
        <p className="chain-group-title">{t("wizard.review.notes")}</p>
        <ul className="review-notes">
          {!address ? <li>{t("wizard.execute.needWallet")}</li> : null}
          {toDeploy.length ? <li>{t("wizard.execute.walletDeploy")}</li> : null}
          {blocked.length ? <li>{t("wizard.execute.blocked")}</li> : null}
          {nativeCount ? <li>{t("wizard.execute.nativeSkip")}</li> : null}
          {useMockLp ? <li>{t("wizard.execute.mockLp")}</li> : null}
        </ul>
      </section>

      {errors.length ? (
        <ul className="me-errors">
          {errors.map((err) => (
            <li key={err.code}>{err.message ?? err.code}</li>
          ))}
        </ul>
      ) : null}

      <Button type="button" variant="grad" disabled={Boolean(busy) || !canRun} onClick={() => void run()}>
        {busy === "deploying"
          ? t("wizard.execute.deploying")
          : busy === "simulating"
            ? t("wizard.execute.simulating")
            : busy === "sending"
              ? t("wizard.execute.sending")
              : toDeploy.length
                ? t("wizard.execute.deploySign")
                : t("wizard.execute.simulate")}
      </Button>
      {home && (w.createTx || w.lpTx) ? (
        <div className="xfer-acts">
          {w.createTx ? (
            <a className="me-pool-btn me-pool-btn-explore" href={`${home.explorer.replace(/\/$/, "")}/tx/${w.createTx}`} target="_blank" rel="noreferrer">
              {t("transfer.explorer")} {shortAddr(w.createTx)}
            </a>
          ) : null}
          {w.lpTx ? (
            <a className="me-pool-btn me-pool-btn-explore" href={`${home.explorer.replace(/\/$/, "")}/tx/${w.lpTx}`} target="_blank" rel="noreferrer">
              LP {shortAddr(w.lpTx)}
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
