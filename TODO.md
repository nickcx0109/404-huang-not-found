# TODO

這份清單是專案唯一的待辦清單。沒有固定分工：想做事的人（或他的 agent）從這裡挑一項來做。

## 怎麼用

1. **挑一項。** 從上往下挑第一個還是 `[ ]` 的項目。已經標 `[~]` 的有人在做，跳過。agent 挑好之後先跟使用者說要做哪一項，使用者同意再開工。使用者直接交代、清單上還沒有的任務：先加成新的一項（代號不能和清單裡任何一項撞號，「已完成」也算），再照第 2 步認領，**認領推上去之前不要開工**。
2. **認領。** 在最新的 `main` 上把那一項的 `[ ]` 改成 `[~]`，行尾加上 `（進行中：@GitHub 帳號，分支 feat/xxx）`。只 commit 這一行，訊息用 `docs(todo): start <項目代號>`，直接 push 到 `main`，讓其他人馬上看得到。
3. **開分支做。** 從 `main` 開剛剛寫的分支。照項目寫的「起點」讀檔案，做到「完成」的條件。
4. **檢查。** 跑項目要求的檢查，至少要跑 `npm test`。
5. **交回。** push 分支、開 PR。在同一個 PR 裡把這一項從清單刪掉，並在最下面「已完成」加一行（代號、標題、PR 編號）。做的過程中發現新問題，就在對的分類加一項新的 `[ ]`。
6. **放棄。** 做不完就把 `[~]` 改回 `[ ]`，在項目下面寫一行做到哪裡。

項目太大、一個 PR 做不完，就拆成幾項（例如 G8 拆成 G8a、G8b），各自認領。

---

## 優先：玩法

玩法比美術優先。介面和擴充步驟都在 [docs/tech/GAMEPLAY.md](docs/tech/GAMEPLAY.md)，每一項都先讀它。新內容一律放在新檔案、用繼承或註冊加進去，不改 `Pistol`、`Walker` 這兩個範例。

- **G8 線上多人連線**：設計和協定都在 [docs/tech/NETWORK.md](docs/tech/NETWORK.md)，每一項開工前先讀。雲端 Node server 跑 `GameSession`，瀏覽器用隊伍編號加入。相依：G8a、G8b、G8c 可以同時做；G8d 等 G8a、G8b；G8e 等 G8c、G8d；G8f 部署準備之後，G8m 最後。
  - [ ] **G8m 實際部署和實測**（最後）：照 README「線上多人」部署到東京（Fly.io，`fly.toml`）或新加坡（Render，`render.yaml`），確認只有一台機器在跑；兩台電腦在不同網路用隊伍編號一起打完第二章，用 `node tools/net-latency.mjs wss://<網址> 50` 記錄延遲（min／median／p95），把延遲和遇到的問題寫進 NETWORK.md「部署」或新的 TODO 項目。
- [ ] **C3b 線上換章也播過場**：G37 的線上換章是 server 直接換關、各瀏覽器重新載入，不播 `opening`。要讓全隊一起看過場（誰先看完、要不要等大家）再做。
  - 素材：分鏡在 `docs/story/cutscenes/storyboard/ch2/`（c2_01–c2_04、c2_06–c2_09，缺 c2_05、c2_10–c2_13），每鏡的內容和秒數在 `docs/story/cutscenes/script.md`「過場 2」，最後一鏡的字幕是「第二章　堅守陣地」。分鏡是 1672×941 的 PNG，一張約 3 MB，要轉成 webp 放進 `web/assets/cutscenes/`，參考 `c1_city.webp` 的 `image` 鏡頭寫法。
  - 怎麼接：腳本存成 `web/assets/cutscenes/<名字>.json`，在 `web/js/level/chapters.js` 第二章的 `opening` 寫那個名字，G37 的 `ChapterAdvance` 換章時就會先播。建議改用 `cutscenes/playCutscene.js` 直接在第一章頁面播（玩家剛按過鍵，聲音放得出來），播完再換頁，不要跳到 `cutscene.html`。
- 12/7 實測回饋（使用者自己玩過後提出）：
  - [~] **G92 燃料桶改成和武器一樣的手持物件，倒地就掉在地上**：現在背燃料桶是 `FuelField` 讓桶子跟著背的人走（`barrel.follow`、`CARRY_EFFECT` 變慢），背的人倒地時桶子還黏在身上。改成和武器一樣的類別（拿在手上、佔住手、有第一人稱模型），倒地時把桶子放在倒地的位置，其他人可以撿起來繼續送。單機和線上都要；起點 `web/js/game/fuel/FuelField.js`、`FuelRules.js`、`web/js/weapons/`、`LoadoutHolder`。（進行中：@kyle614，分支 feat/fuel-held）
  - [~] **G93 被救的人也要看到救援進度條**：現在只有救人的那位 HUD 有進度（`PlayerStatus` 用 `session.revives.progressFor(player)`），倒地的人自己看不到被救到哪裡；倒地的人也要顯示同一條進度和「（名字）正在救你」。單機（AI 救你）和線上都要；起點 `web/js/ui/hud/PlayerStatus.js`、`SnapshotStatus.js`、`web/js/pickups/ReviveInteraction.js`。（進行中：@kyle614，分支 feat/revive-progress-downed）
  - [ ] **G96 頂樓 BOSS 加強**（使用者 12/7 實測：太小隻、太弱）。起點 `web/js/enemies/boss/`（`BossRules.js` 是數值，`BossBrain`、`SlamMove`／`ChargeMove`／`SwipeMove` 是招式）、`web/js/play/zombieMotion.js`（`BOSS_SCALE`）、`web/js/game/objectives/RescueObjective.js`、`web/js/views/objectives/HuangView.js`。可以拆成幾項各自認領：
    - [~] **G96d 新招式：吐腐蝕液**：新的 `Move` 子類別（照 `SlamMove` 等的寫法註冊進 `BossBrain`），朝玩家吐一團腐蝕液，落地留下一灘會持續扣血的區域（可參考燃燒瓶的火焰區域），單機和線上都要畫出來。（進行中：@kyle614，分支 feat/boss-acid）
    - [~] **G96e 老黃爆出來後 BOSS 屍體留在地上**：打倒 BOSS、老黃從身體裡爆出來時，BOSS 的屍體不要消失，躺在地上留到關卡結束。（進行中：@kyle614，分支 feat/boss-corpse）
  - [~] **G97 狙擊槍：BOSS 以外一槍斃命，打 BOSS 一發扣 1%**（使用者 12/7）：現在 `web/js/weapons/Sniper.js` 每發固定 150 傷害。改成打中 BOSS 以外的敵人（含坦克、撲擊者）一律直接打死；打中 BOSS 一發扣 BOSS 最大血量的 1%（使用者 12/7 改成 1%；照目前的最大血量算，多人時跟著最大血量變）。不要在 `Enemy` 或 `Sniper` 裡判斷種類：用新的傷害策略類別（例如由敵人自己決定怎麼承受「致命一擊」），單機和線上（server 也跑同一套 `GameSession`）都要一致，補測試。（進行中：@kyle614，分支 feat/sniper-execute）
  - [~] **G98 結算畫面統計整場遊戲**（使用者 12/7）：G84 之後只有最後一關（全破）和輸掉時會出現結算，但 G66 的 `MatchStats`／`PlayerStats`（`web/js/game/stats/`）每換一層、換一章就重新算，全破畫面只看得到頂樓那一段。改成從第一章開始一路累積到結束：擊殺、救起隊友、倒地、最常用武器和總擊殺都跨關帶過去（換層、換章時和 `CarryOverState` 一樣存起來，單機的 AI 隊友也要），全破或中途輸掉時顯示整場的數字。線上：server 換層換章時也要保留。起點 `web/js/game/stats/`、`web/js/ui/hud/GameClearScreen.js`、`ResultScreen.js`、`web/js/level/ChapterAdvance.js`、`web/js/level/travelTo.js`。（進行中：@kyle614，分支 feat/match-stats-run）
  - [~] **G99 貨梯標籤的字小一點**（使用者 12/7）：G85 的貨梯標籤「貨梯：把燃料桶送到這裡 n 公尺」在畫面上太大。`web/js/views/FuelLiftMarkerView.js` 的 `LOOKS_LIKE_A_NAME_AT`（現在 5，意思是「和 5 m 外的隊友名牌一樣大」）調大，例如 8～10，字就會變小；改完在 `?level=ch3&play=1` 看一下遠近都讀得到。（進行中：@kyle614，分支 feat/lift-tag-smaller）
  - [~] **G100 測試用網址直接開指定關卡**（使用者 12/7 實測時卡住）：開 `?level=ch3_roof&play=1` 會先播片頭、進主選單，按「單人模式」又一律跳回第一章（`MenuHud.#startStory`），`&chapters=1` 的選章節也只能選章、選不到二樓和頂樓，所以沒辦法直接測後面的樓層。加一個測試用網址參數（例如 `&start=1`）：跳過片頭和主選單，直接開網址上那一層的開始畫面；不帶參數時流程不變。起點 `web/js/App.js`（網址參數）、`web/js/play/installGameplay.js`（`IntroGate`、`ChapterTicket`）、`docs/tech/MENU_FLOW.md`。（進行中：@kyle614，分支 feat/start-url）


