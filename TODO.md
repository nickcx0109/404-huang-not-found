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
- [ ] **G27b 一發一發裝的動畫**（等 G27）
  - 內容：現在左輪、霰彈槍的換彈動畫還是一整段，被拉長或縮短到剩下的時間。改成「打開 → 每發一個循環 → 關上」，聽 `ROUND_LOADED` 推進；裝到一半開火時直接收回。
- [ ] **G28b 電鋸錄音的來源和授權**：`chainsaw_*.ogg` 剪自 Tomas Herudek「Chainsaw revving in distance」，下載的網站和授權沒記到，`web/assets/sfx/CREDITS.md` 寫「待確認」。找到後補上；授權不能用就換掉。
- [ ] **G30 換彈一開始就有聲音**：現在彈匣換彈的聲音（`reload`）在 `WEAPON_RELOADED`，也就是換完才播，換彈中間是安靜的。`WEAPON_RELOAD_STARTED` 已經有了（帶 `duration`），可以在開始時播退彈匣，結束時播上膛。改 `audio/WeaponSounds.js` 的事件和 `installAudio.js` 的 `WEAPON_CUES`，音檔用 `tools/audio/cut_sfx.py` 從 BigSoundBank 的 Gun loading／Pistol cocking 再剪；隊友那邊（`TeammateWeaponSounds`）一起改。加測試。
- [ ] **G31 殭屍的打擊感（槍和近戰）**：現在子彈或刀打中殭屍只有 0.14 秒的受擊動作（`play/zombieMotion.js` 的 `ZOMBIE_TIMING.hit`，`EnemyViews` 聽 `ENTITY_DAMAGED`），看起來像沒打到。要做出「打中了」的感覺：
  - 噴血：命中點噴一小團血霧和血滴，打頭更多、往子彈方向噴；地上或牆上留一點血跡，幾秒後淡掉（數量有上限，見 PERFORMANCE_PLAN）。做成新的效果類別（例如 `effects/BloodSpray.js`）聽事件產生，不寫進敵人或武器邏輯。
  - 踉蹌：被打中時停頓或往後退一小步，傷害越大退越多，霰彈槍近距離可以打退；爆頭時頭往後仰。邏輯部分（停頓多久、退多遠）放在 `enemies/` 用 Strategy 或註冊加（例如 `HitReaction`），要有測試；畫面部分放 `play/`。Tank 這類重型殭屍退得少或不退。
  - 近戰（武士刀、球棒、電鋸）也要有：武士刀砍中要有重擊感，殭屍明顯往後退一步、身體往後仰，打中瞬間畫面停一下（hit stop，約 0.05 秒）再加一點鏡頭震動；球棒退得更遠，電鋸是持續頓住、慢慢往後推。退多遠照武器登記（和 `SlashStyles` 一樣用註冊表），不在武器類別裡寫 `if`。
  - 線上：踉蹌在 server 算、跟著快照同步；血是純畫面，由各自的瀏覽器聽轉送來的 `ENTITY_DAMAGED` 產生。
  - 沒有 `play=1` 時畫面不變；截圖比對要過。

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

