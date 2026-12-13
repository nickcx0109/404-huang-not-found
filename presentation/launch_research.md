# 404-huang-not-found｜第 8 組發表資料核對

**2026-12-12 台北時間快照**　遠端 `origin/main` [6b3f4aa6](https://github.com/nickcx0109/404-huang-not-found/commit/6b3f4aa6dac68276567509527903660501828bcd)，提交時間 18:54:19（UTC+8）。以下未註明版本的路徑都相對於此提交的 repo 根目錄。簡報頁碼依 `slides-openslide/slides/aoop-launch/index.tsx` 講稿。

| 可直接放上投影片的數字 | 口徑與查核位置 |
|---|---|
| **3 章，5 種殭屍＋1 隻最終 Boss** | 第 2、4 節。第三章含三個場景，Boss 算在第三章 |
| **9 種武器＋4 種道具** | 第 2 節。按可使用的裝備種類去重，含開局裝備 |
| **2,679 項自動測試全過** | 第 2 節。於遠端版本實跑，取代講稿的 2,490 |
| **2,461 筆提交，12/5–12/7 平均每天 339 筆** | 第 1、2 節。含合併提交，12/13 尚未到 |
| **七區共 644 個類別，HudWidget 有 27 個直接子類** | 第 2 節。整個前後端共 745 個，七區未涵蓋其中 101 個 |

**版本核對**　`git ls-remote origin refs/heads/main` 回傳 `6b3f4aa6dac68276567509527903660501828bcd`。查詢時本機 `origin/main` 停在 `ee352e78`，`git rev-list --left-right --count ee352e78...6b3f4aa6` 為 0 / 23。本次用 `git fetch --no-write-fetch-head --no-tags --no-auto-maintenance --refmap= origin refs/heads/main` 取回物件，保留本機分支及追蹤指標。以下指令用 PowerShell 變數 `$rev = '6b3f4aa6'` 指定這份快照。重算新版本時先重新查遠端 SHA。

## 1　組員分工和代表作

`README.md` 開頭說明沒有固定分工，「Commit 統計」表只到 12/8。以下按 Git Author 歸戶，主責是依歷史整理的簡報建議。每個資料夾括號內為曾變更該處的**一般提交數**，同一筆可涉及多處，不能相加。

| 組員與 GitHub | Git 作者名 | 一般 | 合併 | 總計 | 首次至末次（2026 年） | 一行主責建議 |
|---|---|---:|---:|---:|---|---|
| Nick／nickcx0109 | Liang Chang | 652 | 145 | **797** | 11/15–12/12 | 多人連線與核心玩法 |
| Hsu／big0527 | Hsu | 731 | 96 | **827** | 11/15–12/12 | 場景、模型與音效 |
| kyle614 | kyle614 | 753 | 84 | **837** | 11/15–12/12 | 劇情、介面與頭目戰 |
| 合計 | | **2,136** | **325** | **2,461** | | |

歸戶來源為 `README.md` 貢獻表、`git shortlog -sne $rev` 及 `git log --format='%an <%ae>' $rev | Group-Object`。原始姓名與信箱只有三組，前兩人的 GitHub noreply 信箱含對應帳號，kyle614 與 README 一致。未發現要合併的額外別名。每筆只按作者計一次，未重算共同作者或提交者。一般與合併分別用 `git shortlog -sn --no-merges $rev`、`git shortlog -sn --merges $rev`。首末日期取 `git log --format='%an|%at' $rev` 各作者時間戳的最小與最大值，換算 UTC+8。

### Nick

主導共用遊戲規則和救援流程，將遊戲模擬接入多人房間，也開發 AI 決策與過場。主要路徑有 `web/js/game/`（74）、`web/js/play/`（54）、`server/`（50）、`web/js/net/`（43）、`web/js/cutscenes/`（21）、`web/js/bots/`（9）及 `test/`（293）。

- 11/22　`24c9880e`　feat(gameplay): add downed players and held teammate revive
- 11/24　`f9e97c17`　feat(server): run a GameSession inside each playing room
- 12/05　`95e538d0`　feat(bots): add player brain with behaviour states and reflexes

### Hsu

負責場景引擎與第二章場景、第一人稱模型、聲音播放，也實作撲擊者。主要路徑有 `web/levels/`（46）、`web/js/views/`（29）、`web/js/weapons/`（29）、`web/js/enemies/`（23）、`web/js/audio/`（21）及 `test/`（187）。

- 11/15　`b7417af4`　feat(scene): add chapter 2 greybox level
- 11/19　`13e41efa`　feat(audio): play cues with WebAudio from files or synthesized recipes
- 12/07　`52afd54a`　feat(enemies): add Pouncer, a leaping zombie that pins players

### kyle614

從故事與漫畫、第一及第三章場景延伸至 HUD、頂樓 Boss 和 AI 隊友連線。主要路徑有 `docs/story/`（6）、`web/js/ui/`（109）、`web/js/props/`（79）、`web/levels/`（78）、`server/`（40）、`web/js/bots/`（35）及 `test/`（317）。

- 11/17　`2083188a`　feat(hud): add SurvivalHud composite of HUD widgets
- 12/07　`35413647`　feat(server): run the room's AI seats in SessionRoomGame
- 12/07　`72040e09`　feat(boss): add a summon move that calls a horde of small zombies

三人資料夾統計依 `git log --no-merges --no-renames --numstat --format='@@%h %an' $rev`，依作者、提交和路徑前綴去重。代表作以 `git log -1 --stat --format='%h %as %an %s' <hash>` 核對，交叉參照 `README.md`「Commit 統計」與 `TODO.md` G8、G38、G51、G65、G96。Git 資料查不到三人各自「常派的 agent 角色」。

## 2　簡報數字與重算方法

### 提交速度（第 13 頁）

| 區間（含首尾） | 提交 | 日曆天數 | 平均每日 |
|---|---:|---:|---:|
| 11/15–12/12，專案迄今 | 2,461 | 28 | **87.89** |
| 12/5–12/7，目前簡報標紅區間 | 1,017 | 3 | **339** |
| 12/5–12/12，已觀察區間 | 1,358 | 8 | **169.75** |
| 12/5–12/13，指定完整區間 | 查不到 | 9 | **查不到，12/13 尚未到** |

12/12 只計至快照。12/13 不填零，待當日結束後用更新的遠端歷史重算九天。12/5、6、7 各為 289、358、370 筆，適合說「三天平均每天 339 筆」。全期含 4 個零提交日。若只算有提交的 24 天，平均 102.54 筆。

依 `git rev-list --count $rev` 及 `git log --format='%at' $rev`，使用作者時間、台北日界，含所有可達分支及 merge。下列 CSV 可直接做圖。PowerShell 重算有提交日期的指令如下，補齊當期空白日後再計平均。

```powershell
git log --format='%at' $rev |
  ForEach-Object { [DateTimeOffset]::FromUnixTimeSeconds([long]$_).ToOffset([TimeSpan]::FromHours(8)).ToString('yyyy-MM-dd') } |
  Group-Object | Sort-Object Name | Select-Object Name, Count
```

```csv
日期,數量
2026-11-15,32
2026-11-16,139
2026-11-17,140
2026-11-18,2
2026-11-19,104
2026-11-20,65
2026-11-21,0
2026-11-22,31
2026-11-23,0
2026-11-24,70
2026-11-25,68
2026-11-26,1
2026-11-27,0
2026-11-28,17
2026-11-29,114
2026-11-30,7
2026-12-01,181
2026-12-02,63
2026-12-03,57
2026-12-04,12
2026-12-05,289
2026-12-06,358
2026-12-07,370
2026-12-08,103
2026-12-09,30
2026-12-10,0
2026-12-11,18
2026-12-12,190
```

### 章節、物品與測試（第 5 頁）

- **3 章、5 張主線場景**。逃離森林（`ch1`）、堅守陣地（`ch2`）、總部救人（`ch3`、`ch3_2f`、`ch3_roof`）。來源為 `web/js/level/chapters.js` 的 `CHAPTERS` 與 `web/js/i18n/locales/zh-TW.js` 的 `chapter.*.title`。敵人共 6 類，見第 4 節。
- **13 種常規裝備**。開局 2 種（手槍、球棒），地面目錄 11 種（步槍、狙擊槍、霰彈槍、衝鋒槍、左輪、武士刀、鏈鋸、手榴彈、燃燒瓶、腎上腺素、繃帶）。按用途分為 6 種槍械、3 種近戰武器、2 種投擲物及 2 種補給品。來源為 `web/js/game/createSession.js:45–83` 的 `createWeaponCatalog()`、`seatPlayer()`，以及 `web/js/pickups/healingItems.js`、`web/js/i18n/locales/zh-TW.js` 的 `item.*`。跨池物品只計一次。任務物件燃料桶、權限卡與場景補給彈藥箱另列，見 `web/js/weapons/FuelCan.js`、`web/js/game/objectives/Objectives.js`、`web/js/pickups/AmmoCrate.js`。
- **2,679 項測試，全部通過**。用 `git archive $rev` 匯出獨立暫存副本，沿用本機與鎖檔相符的 `ws@8.23.0`，在該副本執行 `npm.cmd test`。Node v24.19.0，npm 11.17.0，結束碼 0。依 `package.json` 執行 `node --test "test/**/*.test.js"`，輸出 `tests 2679, pass 2679, fail 0, cancelled 0, skipped 0, todo 0`。這是 Node 測試項數，未納入人工試玩或截圖比對。

### OOP 地圖（第 15、16 頁）

沿用 `handoff/presentation-outline.md:132–140` 七區所列目錄。下表除 `server/` 在 repo 根目錄外，路徑皆相對於 `web/js/`。各區互斥，比例以 644 為分母。

| 區域 | 實際目錄與類別宣告數 | 小計 | 面積占比 | 直接子類例子 |
|---|---|---:|---:|---|
| 遊戲規則 | `game` 97、`entities` 7、`core` 10 | **114** | 17.7% | WaveDirector × 8、Objective × 5 |
| 介面 | `ui` 110 | **110** | 17.1% | HudWidget × 27、MenuScreen × 7 |
| 連線 | `server/` 61、`net` 33、`seat` 15 | **109** | 16.9% | Command × 17、Route × 4 |
| 畫面 | `views` 64、`effects` 14、`props` 28 | **106** | 16.5% | WeaponView × 10、PropSet × 5 |
| 戰鬥 | `weapons` 42、`enemies` 36、`pickups` 11 | **89** | 13.8% | Weapon × **5**、Enemy × 6 |
| 過場與音效 | `cutscenes` 34、`audio` 28 | **62** | 9.6% | Shot × 7、SoundRule × 8 |
| AI 玩家 | `bots` 54 | **54** | 8.4% | BotBehaviour × 11 |
| **七區合計** | | **644** | **100%** | |

**全前後端共有 745 個類別宣告**。七區外的 101 個分布在 `web/js/` 直屬檔案 25、`play/` 30、`player/` 24、`level/` 17、`perf/` 2、`playtest/` 2、`i18n/` 1。建議投影片標題用「七大模組，644 個類別」。若寫 745，圖上需另外交代這 101 個。原稿 623 與 700 均不適用。

**HudWidget 有 27 個直接子類**，另有第二層 13 個、第三層 6 個，共 46 個後代。直接子類包括血量 `HealthWidget`、彈藥 `AmmoWidget`、準星 `CrosshairWidget`、體力 `StaminaWidget`、背包 `InventoryWidget`、目標 `ObjectiveWidget`。組裝見 `web/js/ui/hud/SurvivalHud.js`。27 是類別數，畫面依狀態顯示部分元件。原稿的「Weapon × 7」也需改成 **5**，直接繼承者為 `AimedWeapon`、`CarriedItem`、`MeleeWeapon`、`RoundByRoundWeapon`、`Sniper`，見 `web/js/weapons/`。

**統計方式**　以 `git archive $rev web/js server` 取得 740 個 JS／MJS 檔，用簡報環境的 `@babel/parser` 解析模組並遞迴計算 `ClassDeclaration`，依 `superClass.name` 計直接子類。沒有類別運算式。不同模組同名也分別計數，例如 `web/js/Atmosphere.js` 與 `web/js/props/ch2/Atmosphere.js`。排除測試、工具、第三方套件和舊原型。此版本用下列指令交叉驗證總數相同，替換結尾路徑可查各區。

```powershell
git grep -nE '^[[:space:]]*(export[[:space:]]+(default[[:space:]]+)?)?class[[:space:]]+[a-zA-Z_$]' $rev -- web/js server | Measure-Object
git grep -nE 'class [A-Za-z0-9_$]+ extends HudWidget\b' $rev -- web/js server | Measure-Object
```

## 3　六個可回查的演進版本（第 13 頁）

日期均為 2026 年。用 `git show -s --format='%h %ci %s%n%b' <hash>` 看提交紀錄，用 `git show <hash>:<路徑>` 查當時內容。以下是截圖候選，未實際開啟歷史版本拍攝。

| 畫面 | 日期與本 repo 提交 | 截圖依據及建議 |
|---|---|---|
| v0.5 舊原型 | 11/16　`2b38f3d2` | 舊版匯入主線。依 `reference/README.md`，舊 repo `aoop-zombie-coop` 原始版本為 **11/15 的 `67f8635`**。本 repo 用 `reference/old-web-prototype/prototype-web/index-v0.5.html` 與同目錄 `server.mjs`。舊版沒有現版共用機位的證據。 |
| 11/16 灰盒 | 11/16　`b98b53c2` | 第一章山路合入，`web/levels/ch1.json`、`ch2.json` 都在。若要更早的第二章灰盒，取當日 `af0491f2`。 |
| 11/24 連線 | 11/24　`d1f1689e` | G8d 房間開始在伺服器跑遊戲，見 `server/game/SessionRoomGame.js`、該版 `TODO.md`。要拍瀏覽器組隊，改用 **11/25 00:16 的 `9c226fe0`**，G8e 接上 `web/js/play/OnlineMode.js`。 |
| 12/1 單關通關／過場 | 12/01　`bceb737c` | `web/levels/ch2.json` 的目標是守門 180 秒，`web/js/ui/hud/VictoryScreen.js` 顯示單關勝利。同一版也有簡報講稿所寫的影片過場 `web/assets/cutscenes/opening.json`。**12/1 全破查不到**。12/5 的 `3ff9db8a` 接續下一章，`9435c867` 新增 `GameClearScreen.js`。 |
| 12/7 Boss | 12/07　`e5c70953` | G96 巨型 Boss 與召喚招式合入。拍 `web/levels/ch3_roof.json` 的實際戰鬥，參照 `web/js/game/objectives/BossObjective.js` 的觸發條件。全破畫面與 Boss 早在 12/5 已有提交。 |
| 現況 | 12/12　`6b3f4aa6` | 遠端主線快照。與前幾版對照優先用同一個關卡書籤。 |

**同機位實查**　上述第 2 至第 6 個版本的 `web/levels/ch1.json` 都有 `spawn`，位置 [0, 1.7, 8]。第二章 `gate_view` 都在 [0, 1.7, 15.2]。兩者 yaw 0、pitch −3。各版的 `tools/art/shots.mjs` 可從關卡書籤拍場景，例如 `node tools/art/shots.mjs --level ch1 --shots spawn --out <輸出目錄>`。房間、結算和 Boss 戰需要各自的遊戲狀態，單拍場景無法證明功能。

## 4　殭屍名稱、血量與參考來源（第 4、5 頁）

依 `web/js/game/createSession.js:147–152` 的註冊表，敵人有六類。下表「簡報對照」來自 `slides-openslide/slides/aoop-launch/index.tsx` 第 4 頁，草稿明列 **Left 4 Dead** 的 Tank、Boomer、Hunter。**Boomer 與 Hunter 在本作沒有同名類別**。以下來源欄除另註外，皆相對於 `web/js/enemies/`。

| 簡報對照 | 程式類別／註冊 ID | HP | 一句行為 | 原始碼 |
|---|---|---:|---|---|
| 一般型 | `Walker`／`walker` | 68 | 追最近且還站著的玩家，靠近後攻擊。 | `Walker.js`、`Brain.js` |
| 快速型 | `Runner`／`runner` | 40 | 比 Walker 跑得快，血量較低，容易被推開。 | `Runner.js`、`Walker.js`、`Brain.js` |
| Tank → 坦克 | `Tank`／`tank` | **240** | 移動較慢，近身重擊且難被推退或打出硬直。 | `Tank.js`、`Brain.js` |
| Boomer → 自爆者 | `Exploder`／`exploder` | **50** | 靠近後停下，0.7 秒後引爆，點燃後若死亡會立即爆炸。 | `Exploder.js`、`exploderSettings.js`、`TODO.md` G39 |
| Hunter → 撲擊者 | `Pouncer`／`pouncer` | **45** | 先蹲 0.8 秒再撲倒玩家，受到足夠傷害會鬆手，最長壓制 4 秒。 | `Pouncer.js`、`pouncer/pouncerSettings.js`、`pouncer/PinState.js` |
| 巨型殭屍 | `Boss`／`boss` | **6,600／13,200／26,400** | 依 1／2／3 人調整血量，會重擊、衝撞、召喚和吐酸，半血進入第二階段。 | `boss/Boss.js`、`boss/BossRules.js`、`web/js/game/objectives/BossObjective.js:110`、`test/BossRules.test.js:44–46` |

第 4 頁的「撲倒後要隊友救」建議改為「**撲倒壓制，隊友可救**」。G123 已允許被壓制時反擊，也有自動掙脫計時。依據為 `TODO.md` G123、`a9fd3017`、`web/js/player/PinnedState.js`，G65 舊描述已過時。血量採類別設定值，`web/js/game/Difficulty.js` 的 `tune()` 調整速度和傷害，未改血量。

### 哪些遊戲可以列為參考

- **現版逐隻參考來源查不到。** `git grep -nIiE 'Left.?4.?Dead|L4D|Back.?4.?Blood|惡靈勢力|求生之路|Killing Floor|CoD Zombies|Boomer|Hunter' $rev -- docs README.md TODO.md AGENTS.md` 未找到文字記載。`TODO.md` G65 稱 Pouncer 為原創特殊殭屍。第 4 頁可用「玩法對照」呈現相似之處，無法據此確認三隻的設計來源或特定遊戲代數。
- **舊原型有明文紀錄。** `reference/old-web-prototype/docs/DEVLOG.md:13` 記載 Left 4 Dead 的特殊殭屍音效預告、Killing Floor 2 的交易站、CoD Zombies 的繞圈和區域設計。`reference/old-web-prototype/docs/GAMEPLAY_DESIGN.md:118` 另提 Back 4 Blood 的配件稀有度。依 `reference/README.md`，這些是舊專案資料，不能直接推定為本版各敵人的來源。
