# YSK Mint

YSK Mint 是用於鏈上市場、持倉與發幣的瀏覽器應用，並無 YSK 後端伺服器，亦不託管私鑰或資產，由你在自有錢包簽署。

Language: [English](README.md) · 中文

| | |
|---|---|
| **公司** | [YSK Limited](https://ysk.hk/) |
| **網站** | [https://ysk.hk/](https://ysk.hk/) |
| **產品** | [https://mint.ysk.hk](https://mint.ysk.hk) |
| **聯絡** | [email@ysk.hk](mailto:email@ysk.hk) |
| **版本** | 1.5.0 |
| **授權** | MIT |

原始碼：[github.com/yanshekki/ysk-mint](https://github.com/yanshekki/ysk-mint)。

## 誠實說明

- 發幣、鎖倉、流動性及相關合約**未經審計**。
- **沒有應用伺服器**。數字取自公開鏈上節點及第三方協議端點，可能延遲、不全或錯誤。
- 配置中的主網 factory 地址仍為 **零**。LayerZero OFT 銷毀／增發迴路已於 2026-08-28 在測試網證明。見 [testnet-proof.zh.md](./docs/testnet-proof.zh.md)。
- Bonding curve **未開放**。Solana 以 **SPL 獨立發行** 列入，並非 LayerZero OFT；program 地址仍空。平台費預設為 **0**。
- 本站並非投資、法律或稅務意見。請閱讀[免責聲明](https://mint.ysk.hk/disclaimer)及[使用條款](https://mint.ysk.hk/terms)。

## 功能

完整說明見[產品說明](./docs/product.zh.md)。

- **市場** — 去中心化交易所流動池、概況指標卡、美元報價與「深度 USD」（池內美金總值）。無須連接錢包即可瀏覽。交易對頁採用雙欄「圖表置頂」終端佈局，顯示代幣代號、由公開池 OHLCV 聚合的 `15m / 1H / 4H / 1D` K 線圖、`BEST` 最深流動池標記與即時成交。
- **美股** — 代幣化美股及美股 ETF 的鏈上包裝（並非上市股票），見 `/stocks`。報價與深度與市場相同。
- **借貸** — 供應及借出年利率取自鏈上。本頁只供查閱；存入或借出請到協議網站。
- **持倉** — 查閱公開地址（支援全局 `⌘K`／`/` 搜尋代幣、合約、ENS、`.sol`、`.skr`、`.near` 及 `$handle` 一鍵檢視）或透過側滑式多鏈錢包抽屜連接錢包。頂部顯示現貨、質押、流動倉與借貸資產比例條，並設獨立 NFT 畫廊及活動分頁。報價為去中心化交易所即時價。NFT 不估價，亦不計入美元總值。Blockscout 失效時改走公開索引。
- **發幣** — 雙欄發幣工作台（附即時開盤價預覽及斷點續簽進度軸），在已支援的 EVM 網絡引導部署 OFT、加入流動性並鎖定，並於 `/token` 提供擁有人管理台及於 `/locks` 提供鎖倉提領／延鎖／轉移金庫。由你簽署。合約未經審計。
- **跨鏈** — 將本產品的 OFT 發送到已連結的 EVM 網絡，支援自訂金額輸入、自訂收款地址及三段式到帳進度追蹤。
- **設定** — 外觀主題（跟隨系統／日間淺色／深色終端）、語言、鏈、RPC、連線上限及地址組。僅存於本瀏覽器。

## 捐助

若 YSK Mint 對你有幫助，歡迎送出**自願饋贈**。此不構成代幣或服務的買賣，亦不賦予任何權利、支援或退款。轉帳不可逆轉。請只發送你擬轉出的資產及網絡。YSK Limited 不會就捐助開立發票。

於應用內捐助：[mint.ysk.hk/donate](https://mint.ysk.hk/donate)

| 網絡 | 地址 |
|--|--|
| EVM（ETH／BNB／AVAX 及其他 EVM） | `yanshekki.eth` |
| NEAR | `yanshekki.near` |
| ADA（Cardano） | `$yanshekki` |

謝謝。本應用維持免費使用，無後端、不託管。

## 套件

- `apps/web` — Vite + React + TypeScript 靜態 SPA（市場、借貸、持倉、發幣、多語）
- `packages/contracts` — Solidity 0.8.22、Foundry、OpenZeppelin 5.x（OFT、factory、LP 管理、鎖倉）
- [`@ysk-mint/sdk`](https://www.npmjs.com/package/@ysk-mint/sdk) — 列舉、錯誤、校驗（與 Solidity 鏡像）
- [`@ysk-mint/config`](https://www.npmjs.com/package/@ysk-mint/config) — 鏈註冊與數值上限

```bash
npm install @ysk-mint/sdk
```

## 開發

```bash
pnpm install
pnpm test
pnpm --filter @ysk-mint/web dev
```

Foundry：`forge test -vv`

前端型別檢查及語言鍵核對：`pnpm --filter @ysk-mint/web typecheck` 及 `pnpm --filter @ysk-mint/web i18n:check`。市場深度抽樣（即時場地 API）：`pnpm --filter @ysk-mint/web verify:depth`。持倉對齊（native／分頁代幣／質押對照公開 API）：`pnpm --filter @ysk-mint/web verify:holdings`。代幣化美股分類：`pnpm --filter @ysk-mint/web verify:equity`。

正式網頁建置可設定 `VITE_GA_MEASUREMENT_ID`（或 `GA_MEASUREMENT_ID`），以注入該站專用標籤。不要把即時編號寫入倉庫。預設建置不含分析標籤。

## 文件

- [產品說明](./docs/product.zh.md)
- [架構](./docs/architecture.zh.md)
- [錯誤碼](./docs/errors.zh.md)
- [階段](./docs/phases.zh.md)
- [安全清單](./docs/security-checklist.zh.md)
- [測試網 OFT 證明](./docs/testnet-proof.zh.md)
- [審計準備](./docs/audit-prep.zh.md)
- [產品意圖](./docs/blueprint.zh.md)

---

[YSK Limited](https://ysk.hk/) · [https://ysk.hk/](https://ysk.hk/) · [email@ysk.hk](mailto:email@ysk.hk)

Copyright © 2026 YSK Limited.
