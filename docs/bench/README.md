# Benchmark（上游 ego-jev 原始基準數據）

> **上游 ego-jev 原始基準數據**：以下延遲表、Jev／TypeSafe 量測、原始
> `runs.json`、snapshot 與決策評測頁面，都是 fork 前上游
> [`ZephyrDeng/ego-jev`](https://github.com/ZephyrDeng/ego-jev)（TypeSafe
> System One 版）的原始基準資料，**不是**本 fork `ego-gemini` 直連 Google
> `gemini-decision-2` 後端的實測結果。保留於此僅供追溯與比較；目前安裝、
> 設定與行為請以根目錄 [README.md](../../README.md) 為準。

## 原始量測（上游 ego-jev）

Measured 2026-10-07. Task: fill and submit the `https://httpbin.org/forms/post`
pizza order (3 text fields, 1 radio, 1 checkbox, submit) — 7 steps per run.

| Decision source | Median per decision | Range |
| --- | --- | --- |
| Jev (`jev-1.13.0`, TypeSafe) | ~270 ms | 234–630 ms |
| claude-haiku-4.5 | 1043 ms | 903–1522 ms |
| claude-sonnet-4.5 | 1431 ms | 1327–1750 ms |
| gpt-5-mini | 2835 ms | 2573–3261 ms |

Jev end to end: 7/7 steps verified in 3/3 runs, ~5.5 s wall, of which ~2.1 s
is Jev. `runs.json` holds the raw per-step timings.

Limits: the baseline is a single bare chat call per decision (about 540 prompt
tokens, no screenshot, no agent framework), so it is a lower bound for a real
agent turn. Accuracy of the baseline decisions is not scored; latency only.

## Decision eval（上游歷史資料）

`eval/` 是上游 ego-jev 時期的評測腳本與錄製頁面：每個案例位於
`eval/cases/<name>/`，包含 `page.json`、截圖與 `case.json`（goal、values、
`prior` 與 `expect`）。這些檔案保留了原始 Jev／TypeSafe 基準，以及和
`dN`、舊 `data-ego-jev` 屬性相關的測試資料。

目前 `ego-gemini` 的預設後端是直連 Google Gemini Decision 2，使用
`GEMINI_API_KEY`；上游需要的第三方聚合平台金鑰與截圖／Box 路由已不再適用。
由於直連 API 沒有 Box 座標定位格式，`screenshot: true` 會安全降級為
`escalate`，因此這個舊 eval harness 不應被當成目前 fork 的發佈閘門或功能
承諾。若未來要為 Gemini 後端建立新評測，應另建基準並記錄實際模型、日期與
配額條件。