## 介面與流程

規劃和設計寫在 [docs/tech/MENU_FLOW.md](docs/tech/MENU_FLOW.md)，每一項開工前先讀。順序：M1 先做，M2、M4、M5 等 M1；M3 等 M2；M8 等 M1、M7。

- [ ] **M9c 介面美術素材（kyle 畫）**：正式的漫畫主視覺（1920×1080，換掉 `web/assets/ui/menu-gate.jpg`，程式不用改）、三位主角的頭像（正方形 512 px、透明背景，畫好後讓 `web/js/ui/hud/menu/HeroPortrait.js` 改讀圖片，選角卡片和 HUD 隊友頭像會一起換）。規格見 MODEL_WISHLIST.md「介面美術」和「主角頭像」。

## 場景與美術

開工前讀 [docs/art/CHAPTER_FILES.md](docs/art/CHAPTER_FILES.md)、[docs/art/ADDING_AN_ASSET.md](docs/art/ADDING_AN_ASSET.md)、[art/style/STYLE_GUIDE.md](art/style/STYLE_GUIDE.md)、[docs/tech/PERFORMANCE_PLAN.md](docs/tech/PERFORMANCE_PLAN.md) 第 3.1 節，以及 `docs/story/` 裡那一章的故事。資產要跑 `node tools/art/assets.mjs all --chapter <章>` 通過才能 commit；截圖 JPEG 品質 85、1280×720。回報 draw call 和三角面數。
**分工（12/6 big0527 決定）：美術建模（S 開頭的模型、擺設、打光項目）交給 kyle614（他有 Fable 可以用 Blender 建模），其他人先不要認領。**
- [~] **S16 第一章逃走用的吉普車照分鏡重做**（使用者 12/7）：現在的 `escape_car` 是一台灰色轎車，分鏡 `docs/story/cutscenes/storyboard/ch2/01_c2_01.png`（和 `08`、`09`）是一台改裝過的裝甲越野車：方正的車身、車頂行李架和箱子、車窗和尾燈外面的鐵網、車尾掛備胎、前後防撞桿、大顆越野胎、髒污和血跡、紅色尾燈。重做 `art/blender/escape_car.py` → `web/assets/models/escape_car.glb`，第一章終點和第二章停在門口的那台都用它；碰撞箱、上車範圍、外框跟著新的大小調。（進行中：@kyle614，分支 feat/escape-jeep）
- [~] **S17 第二章公司門口照分鏡重做**（使用者 12/7：現在像監獄，跟分鏡根本不一樣）：照 `docs/story/cutscenes/storyboard/ch2/08_c2_08.png` 改 `web/levels/ch2.json` 的擺設和需要的模型：畫了格線和中央圓圈的濕停車場、三組馬蹄形沙包陣地、停著的轎車／廂型車／貨車、帆布帳篷和成堆的箱子與油桶、亮著窗的辦公樓、鐵絲網圍籬、三個入口的紅色警示燈、紅白護欄和拒馬，大門兩側是崗亭；拿掉把場地圍成一圈的灰色高牆感。玩法（守門 180 秒、殭屍從三個入口來、路徑和掩體）不變。（進行中：@kyle614，分支 feat/ch2-lot）



## 修 bug 與效能

細節和修法方向在 [docs/tech/KNOWN_ISSUES.md](docs/tech/KNOWN_ISSUES.md)。修好就在那份文件標成已修復，並從這裡刪掉。
- [ ] **G88 `npm test` 在 Windows 有一項失敗**：「nothing under web/js imports server/」把路徑拼成 `C:\C:\Users\...`（用了 URL 的 pathname 當檔案路徑），在 Windows 上一定 ENOENT；改用 `fileURLToPath`。

- [~] **G69 換撲擊者笑聲**（使用者 12/7 要求）：G68 挑的兩段 OpenGameArt 笑聲（低沉的反派笑）不對，使用者要尖細、瘋狂的小丑笑。換成使用者挑的兩段 Pixabay 音效「crazy laugh thing」（Reitanna）和「Joker Laugh 2」（BrainClaim），舊的四段拿掉，來源更新到 `CREDITS.md`。（進行中：@big0527，分支 feat/pouncer-laugh-swap）
- [ ] **G75 單機清路障後殭屍尋路不更新**：單機清掉路障時 `installLevelFlow` 只藏模型，沒有 `pathFinder.invalidate()`（線上的 `RoomLevelFlow` 有）；G70 只在有 AI 時補（`LocalSquad.invalidatePaths`），沒有 AI 時殭屍可能還以為那裡過不去。先確認是不是真的會卡，再決定要不要改。起點：web/js/level/installLevelFlow.js、web/js/play/LocalMode.js 的 `_watchBarricades`、server/game/RoomLevelFlow.js。
- [ ] **G76 檢查線上倒地隊友的顯示**：`RemotePlayerViews` 用 `record.alive !== false` 決定要不要畫，快照的 `alive` 是 `damageable.alive`（`SnapshotWriter`），倒地時就是 false，線上倒地的隊友可能是被藏起來、不是躺著。先在兩個瀏覽器確認，再決定怎麼改。單機的 G70 一律給 `alive: true`，沒有動線上。起點：web/js/play/RemotePlayerViews.js:58、server/game/SnapshotWriter.js:89。
  - 12/7 G87 順手改了：倒地的隊友不再因為快照 `alive: false` 被藏起來，改成躺著畫並加紅框；還沒用兩個瀏覽器實測線上。

## 其他

- **C7 其餘章節過場**（照 C6 第一章→第二章的做法，可以三個人分開認領）。做法：
  - 分鏡在 `docs/story/cutscenes/storyboard/<章>/`（PNG，1672×941），每鏡內容和秒數在 `docs/story/cutscenes/script.md`。用 Python PIL 轉成 1600×900 webp（品質 80，一張約 300 KB）放進 `web/assets/cutscenes/`，檔名用鏡頭代號（例如 `c3_01.webp`）。
  - 腳本寫成 `web/assets/cutscenes/<名字>.json`，照 `chapter2.json`：每鏡 `{ "type": "image", "image": ..., "duration": 秒數, "move": { "from": { "scale": 1 }, "to": { "scale": 1.08 } } }`（緩推 1.08、固定 1.03），字幕用 `captions`（`delaySeconds`、`charSeconds`、`lines`）跑打字機效果，最後一鏡用 `title` 標題卡。字幕只能改寫劇本裡寫好的字幕或每鏡標題，不要自己編劇情；沒有分鏡圖的鏡頭先跳過。
  - 換章時播放：在 `web/js/level/chapters.js` 下一章的 `opening` 寫腳本名字，`ChapterAdvance` 過關後會用 `ChapterIntermission`（`playCutscene`）在同一頁播完再換章；從選單選章節則走 `cutscene.html`。不在換章時播的過場（Boss 登場、結局）要在觸發的地方呼叫 `playCutscene(名字)`。
  - 檢查：`npm test`；無頭瀏覽器播一次截 2–3 張圖；Esc 可以跳過。詳細見 `docs/tech/GAMEPLAY.md`「章節串接」。
- [ ] **C3 過場接上遊戲流程**：第一次開始遊戲先播開場（整合 v2 語音／新聞／終端機，壓在 30～40 秒內，取代目前 65 秒無聲英文字幕版）；章節之間先用精簡標題／任務卡銜接，不強求全 5 章 AI 影片。起點：`web/assets/cutscenes/opening.json`、`web/js/level/chapters.js`。
- [ ] **O3 清掉已合併的遠端分支**：目前遠端 122 條分支裡有 **120 條已合併進 main**（本地 97 條）。列出來給全組確認後批次刪除（`git push origin --delete <分支>`），每人本地 `git fetch --prune`。之後 PR 合併一律勾「刪除分支」。
- [ ] **O4 認領太久沒動要放回來**：G27、G28 曾經掛「進行中」九天，但分支一直沒推，別人看不到也不能接手。建議在「怎麼用」加一條：認領後當天就推分支（就算還沒做完）；三天沒有新 commit 的 `[~]` 改回 `[ ]`。要全組同意再改「怎麼用」。
- [ ] **O6 發表前更新 `README.md` commit 統計表與 `OOP_DESIGN.md` 數據**：目前 `README.md` 統計停在 11/24、`OOP_DESIGN.md` 停在 610 項測試（現為 1,067 項）。發表前同步更新。


