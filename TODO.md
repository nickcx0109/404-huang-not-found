# TODO

這份清單是專案唯一的待辦清單。沒有固定分工：想做事的人（或他的 agent）從這裡挑一項來做。

## 怎麼用

1. **挑一項。** 從上往下挑第一個還是 `[ ]` 的項目。已經標 `[~]` 的有人在做，跳過。agent 挑好之後先跟使用者說要做哪一項，使用者同意再開工。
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
- [~] **G37 第一章接第二章**：第一章吉普車外框藍色高光、站在旁邊按 Enter 上車才過關；贏了一章直接換到下一章（下一章有過場腳本就先播），血量、子彈、道具欄帶過去；線上全隊一起換。（進行中：@big0527，分支 feat/chapter-chain）
- [ ] **G38 第三章做完整**：照 `docs/story/chapter-3.md` 做過關條件（燃料桶、權限卡、搭電梯到頂樓，現在三層樓都沒有 `objective`，會無限打下去）和打完最後一章的全破畫面（現在停在一般的勝利畫面）。第二章贏了已經會自動換到第三章（G37 的 `ChapterAdvance`、`SessionRoomGame.nextChapter`），不用另外接。
- [ ] **C3b 線上換章也播過場**：G37 的線上換章是 server 直接換關、各瀏覽器重新載入，不播 `opening`。要讓全隊一起看過場（誰先看完、要不要等大家）再做。
- [ ] **C6 換章過場：分鏡配打字機字幕**（等 G37 合併）：第一章上車後，播第二章的過場，用分鏡圖加字幕，字幕照第一章開場的打字機風格（`web/assets/cutscenes/opening.json` 的 `captions`）。
  - 素材：分鏡在 `docs/story/cutscenes/storyboard/ch2/`（c2_01–c2_04、c2_06–c2_09，缺 c2_05、c2_10–c2_13），每鏡的內容和秒數在 `docs/story/cutscenes/script.md`「過場 2」，最後一鏡的字幕是「第二章　堅守陣地」。分鏡是 1672×941 的 PNG，一張約 3 MB，要轉成 webp 放進 `web/assets/cutscenes/`，參考 `c1_city.webp` 的 `image` 鏡頭寫法。
  - 怎麼接：腳本存成 `web/assets/cutscenes/<名字>.json`，在 `web/js/level/chapters.js` 第二章的 `opening` 寫那個名字，G37 的 `ChapterAdvance` 換章時就會先播。建議改用 `cutscenes/playCutscene.js` 直接在第一章頁面播（玩家剛按過鍵，聲音放得出來），播完再換頁，不要跳到 `cutscene.html`。
- [ ] **G39 換章後不用再點一下才開始**（等 G37）：現在進第二章會停在「第 2 章　堅守陣地／點一下開始」，打斷沉浸感，要改成直接接著打。注意：瀏覽器規定鎖定滑鼠（`requestPointerLock`）一定要在使用者按鍵或點擊之後，換頁後沒辦法自動鎖。可行做法：到達時不顯示開始畫面，改在玩家第一次按鍵（例如按 W 往前走）時就鎖滑鼠開打；或讓過場的最後一下按鍵直接接上（要先做到換章不換頁）。起點：`play/installGameplay.js` 的 `runStarts`、`play/RunStarts.js` 的 `ChapterStart`。
- [ ] **G40 第一章上車改按 E**（等 G37）：G37 做的是站在吉普車旁按 Enter，改成和撿東西一樣按 E。改 `player/PlayerCombat.js`（E 同時送 `OBJECTIVE_REQUESTED`，拿掉 Enter 那段）和 `prompt.board` 的字串（中英文），`BoardObjective` 不用改。
- [ ] **G41 第二章改成持續生怪，密度比第一章低**：現在第二章用波次表（`TimedWaveDirector`，數量 ×10），波次之間會停。改成像第一章一樣一直來，但同時在場的數量和生怪頻率都比第一章（`ch1.json` 的 `horde`：`maxAlive` 26、`spawnInterval` 0.8）低。第二章是守點，殭屍要從三個入口（`ch2.json` 的 `spawns.zombies`）來，不適合直接套第一章沿路生怪的 `AmbientHordeDirector`；建議新增一個從出生區持續生怪的 `WaveDirector` 子類（`openEnded` 回傳 true），關卡檔加一個區塊，在 `game/createSession.js` 用註冊表挑 director，不要再加 `if`。
- [ ] **G42 第二章破解進度改成進度條**：現在畫面上方是「大門開啟倒數 2:35」（`HoldOutObjective` 的 `status.seconds`，`ui/hud/ObjectiveWidget.js` 顯示）。改成破解進度條（0–100%），不顯示倒數。建議寫 `HoldOutObjective` 的子類，`status` 給 `progress`，再加一個進度條的 HUD 元件；線上的快照也要帶 `progress`（`server/game/SnapshotWriter.js` 的 `objective()`）。
- [ ] **G43 子彈打完自動換彈**：彈匣打空時自動換彈，不用按 R。建議寫一個聽 `WEAPON_FIRED` 的小類別，`ammo` 變 0、備彈還有時送 `RELOAD_REQUESTED`，交給 Session 判斷，這樣單機和線上（server 也跑 Session）都會生效。近戰武器的 `ammo` 是 null，不受影響。

