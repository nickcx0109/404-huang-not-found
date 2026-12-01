# tools/art：截圖與比對

需要先 `npm install && npx playwright install chromium`。所有工具都不用開 server，會自己開自己關。

## shots.mjs：拍機位截圖

```
node tools/art/shots.mjs --level ch2 --format png --out <資料夾>
```

選項寫在檔案開頭的註解。多的一個：

- `--root <資料夾>`：網頁和關卡檔從這個 checkout 提供，不是工具自己所在的那個。Playwright 和 server 程式仍然從工具所在的 repo 載入，所以 `--root` 可以指向**沒有 `node_modules`** 的 checkout（例如 `git worktree add` 出來的 main）。沒給時行為和以前完全一樣。

## compare.mjs：比對兩個資料夾

```
node tools/art/compare.mjs <改前> <改後>
```

每張印 `same`／`noise`／`DIFF`／`MISSING`，有 `DIFF` 或 `MISSING` 時結束碼 1。

## compare-branch.mjs：拍基準分支和目前資料夾再比對

```
node tools/art/compare-branch.mjs --level ch1                      # origin/main 對目前資料夾
node tools/art/compare-branch.mjs origin/feat/x --level ch2 --shots gate_view,overview
```

它會：

1. 用 `git worktree add --detach` 在系統暫存資料夾建基準 checkout（不會動到任何分支）。
2. 用 `shots.mjs --root` 分別拍基準 checkout 和**你現在所在的 checkout**（含還沒 commit 的修改），一律存成 PNG。
3. 跑 `compare.mjs` 印出結果。
4. 結束時 `git worktree remove` 清掉暫存 worktree 和截圖；中途失敗或按 Ctrl+C 也會清。

參數：`[基準 ref]`（預設 `origin/main`；先 `git fetch`）、`--level`（預設 `ch2`）、`--shots`、`--presets`、`--palette`、`--query`、`--timeout`、`--gpu`（同 shots.mjs），以及 `--max-delta`、`--max-share`（同 compare.mjs）。結束碼：compare 的結果（有差異是 1），拍照或 git 失敗是 2。

注意：

- 基準那邊是已 commit 的內容；要比的分支沒有 commit 的修改只會出現在「目前資料夾」那一側。
- 基準 ref 沒有該關卡或機位時，shots 會失敗並結束碼 2（新關卡沒有「改前」可比）。
- 機位如果有隨時間變化的東西（閃爍、動畫），同一份程式連拍兩次也可能 `DIFF`；先重跑確認再當成真的改變。
