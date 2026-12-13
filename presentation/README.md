# 發表簡報（第 8 組）

12/21 發表用的簡報，用 [open-slide](https://github.com/1weiho/open-slide)（React／TSX）寫成。內容在 `slides/aoop-launch/index.tsx`，每一頁是一個元件，講稿在同一個檔案最後的 `notes` 陣列。

## 開始

```
cd presentation
npm install
npm run dev
```

打開 http://localhost:5173/s/aoop-launch 。`npm run build` 會產生 `dist/`。

## 補素材

圖片與影片放進 `slides/aoop-launch/assets/`，檔名與規格看 [LAUNCH_HANDOFF.md](LAUNCH_HANDOFF.md)（待填清單、頁面對照、備援頁怎麼切）。AI 生圖用的 prompt 在 [gemini_prompts.md](gemini_prompts.md)。

## 注意

- 簡報裡的數字（測試數、類別數、commit 數）是 12/12–12/13 的快照，發表前要照 [launch_research2.md](launch_research2.md) 的指令重算。
- 影片檔（`assets/*.mp4`，約 60 MB）直接放在 git 裡；換新影片請先壓到 50 MB 以下，不要一直重複 commit 大檔。
- 這個資料夾不屬於遊戲程式：不動 `web/`、`server/`，不需要跑 `npm test`。
- 編輯器若用 Claude Code，執行 `npx open-slide sync:skills` 可以補回製作簡報用的 skills。