## 介面與流程

規劃和設計寫在 [docs/tech/MENU_FLOW.md](docs/tech/MENU_FLOW.md)，每一項開工前先讀。順序：M1 先做，M2、M4、M5 等 M1；M3 等 M2；M8 等 M1、M7。

- [ ] **M9c 介面美術素材（kyle 畫）**：正式的漫畫主視覺（1920×1080，換掉 `web/assets/ui/menu-gate.jpg`，程式不用改）、三位主角的頭像（正方形 512 px、透明背景，畫好後讓 `web/js/ui/hud/menu/HeroPortrait.js` 改讀圖片，選角卡片和 HUD 隊友頭像會一起換）。規格見 MODEL_WISHLIST.md「介面美術」和「主角頭像」。

## 場景與美術

開工前讀 [docs/art/CHAPTER_FILES.md](docs/art/CHAPTER_FILES.md)、[docs/art/ADDING_AN_ASSET.md](docs/art/ADDING_AN_ASSET.md)、[art/style/STYLE_GUIDE.md](art/style/STYLE_GUIDE.md)、[docs/tech/PERFORMANCE_PLAN.md](docs/tech/PERFORMANCE_PLAN.md) 第 3.1 節，以及 `docs/story/` 裡那一章的故事。資產要跑 `node tools/art/assets.mjs all --chapter <章>` 通過才能 commit；截圖 JPEG 品質 85、1280×720。回報 draw call 和三角面數。

- [ ] **S3 第一章擺模型和打光**（等 S1、S2）：霧的流動、遠景剪影；重拍所有機位，和灰盒截圖比較。
- [ ] **S5 第二章擺模型和打光**：招牌閃爍、警示燈、霧的流動；重拍所有機位存到 `art/style/refs/ch2/`，和 `ch2-greybox/` 比較。碰撞不要動。順便改善「20 m 外的殭屍只剩很淡的剪影」。
- [ ] **S7 第三章資產**（`art/manifest/ch3.json`）：`office_kit`（牆、門、窗、走廊、轉角、樓梯）、`server_rack`（LED 自發光）、`freight_elevator`、`fuel_barrel` 三種狀態（一般、冒煙、毀損）、`rocket`、`launch_pad`、`cage`。可以拆成幾項分別認領。
- [ ] **S8 第三章擺模型和打光**（等 S6、S7）：閃爍日光燈、機房綠色 LED、探照燈打在火箭上。
- [ ] **S10 角色模型**：Boss、老黃（主角是 M7）。可以再做得更好的模型都列在 [docs/art/MODEL_WISHLIST.md](docs/art/MODEL_WISHLIST.md)。

## 修 bug 與效能

細節和修法方向在 [docs/tech/KNOWN_ISSUES.md](docs/tech/KNOWN_ISSUES.md)。修好就在那份文件標成已修復，並從這裡刪掉。


## 其他

- [ ] **C3 過場接上遊戲流程**：第一次開始遊戲先播開場，播完進第一章；章節之間播對應的過場（過場 2 到 5 的腳本要先做）。看要從大廳進 `cutscene.html`，還是讓 App 在換關時先導過去。
- [ ] **O3 清掉已合併的遠端分支**：GitHub 上 90 個分支裡有 81 個已經合進 main。列出來給大家確認後刪掉（`git push origin --delete <分支>`），每個人本地再 `git fetch --prune`。之後 PR 合併時勾「刪除分支」。
- [ ] **O4 認領太久沒動要放回來**：G27、G28 曾經掛「進行中」九天，但分支一直沒推，別人看不到也不能接手。建議在「怎麼用」加一條：認領後當天就推分支（就算還沒做完）；三天沒有新 commit 的 `[~]` 改回 `[ ]`。要全組同意再改「怎麼用」。


---

## 已完成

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
