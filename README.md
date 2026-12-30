<img src="docs/banner.svg" alt="ego-gemini · ego lite × Google Gemini Decision 2" width="100%" />

# ego-gemini

[![skills.sh](https://skills.sh/b/chunlik/ego-gemini)](https://skills.sh/chunlik/ego-gemini)
[![release](https://img.shields.io/github/v/release/chunlik/ego-gemini)](https://github.com/chunlik/ego-gemini/releases)
[![license](https://img.shields.io/github/license/chunlik/ego-gemini)](LICENSE)

`ego-gemini` 是給 [ego lite](https://lite.ego.app/)（`ego-browser`）使用的開源 agent skill。它把多步瀏覽器操作（填表、選篩選器、開選單、依名稱找列／卡片／連結等）交給 Google **`gemini-decision-2` Decisions API**：每一步只呼叫一次 Google 官方 REST API，選出操作與目標，再由 ego 執行。讀取、擷取、截圖、登入與自由文字仍由原本的 ego-browser 工具處理。

- 直連 Google Gemini Decisions API，支援 Google AI Studio 提供的 API 金鑰與免費額度（實際模型、額度與計費依 Google 官方為準）。
- 不經過 TypeSafe、ZenMux 或任何第三方聚合平台。
- 不新增 runtime 外部依賴，直接使用 Node 內建 `fetch`。

## 運作方式

ego 執行，Google Gemini Decision 2 決策。每一步：

1. 透過 ego-browser 取得頁面 snapshot。
2. 將可互動元素編號：a11y refs（`@N`）加上 DOM 偵測到的 `dN` 元素。
3. 直接呼叫 `POST https://generativelanguage.googleapis.com/v1beta/decisions`，帶上 `model: "gemini-decision-2"` 與 `x-goog-api-key`。
4. 以一次決策同時選出操作與目標，再由 ego 點擊、填入或選取。

```text
@2  textbox   "Customer name"
@5  button    "Apply filters"
d1  div       "member card G18655"
```

`dN` 偵測會補上 snapshot 常漏掉的 `div` 卡片、`cursor:pointer` 元件、iframe 與 shadow content。`done` 只是模型的主張，呼叫端傳入的 `verify` 才是成功依據。

## 致謝與來源（Credits / Upstream）

- 本專案 fork 自 [ZephyrDeng/ego-jev](https://github.com/ZephyrDeng/ego-jev)（作者 [ZephyrDeng](https://github.com/ZephyrDeng)）。我們保留了原本的 `ego(lite)` 瀏覽器控制迴圈、`dN` 元件偵測與安全升級（escalation）架構，並改裝為直連 Google Gemini Decision 2 的版本。
- 原專案也向以下上游致謝，本 fork 一併保留：
  - [browser-use/jev-ultrafast](https://github.com/browser-use/jev-ultrafast) — 這個逐步決策迴圈概念的上游專案。
  - [ego lite](https://lite.ego.app/)（Citro Labs）— 本 skill 驅動的瀏覽器與 `ego-browser` 工具。
- 原始 MIT 授權與 ZephyrDeng 的版權聲明完整保留在 [LICENSE](LICENSE)，衍生修改與致謝另見 [NOTICE](NOTICE)。

## 與上游 ego-jev 的主要差異

| 項目 | 本 fork `ego-gemini` |
| --- | --- |
| 決策後端 | 直接呼叫 Google REST API（`gemini-decision-2`），不經第三方聚合平台。 |
| 依賴 | 使用 Node 內建 `fetch`，零新增外部依賴。 |
| 選項上限 | 選擇題超過 255 個選項時，優先保留視窗內候選，再保留高優先順序選項，並保留 `none` / `page` / `unlabeled` fallback。 |
| `noul` 邊界 | 相容完整閉區間 `[0, 1]`，包含精確的 `0` 與 `1`，不產生 NaN 或邊界錯誤。 |
|截圖／Box locate | 直連 API 沒有 Box 座標定位格式；`screenshot: true` 會安全降級為 `escalate`，交由呼叫端 AI 用原生 ego-browser 工具處理。 |
| Windows 設定檔 | 以 `os.homedir()` 與 `path.join()` 組合路徑，完整支援 Windows 路徑、UTF-8 BOM、CRLF、註解、引號與 `export GEMINI_API_KEY=...`。 |
| 金鑰相容性 | 主要讀取 `GEMINI_API_KEY` 與 `.config/ego-gemini/secrets.env`；舊 `.config/ego-jev/secrets.env` 只保留為相容 fallback。 |

## 快速安裝與設定

### 1. 前置需求

- 已安裝並完成 [ego lite](https://lite.ego.app/) 的初始設定（提供 `ego-browser` 指令與 `ego-browser` skill）。
- 一組 Google AI Studio 的 Gemini API 金鑰。可在 [Google AI Studio API keys](https://aistudio.google.com/app/apikey) 建立；請勿把金鑰提交到版本控制或貼到聊天中。

### 2. 安裝 skill

擇一使用：

```bash
# 使用 skills CLI
npx skills add chunlik/ego-gemini
```

```bash
# 使用 GitHub CLI
gh skill install chunlik/ego-gemini
```

```bash
# 使用 skillshare（先安裝到全域來源，再同步到各 agent target）
skillshare install chunlik/ego-gemini -g
skillshare sync -g
```

### 3. 設定 `GEMINI_API_KEY`

建議把金鑰放在使用者家目錄的 `.config/ego-gemini/secrets.env`。檔案只會被解析成簡單指派，不會被執行或 source。

**Windows PowerShell**

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.config\ego-gemini" | Out-Null
@'
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
'@ | Set-Content -Encoding UTF8 "$env:USERPROFILE\.config\ego-gemini\secrets.env"
```

**macOS / Linux**

```bash
mkdir -p ~/.config/ego-gemini
cat > ~/.config/ego-gemini/secrets.env <<'EOF'
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
EOF
chmod 600 ~/.config/ego-gemini/secrets.env
```

也可以改用系統環境變數 `GEMINI_API_KEY`。金鑰查找順序（在實際執行請求的 `ego-browser nodejs` runtime 中檢查）：

1. 明確傳入的 `opts.apiKey`
2. 環境變數 `process.env.GEMINI_API_KEY`
3. `<home>/.config/ego-gemini/secrets.env`
4. `<home>/.config/ego-jev/secrets.env`（僅相容上游舊設定）

兩個檔案都支援 UTF-8 BOM、Windows CRLF、註解、單／雙引號，以及 `GEMINI_API_KEY=...` 或 `export GEMINI_API_KEY=...`。空白環境變數會被略過；金鑰不會被印出，錯誤訊息中的金鑰會替換為 `[redacted]`。

### 4. 在瀏覽器工作前執行 preflight

在建立 TaskSpace 或導航 Page 之前，於 `ego-browser nodejs` runtime 內先檢查設定。`SKILL_DIR` 是包含 `SKILL.md` 的 skill 絕對目錄：

```js
const { join } = await import("node:path");
const { pathToFileURL } = await import("node:url");
const { preflightJev } = await import(
  pathToFileURL(join(SKILL_DIR, "scripts", "jev-loop.ts")).href
);
const backendOptions = {}; // 若任務有指定的後端選項，沿用同一份
const ready = await preflightJev(backendOptions);
console.log({ ...ready, next: ready.ok ? "continue_jev" : "pause_jev" });
```

`preflightJev` 只會回傳是否可解析到憑證與後端名稱，不會發出模型請求，也不會暴露金鑰。若 `ready.ok === false`，請暫停決策迴圈並只問使用者一次是否要設定 `GEMINI_API_KEY`、指出既有設定位置，或改用一般 ego-browser 流程；等待回答時不要建立 TaskSpace、導航、重試或輪詢。

### 5. 呼叫決策迴圈

```js
const { join } = await import("node:path");
const { pathToFileURL } = await import("node:url");
const { runJevLoop } = await import(
  pathToFileURL(join(SKILL_DIR, "scripts", "jev-loop.ts")).href
);
const result = await runJevLoop(page, {
  ...backendOptions,
  goal: userGoal,
  values: providedValues,
  verify: verifyUserGoal,
});
```

- `result.status` 可能是 `done`、`escalate`、`blocked` 或 `max_steps`。
- `record: true` 為 opt-in，只記錄網路請求與 cookie 中繼資料；第一次迴圈前先詢問使用者一次。
- `debugDir: "/abs/dir"` 為 opt-in，會產生本機的 `report.html` 與每步截圖／候選框；`debugDir` 截圖只留在本機，不會送給 Gemini。
- 完整選項、門檻與 timing 說明見 [skills/ego-gemini/reference.md](skills/ego-gemini/reference.md)。

## 實戰安全界線

- **不自動登入、付款、上傳、刪除或解 CAPTCHA。** 命中付款／刪除／上傳／確認等敏感字樣時會升級回報。
- **不確定就 escalate。** 低信心、找不到目標、自由文字、重複操作、逾時、缺少金鑰或不支援的 `screenshot`／Box locate 都會交還控制權。
- **不自動修改真實設定或要求明文金鑰。** 憑證只在使用者本機以安全方式設定；preflight 只回報可解析性，不驗證金鑰有效性或 Google 服務健康狀態。
- **驗證才是完成依據。** 模型的 `done` 只是主張，呼叫端的 `verify` 或頁面實際狀態才算完成。
- **記錄與除錯需明確同意。** `record` 預設關閉；`debugDir` 報告留在本機。

## 上游基準數據（Benchmark / Eval）

`docs/bench/` 保留的是**上游 ego-jev 原始基準數據**（TypeSafe Jev 時期的量測與錄製頁面），不是本 fork 直連 Google Gemini Decision 2 的實測結果。詳細數據、歷史指令與限制已標註於 [docs/bench/README.md](docs/bench/README.md)。本 fork 的實際延遲與成本會依 Google API、模型版本、配額與網路狀況而異。

## Demo（上游 ego-jev 原始示範）

以下動畫是上游 ego-jev 時期的原始示範，用來示意「snapshot → 編號互動元素 → 決策操作與目標 → ego 執行」的流程；本 fork 已把決策後端改為 Google Gemini Decision 2。

<img src="docs/demo.gif" alt="ego-gemini loop: snapshot, number elements, decide operation and target, ego fills and clicks" width="100%" />

（[docs/demo.mp4](docs/demo.mp4) 為較高畫質版本。）

## FAQ

**需要第三方聚合平台嗎？**
不需要。直接使用 Google AI Studio 的 `GEMINI_API_KEY` 呼叫官方 Gemini Decisions API。

**除了 ego lite 還需要什麼？**
已安裝的 `ego-browser` skill 與一組 `GEMINI_API_KEY`。ego-gemini 會先執行 `ego-browser skill` 取得使用指南，只取代逐步的「哪個元素」決策。

**會自動輸入自由文字嗎？**
不會。只會填入 `values` 提供的值；找不到對應值時會 escalate，不會自行發明資料。自由文字屬於規劃端工作。

**可以在其他瀏覽器使用嗎？**
不行，它驅動的是 ego-browser 的 TaskSpace／Page API。若需要獨立瀏覽器 agent，可參考 [browser-use/jev-ultrafast](https://github.com/browser-use/jev-ultrafast)。

## 維護與測試

`npm run typecheck` 與 `npm test` 是本地回歸檢查，使用 mocked Page／網路，不需要金鑰。內附的 `scripts/selftest.mjs` 需要真實 ego-browser 連線、會建立 TaskSpace 並造訪外部網站，僅在明確要求測試／示範時執行，詳見 [reference.md](skills/ego-gemini/reference.md#maintenance-tests)。

## License

[MIT](LICENSE)。原始著作權與授權聲明保留自上游 [ZephyrDeng/ego-jev](https://github.com/ZephyrDeng/ego-jev)，衍生修改與致謝見 [NOTICE](NOTICE)。