---

## 已完成

- G96a／G96b／G96c／G96f／G96g 頂樓 BOSS 加強（G96d 吐腐蝕液、G96e 屍體留在地上還沒做）：**外型**照分鏡 `ch4/07` 重做成土褐色的肉山（駝背、蒼白的肚子、暗紅的撕裂、身上嵌著人臉、巨大的手、綠眼亂髮、肩上發綠光的晶片），畫成 8 倍、約 14 m 高（`BossRules.scale` 2.2 → 8；原本寫的 44 倍約 80 m、身體半徑 15 m，比 33 m 寬的頂樓還大，沒有照做）；`HumanoidRig` 的 `part()` 多一個發光參數，超過遠平面的頂點貼在遠平面上不被切掉。**血量** 2400 → 24000（2 人 38400、3 人 52800；48000 模擬下來單人步槍全中也要 9 分多鐘，所以取一半），畫面上方的血條加粗一倍。**不會被擊退、硬直**（`pushScale`、`stunScale` 0），走路 2.2 → 3.6 m/s、第二階段 3 → 4.5 m/s（和玩家走路一樣快），揮擊 40、砸地 50（半徑 7 m）、衝刺 50，冷卻都縮短；蓄力時間留到用走的躲得掉（有測試守著）。**新招式召喚屍潮**（`SummonMove`）：吼叫 1.5 秒後叫出 10 隻（第二階段 14 隻）小殭屍，一半出現在被追的玩家周圍 5～8 m、一半在頂樓的生成點，三成是跑者；開場 3 秒後就用第一次，之後冷卻 20 秒，場上小殭屍最多 24 隻（和第二階段原本的補兵共用上限）；蓄力時地上有綠色的警告圈。招式透過新事件 `ENEMY_SPAWN_REQUESTED` 請場次生殭屍，單機和線上同一條路。瀏覽器實測（Chrome、單機）：出場後衝刺、召喚、砸地、揮擊都會出，站著不動約 20 秒就倒；沒有 `play=1` 的畫面比對 8 張都是 `same`。**沒驗到**：線上只有測試（`BossRoomGame`）沒有實際開房；模型的手臂比子彈打得到的範圍（半徑 2.8 m）寬，打手臂不會中；沒有真人完整打完一場（直接合進 main）
- G89 倒地時收起第一人稱武器：`WeaponHolster`（純數字，0.5 秒放下／舉起）、`DownedHolster` 移動武器自己的小攝影機讓槍沉出畫面，收好後連槍口火光都不畫；單機和線上都接上（線上沒實測）（PR #166）
- G91 第三章貨梯加藍色穿牆外框：`ch3.json` 的 `objective.depotProp`、`DepotHighlight`（燃料沒送滿時顯示，和貨梯標籤同一條規則）、`DepotOutlineView`、`standardOutlines` 的 `depot`（藍色 `RimXrayOutlineShell`，亮度和燃料桶一樣），`fuel`／`fuel_keycard` 都註冊；線上沒在瀏覽器實測（PR #165）
- G90 第二章殭屍生成速度十倍：`ch2.json` 的 `stream.spawnInterval` 1.4 → 0.14 秒，`maxAlive` 不變（PR #164）
- G87 倒地和被撲倒的隊友加紅色外框：`TeammateAlert` 決定、`PushedRimOutlineShell`（骨架模型在 vertex shader 沿法線外推 3.5 cm）、`RemotePlayerViews` 掛上，單機 AI 和線上隊友共用；`LocalSquad` 姿勢多 `pinned`；倒地隊友改成躺著畫（G76 的部分）。線上沒實測（PR #163）
- G86 穿牆高光只留外框、調暗：`RimXrayOutlineShell` 先用模板緩衝把模型本身蓋掉，只畫外圍一圈；`RimScale` 讓外框約 8 cm；燃料和焦點高光透明度 0.3～0.55（原本到 1）；模板緩衝只在 `play=1` 開（關掉時 ch2 畫面不變）；發射台拿掉 `strength: 0.4`（PR #162）
- G84 過關不顯示結算、直接播過場：單機打贏還有下一章的關卡時不顯示勝利畫面和「按 Enter 重新開始」，直接播下一章過場；`PlayerStatus.continues`（由 `ChapterAdvance.leadsOn` 注入）、`VictoryScreen`／`StatusLine` 看它、新的 `ContinueGuard` 擋住 CLICK TO START；最後一關照樣全破結算，線上不變（PR #161）
- G82 倒地時視角看天花板：`DownedView`（純數字）＋`DownedCamera`，倒地 0.6 秒內眼睛從 1.7 m 降到 0.3 m、往上仰 78 度、頭歪 9 度，倒地時滑鼠只能左右 20 度、上下 8 度，救起 0.8 秒站回原本的方向；`PlayerController.viewPose` 掛鉤，單機和線上都接上（線上沒在瀏覽器實測）（PR #160）
- G85 第三章貨梯標記改成固定標籤：和隊友名牌同一個 `NameTag`（`views/tags/`：`TagLook`、`TagSize` 策略），穿牆、螢幕上固定大小（像 5 m 外的隊友名牌），不再放大、脈動，背燃料桶時只有字變金色（PR #159）
- G83 步槍後座力加大：每發上抬 1.8 度（原本 0.9）、左右最多 0.6 度（原本 0.35），連射每秒約往上爬 7 度（PR #158）
- G77 單機 AI 隊友瀏覽器實測：用 Playwright 開真的 Chromium（`play=1&autoplay=1&debug=1`，2 位 AI），情境用 `__gameDebug` 擺好，被驗證的事都走遊戲真正的迴圈、真的 E 鍵和真的換層／換章。**通過**：AI 跟著真人（被殭屍纏住時會落後到約 25 m，打完追回 1～3 m）；AI 的槍聲帶的位置就是開槍那位 AI 的位置（差 0.15 m 以內，左右聲道方向正確；只驗了播放參數，沒有用耳朵聽）；放開滑鼠鎖定後暫停，5 秒內遊戲時間、`BotSquad` 步數、AI 和殭屍位置都不動，繼續後恢復；真人救 AI、AI 救真人、AI 救 AI 都成功；有 AI 倒地時出口不換層、提示「先救起倒地的隊友」，救起來後可以走；有 AI 在場時清路障成功並呼叫一次 `pathFinder.invalidate`，AI 跟著上樓；ch3 上樓三人到在同一點，AI 停幾秒後跟上、沒有卡住；換層（ch3↔ch3_2f、電梯上頂樓）和換章（ch1→ch2）血量、子彈、道具、AI 都帶過去，換章時倒地的那位 AI 照規則以全新狀態開始。**效能**（ch2、75 秒、10～15 隻殭屍）：真 GPU 有視窗的那次 `BotSquad.update` 一步平均 0.13 ms、最慢 1.0 ms，每幀多 0.02 ms，幀時間平均 5 ms，兩個目標都達成；無頭軟體繪圖有一次出現 2 步超過 4 ms（最慢 7.8 ms）。**順手修掉**：有 AI 倒地時在電梯按 E 被拒絕後，「E 搭電梯上頂樓」的提示不會再出現（要走出去再走回來）；原因是 `PromptWidget` 被別的提示蓋過又收掉之後，撿取提示因為文字沒變不重畫，已修並補測試。**沒驗到**：實際聽聲音、用人眼看 60 fps 的手感；清路障在被殭屍攻擊時有一次按住 E 進度到 0.23 就中斷，之後重跑沒有再出現，原因沒找到（直接合進 main）
- G79 線上的 AI 隊友指令「跟著我／守在這裡」：線上按 G（和單機同一個 `SquadOrderKey`）送 `{ t: 'action', kind: 'order' }`，**任何真人都可以下令、對全隊 AI 生效**；server 的 `RoomSquadOrder`（`server/game/`）擁有房間的 `SquadOrder`、用 `SquadOrder.equip` 包每顆腦，`OrderAction` 註冊在 `ActionRegistry`；沒有 AI、AI 自己送、遊戲沒在跑、下令的人死了／倒地／被撲倒、離上次不到 0.5 秒時不算；守的位置取每位 AI 當下站的地方；快照的 player 多 `order`（下過令才有，沒下過令的房間送出的資料和以前一樣），`SnapshotStatus` 抄到 `mates`，`OnlineMode` 加 `SquadOrderWidget`，HUD 和單機同一行；開始、重組、換層、換章回到「跟著我」（直接合進 main）
- G80 線上的「AI 身手」：組隊畫面有 AI 座位時多一排新手／一般／高手（沿用 `SkillPicker`，換成 `RoomSkillChoice`），只有房主在大廳能按，其他人看得到但按鈕停用、寫「由房主選擇。」；新訊息 `bot-skill {skill}`（`BotSkillCommand`，錯誤 `no-room`／`not-host`／`started`／`bad-message`），存在 `Room.botSkill`（預設 `normal`）、每個 `room` 訊息都帶；`SessionRoomGame.botOptionsFor(room)` 交給 `BotSquad`，換層換章維持（直接合進 main）
- G81 單機 AI 控制的小項目：`ChapterTitleCard` 和沒有章節的重新開始畫面（新的 `SoloLobbyScreen`）也寫「帶 N 位 AI 隊友」；`BotSquad.add(id)`，遊戲中加入或請走 AI 時留下來的那位保留原本的腦；被請走的 AI 把手槍、球棒以外的東西留在地上（`LeftBehind`、`LoadoutHolder.release`、`PickupField.place`、事件 `WEAPON_DROPPED`）；單人設定畫面多一顆「不選角色」；分開下令：T 換下令對象（全部 → AI 1 → AI 2），G 對選到的那位切換跟著／守著，V 叫 AI 去準星指的地方守著、或去撿準星指的地上武器（`bots/orders/MateOrder.js` 的 `FollowOrder`／`HoldOrder`／`GoToOrder`／`FetchOrder`、`PointedTarget`、`FetchBehaviour`），HUD 那一行在各做各的時候逐位列出。**沒做**：選角後改開局武器（和 G41「三位主角只差在外觀」的決定衝突，要改先全組決定）（直接合進 main）
- G74 單機 AI 隊友的進階控制（G74a、G74b）：設定畫面可以選 AI 身手（新手／一般／高手，`Settings.aiSkill`）；開始畫面寫「帶 N 位 AI 隊友」；暫停選單可以在遊戲中加入／請走 AI（沒人倒地時，數量寫回設定）；按 G 讓 AI「跟著我」或「守在這裡」（15 m 內的隊友倒地會去救）；有 AI 倒地擋住出口或電梯時，單機顯示「先救起倒地的隊友」。線上沒有指令（見下面的後續項目）。直接合進 main
- G73 單機選角：單人設定畫面多一排「你的角色」（A／B／C），AI 拿剩下的兩位，HUD 頭像和結算「你 · B」跟著出現；只是外觀，不改武器；沒選時和以前完全一樣（`Settings.soloHero`、`SoloHeroes`、`LocalSquad.setHero`）。直接合進 main
- G78 `tools/perf/bench.mjs --teammates N`：多跑一個看不見的單機 session 和 N 位 AI，輸出多 `teammates`（`BotSquad.update` 一步的 mean／p50／p95／max）（`TeammateBenchLoad`）。直接合進 main
- G70 單機的 AI 隊友：「單人模式」先到設定畫面選 0～2 個 AI（`Settings.aiTeammates`，預設 0，AI 算進人數，重新開始、換層、換章、下次開遊戲都記得）；AI 是單機 session 裡真的座位（`LocalSquad`），瀏覽器跑同一套 `BotSquad`／`TeammateBrain`，訊息經 `LocalSeatLink` 進 `RemoteController` 和 `ActionRegistry`（搬到 `web/js/seat/`，server 留 re-export），畫法用 `RemotePlayerViews`；有人倒地不能走出口、清路障或搭電梯（`TeamTravel`，和線上同一條）；到新的一層 AI 站在你旁邊；換層和換章帶血量和武器（`TeamCarry`、`TeammateCarryStore`，換章時倒地的 AI 重新開始）。尚未在真的瀏覽器實測，見 G77。直接合進 main
- G72 AI 子彈不打到燃料桶：`ShotTargets.hazards()` 讓大腦讀得到會炸的桶（`BarrelHazard` 用遊戲真正的命中判定和 `blastRadius`），`BlastSafety` 在射線會先打中、爆炸碰得到隊友或自己的桶時不選那隻、扣扳機前再用現在的視角檢查，只剩那隻時 `ClearLineBehaviour` 橫向走開；`PlayerBrain` 不變；模擬器數 `fuelBlasts`／`aiFuelBlasts`。直接合進 main
- G71 AI 隊友不在隊友旁邊引爆：Exploder 沒點燃時被打死不會爆，所以只擋「已點燃、爆炸碰得到隊友或自己」的那一隻（`BlastSafety`、`PlayerBrain.targetFilter`，sighting 多帶 `type`／`fusing`／`blastRadius`），別的殭屍照打；G50 模擬玩家不變。直接合進 main
- G51 AI 隊友：組隊畫面房主可以「新增 AI 隊友」（最多補滿 3 人，真人加入會頂掉 AI）；AI 是房間裡真的座位，server 用 G50 的大腦（TeammateBrain、BotSquad）只送 input／action，跟著真人、打殭屍、救倒地和被撲倒的隊友，不完成關卡目標；tools/sim 加 --teammates。單機另見 G70（直接合進 main）
- S3 第一章擺模型和打光：模型和三盞暖色燈之前已經擺好；這次補「霧的流動」（眼睛高度 14 片被風吹著走的霧團，一個 mesh）和「遠景剪影」（跟著鏡頭的圓環上畫對面山的稜線和比霧亮一點的天空），都在 `props/ch1/Weather.js`，強度在 `chapters/ch1.json` 的 `ch1FogBank`／`ch1Sky`。`art/style/refs/ch1/` 重拍 10 張，比較寫在 `STYLE_GUIDE.md`。只多 2 個 draw call、124 個三角面；每張 164～261 個 draw call、33～41 萬個三角面、動態燈 4 盞（直接合進 main）
- S8 第三章擺模型和打光：一、二樓放了走廊口、辦公室門、牆面飾條、柱子護角和燒過的燃料桶（有自己的碰撞箱）；燈管可以指定一直亮（`ch3_ceiling_lamp_on`，樓梯口）或會閃（`ch3_ceiling_lamp_flicker`），亮著的燈管下面多一道很淡的光錐；機櫃改成相鄰兩排面對面、走道地上有綠光；頂樓籠子吃一點探照燈的光（探照燈打火箭是上一輪做的）。全部是畫的，動態燈沒有增加。`art/style/refs/ch3/` 重拍 20 張，比較寫在 `STYLE_GUIDE.md`。一樓最多 236 個 draw call／6.5 萬面，二樓 271／11 萬面（接近 300 的上限），頂樓 71／1.2 萬面（直接合進 main）
- S7 第三章資產：這台電腦沒有 Blender，全部用程式產生（`web/js/props/ch3/`），清單 `art/manifest/ch3.json` 每一筆的 notes 寫了對應的 builder，狀態維持 `planned`（沒有 GLB）。燃料桶三種狀態（`Barrels.js`：`fuel_barrel` 約 480 面、`fuel_barrel_smoking`、`fuel_barrel_wrecked`，後兩種只是佈景）；`server_rack` 一格一格的伺服器加會閃的綠燈（每櫃約 350 面，燈共用四個材質）；`cage` 焊接框架、門、鎖盒紅燈（約 1700 面）；`freight_elevator` 補警示條、護欄、樓層燈；辦公室組件 `OfficeKit.js`（`office_kit_wall`／`_door`／`_corner`／`_corridor`，`_window`／`_stairs` 沿用既有的窗和樓梯）；`rocket`、`launch_pad` 上一輪已重做。`assets.mjs check --chapter ch3` 通過（`all` 需要 Blender，跑不了）（直接合進 main）
- S5b 第二章重拍機位：`art/style/refs/ch2/` 12 張（7 張氣氛、`plan`、4 張 `*-dummies`），和 `ch2-greybox/` 同名對照，比較寫在 `STYLE_GUIDE.md`「上了模型和打光之後」；順手把 `lightCone` 從四層改成八層，路燈旁邊看不到一格一格的光錐了；每張 40～76 個 draw call、2.8～3.8 萬個三角面、動態燈 4 盞（直接合進 main）
- G68 撲擊者的小丑狂笑聲：撲擊者走動時偶爾發出小丑般的瘋狂笑聲（OpenGameArt 的 CC0 錄音，`tools/audio/cut_sfx.py` 切成 4 段 `real/pouncer_laugh_*.ogg`，來源在 `CREDITS.md`，`SynthSounds` 有後備）。新 hook `Enemy.canGroan()`，`Pouncer` 只在走動時回 true；`ZombieSounds` 的 `groanEvery: [5, 9]` 讓每隻自己計時，聲音表搬到 `audio/zombieVoices.js`；線上替身記快照的 `pose`（`snapshotPose`），一樣只在走動時笑（PR #156）
- G65 撲擊者殭屍（Pouncer）：新的原創特殊殭屍，保持距離、蹲 0.8 秒預警、6～14 m 直線撲過來壓住玩家（不能走、不能開槍、每秒 8 傷害）；隊友打死或累積 20 傷害打下來，一個人玩 4 秒後自己掙脫，倒地也會放開。`enemies/Pouncer.js`（`extends Enemy`）、`enemies/pouncer/`（`PouncerBrain` 和五個 `PouncerState`，跑在 `core/StateMachine`），玩家這邊是 `player/PinnedState` 狀態效果、`GameSession.canAct`；快照多 `pinned`、`pose`、`lift`，HUD 多「被撲倒了！隊友快救你」，身體在 `play/bodies/pouncerBody.js`；`SPAWN_TYPES` 加權出怪：第一章約 3%（開頭沒有）、第二章約 3.8%、第三章沒有（PR #155）
- G67 隊友被撲倒時提示其他人：隊友被撲擊者壓住時，其他人的畫面上中（事件字卡下面）多一行「（名字）被撲倒了！快支援他」（英文 `{name} IS PINNED - HELP THEM`），好幾人被壓就一人一行；脫困或倒地就消失，被壓的人自己的提示不變。純邏輯 `PinnedTeammates`、`PlayerStatus`／`SnapshotStatus` 的 `pinnedMates`（隊友紀錄多 `pinned`）、新 widget `PinnedAlertWidget`（`SurvivalHud.standard()` 註冊），名字和隊友面板同一個。（PR #157）
- G66 結算畫面每人一欄：過關、輸了和全破畫面在總擊殺下多一排，每位玩家一欄（單機一欄「你」，線上房間有幾人幾欄），四列：擊殺、救起隊友、倒地、最常用武器（開槍／揮／丟次數最多的）。純邏輯 `game/stats/`（`PlayerStats`、事件匯流排 Observer 的 `MatchStats`），新增 `KILL_RECORDED`、`PLAYER_DOWNED`、`PLAYER_REVIVED` 事件；線上 `SnapshotWriter` 在 `game-over`／`victory` 時送 `stats`，`SnapshotStatus.results` 接；`ResultScreen` 的 `hud-result-table`（文字在 `ResultColumns`）；數字只算這一層，和擊殺總數一樣不跨章（PR #154）
- S15 三位主角模型重做：A 黑色短鮑伯頭、長風衣、帶刺鐵絲球棒；B 高馬尾、軍綠外套、彈袋、步槍；C 側剃加辮子、黑皮衣灰帽兜、腿掛槍套、手槍。程式產生（`web/js/play/bodies/heroBody{A,B,C}.js`，共用 `heroBase.js`），用 `heroBodies.js` 註冊，建不出來會退回原本的方塊人；各一個 mesh，1440／1480／1500 個三角面；遊戲裡的隊友和選角卡片共用。線上多人沒有實測
- S5 第二章打光：四盞路燈亮起（鈉燈色光錐和地面光斑，角落兩盞會閃）、三條街尾各有一片遠處火光讓 20 m 外的殭屍變成看得見的剪影、整個廣場有三層會飄的低霧（`props/ch2/Atmosphere.js`）；全部是畫的，真的燈還是三盞警示燈；招牌閃爍和警示燈本來就有；碰撞沒動（PR 待開）
- B34 線上模式按 Esc 時聲音不再整個暫停：新增 `NeverPausePolicy`（永不暫停），`installAudio` 可注入 `pausePolicy`，`OnlineMode` 傳入它，音樂降音量也跟著同一個策略；單人暫停行為不變（PR #148）
- B35 `test/HudLayout.test.js` 的 Boss 血條測試失敗：不是血條位置錯，是 Windows 的 CRLF checkout 讓測試用 `\n` 比對跨行選擇器對不上；測試讀 CSS 時先換成 LF，斷言沒放寬，GAMEPLAY.md 補上血條位置規則（PR #149）
- B31 第二章 `gate` 截圖不穩定：原因是 GLB 按網路順序解析、材質編號每次不同，改成同時下載、按 id 順序解析（`core/inFixedOrder.js`），同一份程式連拍都是 `same`（PR #150）
- G64 第一章清空一區後先安靜 18 秒再開始一批一批來，每批數量和同時上限照人數算：`EncounterZones` 用模擬時間記每區清空的時間，期間 `trickle` 是 `QuietTrickle`（`ZoneRamp` 回 0 隻）；`ZoneSettings` 讀 `ZoneTrickle`（`quietSeconds`、`perExtraPlayer`，沒寫就是 0）；單人每批 4 隻、最多 8 隻，每多一人 +3／+6（3 人 10／20），數值在 `ch1.json` 的 `horde.zones.trickle`，第二、三章不變（PR #153）
- G63 第一章清空一區後改成每 6 秒一批 10 隻、場上最多 20 隻，拿掉「這一區安全了」HUD 提示：`HordeRamp.batch()`（基底 1）、`ZoneRamp` 清空區直接用 `trickle` 的 `maxAlive`／`interval`／`batch`（`ch1.json` 的 `horde.zones.trickle`，`ZoneSettings` 驗 `batch`），`AmbientHordeDirector` 間隔到時一次生到 `ramp.batch()` 隻、滿了或沒點就提早收；`EVENTS.ZONE_CLEARED` 與線上轉發保留（PR #152）
- G47 第一章改成「一區一區清」：`horde.zones` 把路切成五區，`EncounterZones` 看最前面玩家走到哪一區、這區的固定群放完且活著的剩 2 隻以下就算清空（發 `ZONE_CLEARED`，HUD 提示「這一區安全了，往前走」），`ZoneRamp`（`HordeRamp` 的 Decorator）把清空區的隨機細流壓成最多 2 隻、每 6 秒一隻，`AmbientHordeDirector` 沒加判斷；`ZoneSettings`；單機和線上同一套，`EventRelay` 轉給線上玩家；每區群的大小和強度沿用 G54 的 `ambush` 與 `HordeRamp`（PR #151）
- C7e 過場 4 補兩張分鏡：c4_02 火箭全景（5 秒，由左往右搖）、c4_08 老黃被抓（3 秒），`storyboard/ch4` 的舊檔照畫面內容改名成 01–10 對上劇本鏡號；`boss.json` 十鏡齊全，約 32 秒（PR #147）
- C7d 接上 Boss 登場和結局過場的觸發點：Boss 出現時（新事件 `BOSS_APPEARED`）播 `boss.json`、全破前播 `ending.json`；單機才播，線上不播，每段每次進頁面只播一次，播的時候遊戲停住（PR #146）
- G58 頂樓只留 Boss：拿掉 ch3_roof.json 的 stream 區塊（原本被 BossObjective.ownsSpawning 擋住、從沒跑過），測試改成頂樓不湧怪
- S8a 頂樓的火箭、發射台和探照燈：火箭重做（引擎裙、兩節箭身、級間段、整流罩、後掠尾翼、艙門和舷窗、頂端閃燈），發射台加角燈、固定夾、登艙橋、加油管和塔頂閃燈，新道具 `ch3_searchlight` 三盞打在火箭上（光柱是畫的、火箭的亮面是 `greybox.ch3Searchlight.wash`，沒有加真的燈）；碰撞不變
- G62 第三章事件回饋：拿到權限卡、電梯解鎖、Boss 進第二階段各有一張字卡（「拿到權限卡」「電梯解鎖了」「巨型殭屍暴怒了」，中英文）和一個合成短音效（keycard_take／lift_unlock／boss_phase）；HUD 從 PlayerStatus 看值變化（StoryBeat、BeatWatch、StoryBeatWidget、StoryBeatSounds），單機和線上同一條路，不改伺服器。火箭發射到全破之間留給 C7d（PR #<n>）
- G60 權限卡和電梯的穿牆藍色外框與距離提示：新 hook Objective.focusMarker()/focus（hintTarget 預設跟著它），FuelKeycardObjective 依序指向卡、電梯，卡或電梯在別層時指向樓梯（"upstairs"，一樓新文字「上二樓找權限卡」）；快照 focus、FocusMirror、SnapshotStatus 照 focus 查 marker；FocusOutlineViews 依關卡 focusProps 用藍色 XrayOutlineShell 畫下一步的道具（卡、電梯門、樓梯）；刪掉死碼 AccessViews（PR 待開）
- G61 頂樓指引：發射台藍色穿牆外框與距離提示，Boss 倒下後指向老黃要去的位置、再指向發射點；Boss 觸發改成整個發射台（新 marker pad_deck，中心 (2, -18)、r 6.5），triggerReach 不變；沒動 C7d 的過場觸發點（PR 待開）
- C7b 頂樓 Boss 登場過場：`boss.json`，`storyboard/ch4` 的 8 張圖（檔案編號和劇本鏡號錯開一格，照畫面內容命名為 c4_01、c4_03–c4_07、c4_09、c4_10），英文打字機字幕、結尾「最終戰」；`test/CutsceneScripts.test.js` 檢查所有過場腳本；缺 c4_02、c4_08 見 C7e（PR #145）
- C7c 結局過場：`ending.json`，8 鏡英文字幕、結尾「完」卡；分鏡第 08 張（太空人迎接）劇本沒有，不用，第 09 張當最後一鏡（PR #144）
- C7a 第二章→第三章過場：`chapter3.json`，分鏡 c3_01–c3_08 配打字機字幕（只重述劇本鏡頭標題）、結尾章名卡「第三章　總部救人」，`chapters.js` 的 ch3 `opening` 接上；單機過第二章後播，選單選第三章走 `cutscene.html`；c3_07b、c3_09 沒有分鏡先略過（PR #143）
- G38 第三章頂樓 Boss 戰（精簡版）：`ch3_roof` 的巨型殭屍 `Boss`（`BossBrain`、兩階段、重擊與衝撞的地面警示 `telegraph`／快照 `cast`、`BossAdds` 叫小怪）、`BossObjective`（`boss`）、頂部血條（快照 `gauge`）、全破畫面（快照 `finale`），單機和線上（PR 待開）
- S12 第三章權限卡模型和電梯門：`ch3_2f` 的 `keycard_east_office` 桌上放權限卡（`ch3_keycard`）、`elevator_core` 牆上放電梯門和按鈕面板（`ch3_elevator_door`），`Ch3AccessProps`，`AccessPropViews` 讓卡被拿走時消失、門的燈號跟著鎖的狀態變（PR 待開）
- S10 角色模型（老黃部分）：頂樓結局的老黃身體（`bodies/huangBody.js`）與 `HuangFigure`／`HuangView`（躺著、站起來、走路）；Boss 被打倒後老黃跟著走到火箭旁、按指紋發射（`RescueObjective`、`boss_rescue`、快照 `huang`）（PR 待開）
- S10 角色模型（Boss 部分）：頂樓 Boss 的身體（`bodies/bossBody.js`）已在遊戲裡
- G48 第三章權限卡和電梯：`ch3_2f` 東邊辦公室的權限卡（全隊共用的旗標）加二樓樓梯間的電梯，燃料送滿且拿到卡才能搭，上頂樓；通往頂樓的樓梯永遠封死。新增 `game/access/`、`FuelKeycardObjective`（`fuel_keycard`）、`Objective.takeDeparture()`、`level/travelTo`、快照 `access`、（光點已刪，G60 改成穿牆外框）（PR 待開）
- G8q 多人開房選章節與一鍵複製邀請連結（ChapterChoice／ChapterPicker、CreateIntent、TeamLinks、InviteButton／ClipboardWriter）（PR #<n>）
- G8r 多人開局準備安全期（StartGrace／HeldDirector、快照 grace、StartCountdownWidget；暫停標題由 M10 OnlinePauseMenu 完成）（PR #<n>）
- M10 暫停選單補「回到主畫面／離開隊伍」與按鍵一覽（`PauseMenu`／`PauseEntry`／`PauseExits`、`ControlsSheet`）（PR 待開）
- B33 拆解 `Ch3Props.js`：`Ch3Props` 只剩名字對照，builder 依類別搬到 `web/js/props/ch3/`（`Building`、`OfficeFurniture`、`OfficeFixtures`、`Wreckage`、`Stains`、`Lighting`、`Camp`、`TorchAir`、`SetPieces`，共用小工具在 `Shared.js`）；第三章三層改前改後截圖都是 `same`，`npm test` 通過。（PR #142）
- B30 修正殭屍高低差攻擊判定、伺服器房間上限與文件亂碼：新類別 `AttackReach`（數字在 `attackReachSettings.js`，`Enemy.canAttack` 先比腳底高度，高於或低於 1 公尺就打不到；低箱和跳起來還是打得到，高箱打不到，單機和 server 共用），`RoomServer` 加 `maxRooms`（預設 100），超過回 `server-busy`（zh-TW／en 都有訊息），修好 `tools/playtest/README.md` 的亂碼（PR #141）
- G40 狙擊槍右鍵開鏡與穿透：新類別 `ScopeState`（純邏輯，右鍵切換、切槍／換彈／不能行動自動退鏡）、`ScopeView`（FOV 變窄、轉動變慢、圓形鏡框、藏槍模和準星）、`Weapon.scopeZoom`（預設 `null`，`Sniper` 3.5 倍，`WeaponSpecs` 線上也帶著）；右鍵仍是手上物品的第二動作（繃帶治療，狙擊槍開鏡）。新 fire mode `PiercingHitscanFire`（`maxTargets` 10）：一發穿過最多 10 隻殭屍、由近到遠各發傷害、碰到牆或燃料桶就停，只有 `Sniper` 預設使用，伺服器同規則（PR #140）。
- S14 第三章加回火光道具（不像桶子）：新靜態方法 `Ch3Props.campfire`（`ch3_campfire`）：地上一圈燒焦的木板、短而寬的火焰和餘燼，沿用 `greybox.ch3Fire` 的顏色、燈光、閃爍；放在 `ch3` 一樓大廳和 `ch3_2f` 前段空地，各配一個低矮碰撞，沒有高光外框（PR #139）
- G37b 第一章過關判定、距離指引與接續第二章：站在裝甲車旁按 E 上車過關（PR #123），狀態列顯示到車的距離和方向箭頭（`TargetHint`、`Objective.hintTarget`，單機和線上都有）（PR #138）
- G56 燃料桶的高光穿牆：新類別 `XrayOutlineShell`（`OutlineShell` 子類，`depthTest: false`、`renderOrder` 1000）；`standardOutlines.js` 的 `fuel` 改用它，所以第三章燃料桶的外框隔著牆也看得到，武器、彈藥箱、吉普車的外框照常被牆擋，view 裡沒有判斷種類（PR #137）
- G59 第三章貨梯的穿牆標記：貨梯上方一個隔牆也看得到的告示「貨梯：把燃料桶送到這裡」加距離（公尺），背著燃料桶時變金色、放大並脈動，燃料送滿就消失。純邏輯 `game/fuel/LiftMarker`，畫面 `views/FuelLiftMarkerView`，`play/ObjectiveMarkers` 註冊，單機和線上都接上。（PR #135）
- S13 第三章調暗一點：`ch3.json`、`ch3_2f.json`、`ch3_roof.json` 的霧、半球光、曝光往下調，三層平均亮度從 19／17／19 降到 14／13／14，暗處仍看得出桌椅輪廓（PR #136）
- G57 第三章刪掉燃燒鐵桶 `ch3_fire_bin`（玩家會把它誤認成燃料桶，也不該出現在辦公室房間）：移除 `ch3.json`、`ch3_2f.json` 的擺放和碰撞，並刪掉 `Ch3Props.fireBin` 和註冊項；之後另外用 S14 補回不像桶子的火光道具（PR #133）
- G55 可互動的東西改成高光外框、拿掉浮動光球：共用類別 `OutlineShell`（複製模型、放大 5%、只畫背面、單色脈動；純邏輯 `OutlinePulse` 有測試），地上的武器／治療物／投擲物、彈藥箱、第一章吉普車、第三章燃料桶都用它，顏色沿用原本光球的顏色（燃料桶原本沒有光球，新加橘色外框）；`PickupBeacons`、`BeaconPulse` 已刪。外框的 `depthTest`／`renderOrder` 可設定，給 G56 穿牆用（PR #134）
- B32 第二章場地很卡：不是效能，是看不見的牆。四個拒馬的模型和碰撞差 90° 已轉正；四台斜放的廢車碰撞盒改成切片（`collision: "oriented"`、`ObliqueSlices`）；量測工具在 `tools/level/`，原因和數字見 KNOWN_ISSUES 的 B32（PR #130）
- G54 第一章殭屍改成固定生成約 80%＋隨機約 20%：`ch1.json` 新增 `ambush` 區塊（九群沿路固定放，走近 46 m 才放出來、站著不動、靠近 18 m 或被打到整群醒、死光不再補），`AmbushDirector`＋`LayeredDirector` 疊在 `AmbientHordeDirector` 上（隨機的縮成細流、拿掉 `front`），`GuardPost`／`Enemy.guard`，`AmbushSettings`／`AmbushGroup`，單機和 server 同一套（PR #130）
- G52 第三章燃料桶改成被子彈打到才爆炸：`ShotTargets`（`ctx.shotTargets`，子彈能打到的非殭屍目標登記處）、`FuelBarrelTargets`，`HitscanFire` 只問登記處；殭屍打到背桶的人不爆，隊友的子彈可以打爆背上的桶（PR #130）
- G53 第三章殭屍減量：三層樓各加 `stream` 區塊（同時最多 8 隻、每 2.2 秒補一隻，原本是波次表、每波乘 10、同時最多 30 隻以上），只改關卡檔，第一、二章不變（PR #130）
- S11 第三章亮度調到和第一章一樣：三層截圖的平均亮度和第一章差在 15% 以內（原本只有第一章的三分之一到五成）；調整 `chapters/ch3.json` 的霧、半球光、曝光、暗角，另外加 `ch3_2f.json`（二樓微調）並讓 `ch3_roof.json` 的霧和曝光自己調，只改第三章（PR #130）
- G39 Exploder 自爆引信：貼近後原地閃紅＋嘶嘶聲 0.7 秒才爆，引信中被打死立刻爆，爆炸傷到範圍內玩家和其他殭屍（可連鎖），線上同步 `fusing`（`FuseState`，PR #132）
- M11 拾取武器與道具名稱走多語系：中文介面顯示「E 拾取 步槍」，線上快照多送 `nameKey`（舊欄位保留）（PR #131）
- G50 像真人的模擬試玩員與快轉模擬：`web/js/bots/`（視野／霧／牆擋的感知、反應時間、瞄準誤差、轉身上限，跟真人送一樣的輸入）、`tools/sim/run.mjs` 一次跑多局輸出過關率與各路段受傷統計，說明在 `docs/tech/SIM_PLAYTEST.md`（PR #129）
- G43 第一章上車改按 E（PR #127）
- G46 子彈打完自動換彈：`AutoReload` 聽 `WEAPON_FIRED`，彈匣空了且有備彈就送 `RELOAD_REQUESTED`，由 `GameSession` 持有，單機和 server 都生效（PR #127）
- G44 第二章持續生怪：新增 `StreamDirector`／`StreamSettings`，關卡檔 `stream` 區塊（同時 14 隻、每 1.4 秒一隻，低於第一章），`game/directors.js` 用註冊表挑 director（PR #127）
- G45 第二章破解進度改成進度條：`HackObjective`（`hack`，`status` 給 `progress`）、`ObjectiveBarWidget` 畫進度條和百分比，線上快照也帶 `progress`（PR #127）
- C6 換章過場：第一章上車後在同一頁播第二章過場（`chapter2.json`，分鏡 c2_01–c2_09 配打字機字幕、結尾章名卡），播完或 Esc 跳過就進第二章；`ChapterIntermission`、`ChapterLauncher.enter`（PR #127）
- G42 換章後不用再點一下才開始：換章到達改顯示會淡掉的章節名稱卡，第一次按鍵或點擊（不含 Esc）就鎖滑鼠開打；`ChainStart`、`FirstInputTrigger`、`ChapterTitleCard`（PR #127）
- G37 第一章接第二章：吉普車藍色外框、站在車旁按 Enter 上車過關；贏了直接換下一章並帶走血量、子彈、道具欄，線上全隊一起換；`BoardObjective`、`ChapterProgression`、`ChapterAdvance`（PR #123）
- G37a／玩家回饋加強：物品四色浮動發光、受傷方向整片紅光、受傷音效壓低其他聲音、殭屍近戰傷害下修（PR #119）
- G36b 遊戲背景音樂與整體音量：四首 CC0 配樂、限幅器、平方音量曲線與 `PausePolicy`（PR #118）
- G35b 第一章節奏與難度曲線：`HordeRamp` 路線遞增、體力放開即回、server 衝刺計時修正（PR #117）
- C5 過場新鏡頭：新聞框 `NewsShot`、終端機 `TerminalShot`、任務卡和角色卡 `CardShot`，每鏡可加語音和音效、整段可加配樂，`demo-v2` 示範（PR #115）
- G36 可踩上低矮障礙、跳上 0.8 m 以下的箱子，加上體力系統：衝刺耗體力、用完只能走（PR #114）
- G35 屍潮 v2：殭屍加速、遠處落後的休眠只留紀錄、回頭再喚醒，前方持續補怪，server 找路省時（PR #113）
- G34 手槍平衡：射速放慢、傷害降低、後座力變小，中彈硬直和擊退加大（PR #112）
- G33 手槍後座力：開槍鏡頭上抬再回彈，`RecoilKick`（PR #110）
- C1b 開場過場改用影片鏡頭（15 鏡）（PR #109）
- G32 持續生怪：第一章沿路前後左右一直生、遠遠落後的悄悄收回，所有關卡不再顯示「剩餘 N 隻」改顯示目標；`AmbientHordeDirector`、`DirectionMix`、`ForwardGuide`、`HordeSettings`、`Objective.statusLine`（PR #111）
- C4 影片鏡頭，支援全畫面影片與分割畫面兩側影片（PR #108）
- O5 截圖比對工具：`shots.mjs --root` 和 `compare-branch.mjs` 自動拍基準分支與目前資料夾再比對（PR #107）
- B24 `tools/hud-overlap.mjs` 量測前先關掉暫停畫面，不再誤報彈藥看不見（PR #106）
- G27b 左輪與霰彈槍逐發裝填動畫，支援開槍和切槍中斷（PR #105）
- B19 純邏輯資料夾裡有畫面程式（PR #104）
- G31 殭屍打擊感：噴血、後仰、近戰擊退和停格、鏡頭晃動，`HitReaction` 註冊表（PR #100）
- G28b 電鋸錄音換成 BigSoundBank CC0 錄音，來源和授權寫進 CREDITS（PR #103）
- B25 選角或線上遊戲中重新整理可回原座位並保留角色（PR #102）
- B26 道具拿滿時提示改指向可用的彈藥箱（PR #101）
- G30 換彈一開始就有聲音（PR #95）
- B20 發光材質改用註冊表 `GlowMaterialRegistry`（PR #98）
- B21 四個純邏輯類別補直接測試（PR #97）
- B22 `Ch1Props.js` 依道具種類拆檔（PR #94）
- B23 所有頁面加 data URL favicon（PR #98）
- C1 過場播放器代修、第一章開打前播開場（PR #96）
- M4 玩家名字和遊戲 ID（PR #84）
- M3 語言（PR #83）
- M7 主角模型
- M2 設定（PR #81）
- S10b 殭屍在暗處太亮（PR #80）
- S4 第二章剩餘資產（PR #72）
- M1 主選單（PR #79）
- S9 共用道具（PR #74）
- S2 第一章資產（PR #71）
- T1 自動試玩工具：Playwright bot、錄影、截圖、事件紀錄，用法見 [tools/playtest/README.md](tools/playtest/README.md)（PR #76）
- S10a 殭屍模型（PR #77）
- G29 地上武器用真模型（PR #75）
- D1 OOP 設計總覽（發表用）（PR #73）
- B11a 固定效能測試場景（PR #70）
- G8p 線上武士刀命中時刀光變亮（PR #69）
- B11 品質分級和自動降解析度（PR #68）

