# YSK Mint

YSK Mint is a browser app for on-chain markets, holdings, and token launch, with no YSK backend server, no custody of keys or assets, and signing in your own wallet.

Language: [中文](README.zh.md) · English

| | |
|---|---|
| **Company** | [YSK Limited](https://ysk.hk/) |
| **Website** | [https://ysk.hk/](https://ysk.hk/) |
| **Product** | [https://mint.ysk.hk](https://mint.ysk.hk) |
| **Contact** | [email@ysk.hk](mailto:email@ysk.hk) |
| **Version** | 1.5.0 |
| **License** | MIT |

Source: [github.com/yanshekki/ysk-mint](https://github.com/yanshekki/ysk-mint).

## Honesty

- Launch, lock, liquidity, and related contracts are **not audited**.
- There is **no application server**. Figures come from public chain nodes and third-party protocol endpoints. They can be delayed, incomplete, or wrong.
- Mainnet factory addresses in config remain **zero**. A LayerZero OFT burn/mint loop was proven on testnet on 2026-08-28. See [testnet-proof.md](./docs/testnet-proof.md).
- Bonding curve is **not enabled**. Solana is listed as **SPL native issuance**, not LayerZero OFT; the program address is empty. Platform fee defaults to **0**.
- Nothing here is investment, legal, or tax advice. See the [Disclaimer](https://mint.ysk.hk/disclaimer) and [Terms of Use](https://mint.ysk.hk/terms).

## Features

Full walkthrough: [Product guide](./docs/product.md).

- **Markets** — live DEX pools, KPI summary strip, USD quotes, and Depth USD (the pool’s dollar value). No wallet required to browse. Pair pages use a two-column chart-first terminal showing token symbols, `15m / 1H / 4H / 1D` candles aggregated from public pool OHLCV, `BEST` pool-depth badge, and live trades.
- **US stocks** — tokenized US stocks and ETFs as on-chain wrappers (not listed shares), on `/stocks`. Same DEX quotes and depth as Markets.
- **Lending** — supply and borrow APY from on-chain rates. Read-only; deposit or borrow on the protocol’s site.
- **Holdings** — look up public addresses (or jump via global `⌘K` / `/` search for tokens, contracts, ENS, `.sol`, `.skr`, `.near`, and `$handle`) or connect wallets via the multi-chain Wallet Hub drawer. Allocation bar splits wallet, staking, LP, and lending USD; dedicated NFT gallery and activity tabs. Quotes are DEX spots. NFTs are not priced and do not enter the USD total. Down Blockscout hosts fall back to public indexers.
- **Launch** — dual-column Launch Studio with live opening-price preview, resumable step checkpoints, guided OFT deploy, LP, lock, and post-launch Owner Console (`/token`) plus LP Lock Vault (`/locks` withdraw, extend, transfer) on supported EVM networks. You sign. Contracts are not audited.
- **Bridge** — send this product’s OFT between linked EVM networks with custom amount input, optional custom recipient address, and a 3-stage delivery tracker.
- **Settings** — theme (`Auto / Light / Dark` — Daylight Crisp & Obsidian Pro Dark), language, chains, RPC, connection limits, and address sets. Stored in this browser only.

## Support the project

If YSK Mint is useful, please send a **voluntary gift**. It is not a sale of tokens or services. It does not buy rights, support, or a refund. Transfers are irreversible. Send only the asset and network you intend. YSK Limited does not issue invoices for donations.

Donate in the app: [mint.ysk.hk/donate](https://mint.ysk.hk/donate)

| Network | Address |
|--|--|
| EVM (ETH / BNB / AVAX and other EVM) | `yanshekki.eth` |
| NEAR | `yanshekki.near` |
| ADA (Cardano) | `$yanshekki` |

Thank you. The app stays free to use, with no backend and no custody.

## Packages

- `apps/web` — Vite + React + TypeScript static SPA (markets, lending, holdings, launch, i18n)
- `packages/contracts` — Solidity 0.8.22, Foundry, OpenZeppelin 5.x (OFT, factory, LP manager, locker)
- [`@ysk-mint/sdk`](https://www.npmjs.com/package/@ysk-mint/sdk) — enums, errors, validation (mirrors Solidity)
- [`@ysk-mint/config`](https://www.npmjs.com/package/@ysk-mint/config) — chain registry and numeric bounds

```bash
npm install @ysk-mint/sdk
```

## Develop

```bash
pnpm install
pnpm test
pnpm --filter @ysk-mint/web dev
```

Foundry: `forge test -vv`

Web typecheck and i18n key check: `pnpm --filter @ysk-mint/web typecheck` and `pnpm --filter @ysk-mint/web i18n:check`. Market depth spot-check (live venue APIs): `pnpm --filter @ysk-mint/web verify:depth`. Holdings parity (native / paged tokens / stake vs public APIs): `pnpm --filter @ysk-mint/web verify:holdings`. Tokenized US-equity classifier: `pnpm --filter @ysk-mint/web verify:equity`.

A production web build may set `VITE_GA_MEASUREMENT_ID` (or `GA_MEASUREMENT_ID`) to inject a site-specific tag. Do not commit a live id. The default build has no analytics tag.

## Docs

- [Product guide](./docs/product.md)
- [Architecture](./docs/architecture.md)
- [Error codes](./docs/errors.md)
- [Phases](./docs/phases.md)
- [Security checklist](./docs/security-checklist.md)
- [Testnet OFT proof](./docs/testnet-proof.md)
- [Audit prep](./docs/audit-prep.md)
- [Product intent](./docs/blueprint.md)

---

[YSK Limited](https://ysk.hk/) · [https://ysk.hk/](https://ysk.hk/) · [email@ysk.hk](mailto:email@ysk.hk)

Copyright © 2026 YSK Limited.
