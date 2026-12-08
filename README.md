# 404-huang-not-found

AOOP 期末專題（第 8 組）：網頁版第一人稱殭屍生存遊戲。

沒有固定分工，要做的事都在 [`TODO.md`](TODO.md)：在 repo 根目錄開 Claude Code（或其他 agent），跟它說「讀 TODO.md，挑一項來做」。agent 的規則在 [`AGENTS.md`](AGENTS.md)。

舊專案的網頁原型放在 [`reference/`](reference/README.md)，只供參考。

期末發表用的繼承關係、設計模式與擴充範例見 [OOP 設計總覽](docs/tech/OOP_DESIGN.md)。

## 線上多人

一個 Node server 同時送出網頁和連線（同一個 port），細節在 [`docs/tech/NETWORK.md`](docs/tech/NETWORK.md)「部署」。

**本機開 server**（Node 22 以上）：

```bash
npm ci
npm start                 # PORT=9000 npm start 換 port
```

打開 <http://localhost:8787/>（會轉到 `web/index.html?level=ch1&play=1`）。同一個區網的其他電腦用 `http://<這台的 IP>:8787/`。

**開房和加入：**

1. 一個人在開始畫面輸入名字，在「章節」選第 1／2／3 章（預設是目前網頁的章），按「建立隊伍」，畫面上會出現 4 碼隊伍編號和章節（可以按「複製編號」）。
2. 把編號告訴隊友。隊友打開同一個網址，在「輸入編號加入」輸入編號；也可以按「複製邀請連結」，把連結傳給隊友，他打開就直接進這一隊（連結長得像 `https://<網址>/web/index.html?play=1&level=ch2&join=編號`）。
3. 最多 3 人，到齊後由房主（建立隊伍的人）按「開始遊戲」。

**量延遲：** `node tools/net-latency.mjs wss://<網址> 50`（本機用 `ws://localhost:8787`），印出 RTT 的 min／median／p95／max 和時鐘差。

**部署到 Fly.io（東京，不會休眠）：** 需要 Fly 帳號和信用卡（按用量計費，一台 shared-cpu-1x 很便宜）。

```bash
# 1. 安裝 flyctl：https://fly.io/docs/flyctl/install/ ，然後登入
fly auth login
# 2. 建 app，不要馬上部署。問要不要沿用現有的 fly.toml 時選 Yes，app 名稱取一個沒人用的
fly launch --no-deploy
# 3. 部署。--ha=false 只開一台：隊伍存在記憶體裡，兩台的話隊友會連到不同台、找不到隊伍
fly deploy --ha=false
fly scale count 1         # 確認只有一台
fly open                  # 打開 https://<app>.fly.dev/
```

之後改了程式再 `fly deploy` 就好。`fly logs` 看 server 輸出。

**或部署到 Render（新加坡）：** Render 後台 → New → Blueprint → 選這個 repo，會讀 [`render.yaml`](render.yaml)，然後按 Deploy。免費方案閒置約 15 分鐘會休眠（隊伍會消失，下一次開啟要等幾十秒），示範前先打開一次，或改用付費方案。

## 發表 demo 小抄

- **單人模式**一律從第一章開始（有開場過場先播）。
- **跳到別的章節**：在主選單 **2 秒內連按 5 次 C**，會出現選章節畫面（畫面上沒有提示，一般玩家看不到）。或在網址加 `&chapters=1`，按「單人模式」就會先進選章節。
- **死掉之後**：結算畫面有「重新開始」和「回到主畫面」。單人按重新開始直接重玩這一關；多人按重新開始回到同一隊的組隊房間，大家都按「準備」就重玩這一關。

細節在 [`docs/tech/MENU_FLOW.md`](docs/tech/MENU_FLOW.md)「單人從第一章開始，選章節藏起來」和「結算畫面的兩個選擇」。

## Commit 統計

> 統計到 2026-12-08，`main` 的 `f4cd256`（更新本表前）。行數計自一般 commit，不含 `package-lock.json`、二進位檔、舊原型 `reference/` 和第三方程式 `web/vendor/`。

| 組員 | GitHub | 一般 commit | Merge（PR 合併） | 合計 | 占比（一般 commit） | 新增行數 | 刪除行數 | 主要內容 |
|---|---|---:|---:|---:|---:|---:|---:|---|
| kyle614 | kyle614 | 678 | 64 | 742 | 35.4% | 53,544 | 4,135 | 故事文件（`docs/story/`）、三章漫畫（`web/comics/`）、第一章灰盒與氣氛（S1）、第三章灰盒與細節（S6）、遊戲內 HUD 重做（G12）、AI 隊友與指令（G51、G79、G80）、第三章最終 Boss 和招式（G38、G96）、權限卡與燃料（G92～G95、G101）、從第一章重來（G106）、全專案抓 bug（B36～B44） |
| Hsu | big0527 | 659 | 84 | 743 | 34.4% | 33,536 | 4,092 | 場景引擎、美術工具、第二章灰盒與美術、道具欄與拾取、近戰武器和彈藥箱、第一人稱武器模型、刀光、音效、武器裝填、難度、撲擊者、穿牆外框（隊友、燃料、貨梯）、倒地收槍、頂樓 Boss 調整 |
| Liang Chang | nickcx0109 | 577 | 144 | 721 | 30.1% | 55,813 | 11,959 | ES modules 重構、武器及敵人系統、關卡流程、倒地與救援、權威多人與重開、選單與 HUD、第一章屍潮、過場整合、工具與測試、AI 玩家大腦與無頭模擬試玩、爆炸者引信、物品雙語名稱、過場 AI 影片 |
| **總計** | | **1,914** | **292** | **2,206** | 100% | 142,893 | 20,186 | |

重新產生：

```bash
git fetch
git shortlog -sne origin/main --no-merges   # 一般 commit
git shortlog -sne origin/main --merges      # merge commit
# 行數（不含 lock 檔、reference/ 和 web/vendor/）
git log origin/main --no-merges --numstat --format='@%aN' -- . ':!package-lock.json' ':!reference' ':!web/vendor' \
  | awk '/^@/{a=substr($0,2);next} NF==3 && $1!="-"{ad[a]+=$1;de[a]+=$2} END{for(k in ad)print k, ad[k], de[k]}'
```