- B7 StaticBatcher 按區塊合併（PR #66）
- G8i 遊戲中斷線可以回來：斷線保留位置 60 秒、帶 rejoin token 拿回（PR #61）
- G8n 限制 input 頻率（`InputThrottle`）（PR #61）
- B15 換樓層保留血量、子彈和道具欄，點一下繼續（PR #60）
- G8h 快照補上彈藥箱和飛行中的效果：`crates`、`effects` 欄位，瀏覽器用 `AmmoCrateMirror`、`EffectMirror` 畫冷卻中的箱子、飛行中的手榴彈和汽油彈、燃燒的地面（PR #59）
- G8g 連線防作弊收緊：移動額度跟著時間累積（`MoveBudget`）（PR #58）
- G8l 只有房主能按開始（PR #58）

- B13 武器事件帶子彈數（PR #45）

- G21 腎上腺素（PR #43）

- G17 狙擊槍（PR #42）

- G15 隊友狀態列（PR #41）
- G16b 繃帶的隊友圖示（PR #41）

- G7 倒地和救援（PR #40）

格式：`代號 標題（PR #編號）`。

- C1 C2 過場播放器和完整開場：`web/cutscene.html`，開場 10 張分鏡加打字機字幕和「第一章　找車」標題卡（PR #65）
- G27 左輪和霰彈槍一發一發裝（`RoundByRoundWeapon`），所有槍換彈調慢（PR #86）
- G28 真實音效：合成音效全部換成真實錄音（`web/assets/sfx/real/`）、電鋸換成真實錄音、開槍後有彈殼落地聲（PR #87）
- G5 開始、結束、重開畫面（PR #31）
- G6 第二章過關條件：守住大門 180 秒到開鎖（`Objective` 類別，關卡檔的 `objective`）（PR #32）