- [ ] **B19 純邏輯資料夾裡有畫面程式**：AGENTS.md 說 `game/`、`weapons/`、`pickups/` 不依賴 DOM，但 `game/installGameplay.js` 用了 `window`、`document`（鍵盤、滑鼠鎖定、`__gameDebug`），`weapons/WeaponRig.js`、`WeaponModel.js`、`weapons/models/`、`pickups/AmmoCrateViews.js`、`WeaponPickupViews.js`、`standardPickupModels.js` 用了 Three.js。把它們搬到 `play/` 或新的 `views/` 資料夾（`installGameplay` 拆成純設定和接瀏覽器的兩半），讓資料夾規則名符其實；只搬檔案和 import，不改行為，`npm test` 和截圖比對要過。
- [ ] **B20 `ModelLibrary.glowMaterial` 用 `switch` 判斷種類**：違反「不在既有類別加 `switch`」。改成註冊表（`glow_<kind>` → 材質工廠），新的發光種類只加一行註冊。
- [ ] **B21 沒有直接測試的純邏輯類別**：`pickups/PickupInteraction.js`、`weapons/MeleeSweep.js`、`weapons/ThrowFire.js`、`weapons/Throwable.js` 只透過子類或整局測試間接跑到。AGENTS.md 要求每個類別都有自己的測試，各補一個（命中範圍、牆擋、丟出位置、數量用完）。
- [ ] **B22 `props/Ch1Props.js` 有 4000 多行**：一個檔案放整章道具，難改也容易衝突。照道具種類拆成幾個檔案（車輛、路面、植物……），用 `PropFactory` 的註冊接起來。只搬程式，`node tools/art/shots.mjs --level ch1` 改前改後要 `same`。
- [ ] **B23 每次載入都有 favicon 404**：瀏覽器自己去要 `/favicon.ico`，主控台每次出現好幾行紅字，會蓋掉真的錯誤。`web/index.html`、`web/cutscene.html` 加 `<link rel="icon">`（可以用 data URL，不用新檔案）。
- [ ] **B24** `tools/hud-overlap.mjs` 每個尺寸都回報 `ammo box not visible`：`debug.start()` 之後滑鼠沒鎖住，暫停畫面（M2 的 `PauseHud`）蓋在上面，HUD 元件變成 `visibility: hidden`，工具就判定彈藥看不見。位置的數字是對的（各尺寸彈藥和道具欄都沒重疊），壞的只有「看不看得見」這個檢查。修法：量之前先把 `.hud-pause` 藏起來，或檢查改成只看位置。
- [ ] **B25** 線上遊戲中（或選角中）按重新整理就回不了隊伍：頁面關閉時 `installGameplay` 的 `pagehide` 會呼叫 `OnlineMode.dispose()`，它送出 `leave`，server 就把座位拿掉；重新載入後用 token 加入會被拒絕（`started`），票也被清掉。G8i 的重連因此只對「連線中斷」有效，對「重新整理」無效（`OnlineHost` 開頭的註解說重新載入可以回來，和實際行為不一樣）。要不要改成頁面關閉時只斷線、不送 `leave`（座位保留 60 秒），要大家決定：這樣關掉分頁的人也會在隊伍裡多留 60 秒。

## 其他

- [ ] **C3 過場接上遊戲流程**：第一次開始遊戲先播開場，播完進第一章；章節之間播對應的過場（過場 2 到 5 的腳本要先做）。看要從大廳進 `cutscene.html`，還是讓 App 在換關時先導過去。
- [ ] **C4 影片鏡頭**：組員把分鏡做成影片後，加一個 `VideoShot`（繼承 `Shot`、在 `ShotTypes` 註冊），JSON 用 `{ type: "video", video }`；分割畫面的兩邊也要能放影片。
- [~] **C1 過場播放器**：在遊戲裡播劇情過場（`docs/story/cutscenes/`），先做開場打電話那段：老黃、三人接電話、斜切分割畫面（左邊三人、右邊老黃）加打字機字幕。鏡頭種類用繼承和註冊加（圖片、分割畫面），內容放 JSON；打字機和時間軸是純邏輯，要有測試。（進行中：@big0527，分支 feat/cutscene-player）
- [ ] **O3 清掉已合併的遠端分支**：GitHub 上 90 個分支裡有 81 個已經合進 main。列出來給大家確認後刪掉（`git push origin --delete <分支>`），每個人本地再 `git fetch --prune`。之後 PR 合併時勾「刪除分支」。
- [ ] **O4 認領太久沒動要放回來**：G27、G28 曾經掛「進行中」九天，但分支一直沒推，別人看不到也不能接手。建議在「怎麼用」加一條：認領後當天就推分支（就算還沒做完）；三天沒有新 commit 的 `[~]` 改回 `[ ]`。要全組同意再改「怎麼用」。
- [ ] **O5 截圖比對工具只能拍目前資料夾**：`tools/art/shots.mjs` 用自己所在的位置當專案根目錄，要比對「main」和「我的分支」得另開 worktree，還要把 `node_modules` 連過去，agent 很容易拍成兩次同一份。加一個 `--root <資料夾>` 參數，或寫一個 `tools/art/compare-branch.mjs <分支>` 自動拍 main 和目前分支再比對。


---

## 已完成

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
