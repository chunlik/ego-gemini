# ego-gemini 發佈與推廣筆記

> 本文件已從上游 `ego-jev`（TypeSafe）時期的內部推廣研究改寫為目前
> `ego-gemini` fork 的簡要發佈清單。上游原始基準與舊 Jev／TypeSafe 量測
> 資料保留在 `docs/bench/`，並已明確標註為「上游 ego-jev 原始基準數據」。

## 目前對外資訊

- Repository：<https://github.com/chunlik/ego-gemini>
- 上游與致謝：[ZephyrDeng/ego-jev](https://github.com/ZephyrDeng/ego-jev)、
  [browser-use/jev-ultrafast](https://github.com/browser-use/jev-ultrafast)、
  [ego lite](https://lite.ego.app/)（Citro Labs）
- 預設後端：Google `gemini-decision-2` Decisions API（直連 REST，無第三方聚合平台）
- 憑證：`GEMINI_API_KEY`；建議放在 `~/.config/ego-gemini/secrets.env`
- 授權：MIT，原始 `LICENSE` 與 ZephyrDeng 版權聲明保留；衍生說明見 `NOTICE`

## 建議安裝指令

```bash
npx skills add chunlik/ego-gemini
gh skill install chunlik/ego-gemini
skillshare install chunlik/ego-gemini -g
skillshare sync -g
```

## 發佈前檢查

1. `npm run typecheck` 與 `npm test` 全部通過。
2. README、`skills/ego-gemini/SKILL.md` 與
   `skills/ego-gemini/reference.md` 沒有殘留需要 `TYPESAFE_API_KEY` 的安裝
   說明，且所有安裝指令與 repo 連結指向 `chunlik/ego-gemini`。
3. 沒有把真實 API Key、`secrets.env`、`.env`、本機使用者路徑或個人測試
   產物提交進 git。
4. 對外提到 `docs/bench/` 數據時，必須說明那是**上游 ego-jev 原始基準數據**，
   不要當成本 fork 的 Gemini 實測數據。

## 可選發佈素材

- GitHub Social Preview、Release notes、skills.sh listing。
- `docs/banner-ego-gemini.svg` 與 `docs/promo/` 的圖像素材；較舊的 raster 圖檔可能仍
  保留上游時期的視覺文字，對外使用前請先重新匯出或更新。
- 技術文章與社群貼文請以目前 Gemini 後端、安全界線與可重現步驟為準，
  不引用舊 TypeSafe 的 0.4 秒宣稱作為本 fork 效能承諾。