- 遊戲骨架：武器、敵人、狀態、商店各一個範例，修好碰撞 #1、#2（PR #6）
- S1 第一章灰盒（PR #8）
- S6 第三章灰盒：一樓、二樓、頂樓三個關卡檔，樓梯間與載燃料的貨梯，樓層切換和擋路的障礙物（PR #11）
- G12 遊戲內介面（HUD）重做（PR #14）
- G1 步槍和霰彈槍（PR #9）
- G2 更多殭屍種類（PR #10）
- B3 B5 B6 B8 引擎小 bug（PR #17）
- B4 `shots.mjs` 某一張逾時不再中斷整批（PR #33）
- B16 截圖比對容許軟體繪圖雜訊：`tools/art/compare.mjs`（PR #34）
- B14 暫停時聲音一起停（PR #35）
- B12 `Emitters.addAnimation`，章節道具不再碰內部陣列（PR #36）
- B9 `mood.json` 的 `woods_right` 出生點移出 `tree_56`（PR #37）
- B2 開發伺服器不再讓 8.3 短檔名讀到隱藏檔（PR #38）
- O1 README 的 commit 統計表更新到 2026-11-20（PR #39）
- G3 波次設計（PR #15）
- G4 商店：取消，改成地上撿（PR #16 關閉不合併）
- G41 三位主角選角差異化被動與倒數計時：取消（12/6 使用者決定不做，三位主角只差在外觀）
- G11 地上撿武器和開局裝備：手槍（無限備彈）、球棒、主武器格換槍，地上的槍有高光邊框（PR #18）
- G14 道具欄 7 格、滾輪切換、右側側邊欄（PR #19）
- G23 衝鋒槍、左輪，地上的槍位置固定、內容隨機（PR #20）
- G16 G20 繃帶、手榴彈、燃燒瓶，地上的治療物和投擲物點；跳躍、槍的後座力（PR #20）
- G18 G19 G13 武士刀、鏈鋸（每個場景 2 個近戰點）、彈藥箱（每個場景 3 個）；投擲物會傷到自己和隊友（PR #20）
- G24 武士刀刀光：揮刀時畫面有一道弧形刀光，打到更亮更粗；`SlashStyles` 註冊表讓之後的近戰也能用（PR #24）
- G25 其他武器的第一人稱模型：`play=1` 時十一把武器都看得到，換武器會切換，開槍有後座和火光、換彈和揮砍有動作；沿用 G9 的 `WeaponRig`、`WeaponView`、`Clip`（PR #25）
- G9 武士刀刀身與刀光同步（PR #67）
  - G25 已涵蓋舊分支 `feat/weapons-art` 的第一人稱武器成果，PR #67 完成 G9 剩餘的同步工作。
