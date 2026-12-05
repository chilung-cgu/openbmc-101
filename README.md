# OpenBMC 101 — 互動式跨儲存庫架構實驗室

以 Linux Foundation 上游 [openbmc/openbmc](https://github.com/openbmc/openbmc)（`meta-phosphor` 與 `meta-aspeed`）為依據打造的純靜態前端互動式教學網站，涵蓋 OpenBMC 15 個核心上游儲存庫、8 個章節、28 堂課。

線上網站（GitHub Pages）：`https://chilung-cgu.github.io/openbmc-101/`

## 核心功能

- **6 款互動模擬工作台**：Yocto Layer 組裝與 U-Boot `bootside` 切換、D-Bus / ObjectMapper / EntityManager Probe 探測、即時 PID 熱負載示波器、systemd `obmc-*@.target` 狀態機動畫、Redfish / PLDM / MCTP / IPMI 協定追蹤、以及雙映像韌體更新模擬器。
- **跨 Repo 互動拓撲圖**：基於 `@xyflow/react` 與 `elkjs` 的四層架構（對外介面 → Daemon → D-Bus 中樞 → BSP）無碰撞正交走廊佈局，支援縮放與上下游路徑高亮。
- **雙向聯動虛擬 BMC Shell 沙盒**：純前端白名單直譯器，支援 `obmcutil`、`busctl`、`mapper`、`fw_printenv` / `fw_setenv`、`mctp link`、`pldmtool`、`systemctl` 與 `journalctl`，與儀表盤即時同步。
- **8 章故障注入除錯關卡**：每章均配備獨立排障任務與根因復盤（Postmortem）。

## 本機開發與建置

```bash
npm install
npm run dev          # 本機開發伺服器 (127.0.0.1:5173)
npx tsc --noEmit     # TypeScript 型別檢查
npm test -- --run    # 執行全部單元、整合與 28 課圖形零碰撞測試
npm run build        # 建置 dist/
npm run build:single # 打包含嚴格 CSP SHA-256 的離線單檔 dist-single/index.html
npm run preview      # 本機預覽 dist/ (127.0.0.1:4173)
```

## 部署至 GitHub Pages

本專案已內建 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)。推送至 `main` 分支後，GitHub Actions 會自動執行測試並將 `dist/`（以 `VITE_BASE_PATH=/openbmc-101/` 建置）部署至 GitHub Pages（需在 Repository `Settings → Pages` 將 Source 設為 **GitHub Actions**）。