- G26 拿掉商店和金錢（PR #30）
- B10 抗鋸齒（PR #44）
- G10 音效（PR #21）
- G22 殭屍數量 ×10、速度 ×2（PR #23）
- O2 README 的 commit 統計表更新到 2026-11-24（PR #46）
- B16 矮視窗的道具欄不再蓋到彈藥；`tools/hud-overlap.mjs` 檢查六種尺寸（PR #47）
- G8a 房間 server：隊伍編號、建立／加入／離開／開始、訊息驗證、`server/main.mjs`（PR #49）
- G8c 瀏覽器端連線類別：`NetClient`、`ServerClock`、`SnapshotBuffer`、`InputSender`（PR #48）
- G8b 單機和 server 共用的 `createSession()`；遠端 controller 的規則寫在 GAMEPLAY.md（PR #50）
- B1 旋轉、縮放的道具碰撞盒跟著變大；`footprint` 欄位（PR #51）
- B17 車輛模型的碰撞盒包住整台模型：manifest 記 GLB 量的 `footprint`，ch2 的卡車、廂型車、停著的車照抄（PR #57）
- B18 第一章車輛替身的碰撞盒貼合車身（PR #64）
- G8d server 跑遊戲：`SessionRoomGame`、`RemoteController`、開槍倒回時間、快照和事件轉送（PR #52）
- G8k Online exits and obstacles: server-owned E, shared collision/navigation updates, room transitions, health/loadout carry-over and rejoin consistency; 578 tests and 8 ch2 screenshots same (PR #62)
- G8e 瀏覽器接上連線：隊伍開始畫面和房間、`OnlineMode`（本地預測、快照插值、殭屍方塊和隊友膠囊、事件轉成單機事件）、連線時第二章警示燈降到 1（PR #54）
- G8f 部署準備：一個 port 送網頁、`/health` 和 WebSocket（`server/http/`），game server 送出的網頁自動連自己、`Dockerfile`、`fly.toml`（東京）、`render.yaml`（新加坡）、`npm start`、`tools/net-latency.mjs`（PR #55）
- G8o Teammate positional chainsaw loops and reload audio; per-player moving mixes and lifecycle cleanup (PR #63)
- G8j 聽得到隊友的槍聲：`TeammateWeaponSounds` 在隊友的位置播他那把武器的槍聲（左右聲道、60 m 衰減），自己的槍不會播兩次（PR #56）
- S9 共用道具（PR #74）
- M9a 主選單、多人入口、組隊房間改版：左欄排版加第二章大門主視覺、琥珀色焦點、按鍵提示，`MenuEntry`、`KeyHints`、`TeamSeats`、`SeatCard`（PR #85）
- M5 開場標題動畫：黑底、雜訊、MVIDIA 招牌閃爍、標題，8.5 秒、任意鍵跳過；`IntroTimeline`、`SignFlicker`、`IntroGate`、`IntroScreen`（PR #89）
- M6 單人選章節：三張章節卡片、選完直接開打或換關卡，有過場就先播；`ChapterCatalog`、`ChapterLauncher`、`ChapterOpenings`、`ChapterTicket`、`ChapterSelectScreen`、`ChapterStartScreen`（PR #90）。PR #65 合併後要把 `web/js/level/chapters.js` 第一章的 `opening` 改成 `'opening'`
- M8 多人選角：房主按開始後三人各選一位主角，server 裁定不重複（`StartGate`、`HeroSelectGate`、`HeroPicks`、`pick` 訊息），`HeroSelectScreen`、`HeroCard`、`HeroPortrait`；隊友模型和 HUD 頭像跟著選的角色（PR #91）。正式頭像等 kyle 畫好後換掉 `HeroPortrait`
- M9b 設定分頁（一般、操作、音訊、畫面）、靈敏度顯示成倍率、戰鬥 HUD 排版（任務倒數在上、自己和隊友的生命在左下、武器和彈量在右下、倒地有標記加文字）；`TabStrip`、`SensitivityScale`（PR #92）
- G49 第三章收集燃料（開工時叫 G38、後來叫 G47，都和 main 後來的項目撞號，改成 G49）：靠近燃料桶按 E 背起（一次一桶、變慢），被打到爆炸作廢，背到一樓貨梯按 E 放進去，HUD「燃料 n / 10」，進度跨樓層保留，送滿後任務文字換成下一步，湊不滿就 Game Over；單機和線上。`FuelRules`、`FuelBarrel`、`FuelDepot`、`FuelField`、`FuelProgress`、`FuelObjective`、`TallyWidget`、`ObjectiveCarryStore`、`FuelMirror`、`FuelBarrelViews`、`ObjectiveViews`。後面的流程用 `FuelProgress.fromJSON(objective.carryState()).complete` 讀「送滿了沒」（PR #124）。之後補上：背著桶子時 HUD 顯示「背著燃料桶」（`CarryWidget`、`CarryNotice`、`Objective.carriedBy`），撿取距離加長到 1.3 m 並只在 `FuelRules.js` 調整。

- [x] B27: Vendor Three.js 0.128.0 locally with examples/jsm and MIT license; verified by PR #122.
- [x] B28: Start / at ch1 with play=1 while preserving invite query parameters; gate play shortcuts and limit KeyB to debug mode (PR #122).
- B36 第一章抓 bug：被撲擊者壓住的人不能上吉普車、也不再顯示「按 E 上車」（`BoardObjective.isInside`）。直接合進 main
- B37 第二章抓 bug：過關時本人倒地，還站著的 AI 隊友照樣帶裝備到下一章（`ChapterAdvance`、`PartyCarryStore`）；持續生成的殭屍不會出現在站在生成區的玩家 3 m 內（`StreamDirector.nearPlayer`，第三章一樓和二樓也受惠）。直接合進 main
- B38 第三章抓 bug：線上從二樓帶桶子下樓送滿後，一樓貨梯的標籤和藍框會收掉（`FuelMirror.applySnapshot` 讀 server 的 `tally`）。直接合進 main
- G101 第三章燃料全部放一樓：`ch3_2f` 的 8 桶（fuel_13～fuel_20，marker 和模型）搬到 `ch3` 一樓，位置用碰撞和尋路挑過（離其他桶至少 7.5 m、不在殭屍生成點和燒過的桶旁邊），總數仍是 20 桶；二樓只剩權限卡和電梯。直接合進 main
- G95 權限卡藏起來：拿掉 `beacon: true` 和 `scale: 3`，卡從辦公室中間的桌上移到南邊角落、翻倒的桌子後面的地上（從辦公室門口看不到）；燃料送滿後仍有 G86 的穿牆外框。直接合進 main
- G94 第三章二樓殭屍多一點：`ch3_2f` 的 `stream` 同時存活 8 → 12、生成間隔 2.2 → 1.4 秒。直接合進 main
