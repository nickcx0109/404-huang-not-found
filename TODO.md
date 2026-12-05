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

- [ ] **G55 可互動的東西改成高光外框，拿掉浮動光球**（使用者 12/5 試玩）：地上的武器、治療物、投擲物、彈藥箱、燃料桶現在頭上都有一顆浮動光球（`views/pickups/PickupBeacons.js`＋`BeaconPulse`，`WeaponPickupViews`、`AmmoCrateViews`、`views/FuelBarrelViews.js` 在用），改成和第一章吉普車一樣的高光外框：複製一份模型、放大一點、只畫背面、單色脈動（`views/objectives/ObjectiveBeacon.js` 的 `_shell`，G37）。顏色沿用現在每種東西的光球顏色。把外框做成共用的類別（例如 `OutlineShell`），吉普車和這些東西都用它，不要每個 view 各寫一份。只有 `play=1` 才建立，截圖比對要過。
- [ ] **G56 燃料桶的高光穿牆**（等 G55）：第三章的燃料桶不好找，燃料桶的外框要隔著牆也看得到（外框材質 `depthTest: false`、`renderOrder` 放後面），其他東西的外框照常被牆擋。用設定或子類決定哪些東西穿牆，不在 view 裡寫 `if` 判斷種類。
- [~] **G57 第三章「很像汽油桶、又會發光」的東西要不要刪**（先問再做）：使用者試玩時把一個發光的東西誤認成燃料桶。最可能是 `ch3_fire_bin`（燃燒的鐵桶，`props/Ch3Props.js` 的 `fireBin`，`ch3`、`ch3_2f` 各一個，有火光和燈光）。先在群組確認是不是它、要刪掉還是換成不像桶子的東西（例如改成地上的營火），再動手；刪的話兩層的關卡檔和截圖要一起更新。（12/6 使用者決定：刪掉 `ch3_fire_bin`，房間裡不該擺；之後要另外加回一個不像桶子的火光道具）（進行中：@big0527，分支 feat/ch3-remove-fire-bin）
- [ ] **G58 頂樓只留 Boss，不要屍潮**（和 G38 一起，先跟正在做 G38 的 kyle614 講好）：G53（PR #130）把 `ch3_roof.json` 也加了 `stream` 區塊，所以頂樓一直有殭屍湧上來，但故事是頂樓打超大殭屍 Boss（`docs/story/final-boss.md`）。拿掉頂樓的 `stream`（或改成 Boss 戰自己控制的小怪），一、二樓保留。
- [ ] **G59 第三章貨梯的穿牆標記**：玩家不知道燃料桶要送去哪。在貨梯（`freight_elevator` 道具、`ch3`／`ch3_roof` 的 `objective` 標記）上方放一個隔牆也看得到的標記，樣式參考線上模式隊友頭上的名牌（`play/RemotePlayerViews.js` 的 `label` Sprite，改成 `depthTest: false`），寫「貨梯：把燃料桶送到這裡」和距離；背著燃料桶時更明顯。純邏輯（何時顯示、顯示什麼）放新類別並寫測試，畫面放 `views/`。
- [ ] **G60 權限卡和電梯也用穿牆藍色高光**（等 G48、G56）：G48（權限卡和電梯，kyle614 正在做）完成後，權限卡和要搭的電梯也用 G56 的穿牆外框，顏色用藍色，讓玩家知道下一步去哪。
- [~] **G37b 第一章過關判定、距離指引與接續第二章**（P0）：`ReachObjective` 補上到達 `ch1.json` 終點 `car` marker 的過關判定（單人到達觸發過關或切進 `ch2`；多人全員靠近或按 E 啟動逃生車），HUD 上方狀態列補上剩餘距離或方向提示。起點：`web/js/game/objectives/ReachObjective.js`、`web/levels/ch1.json`、`web/js/ui/hud/StatusLine.js`。完成：單機與線上走到裝甲車皆可正常通關、單元測試覆蓋。（進行中：@big0527，分支 feat/chapter-chain，PR #123 已做過關判定和接續第二章：站在車旁按鍵上車過關、單機和線上都會換到第二章；剩下「距離或方向提示」還沒做）
- [~] **G38 第三章過關目標與頂樓 Boss 戰（精簡版）**（P1）：讓第三章可完整通關並對應故事承諾。在 `ch3_roof.json` 實作 `Boss` 子類（繼承 `Enemy`，配獨立 `BossBrain` 與頂部血條）及 `BossObjective`（打倒 Boss 即救出老黃勝利）；`ch3`／`ch3_2f` 補上簡化目標提示（一路打通至頂樓或收集少量燃料開鎖）。起點：`web/js/enemies/`、`web/js/game/objectives/`、`web/levels/ch3*.json`。完成：第三章單機與線上皆有明確可贏的結算流程，新增類別具單元測試。第二章贏了已經會自動換到第三章（PR #123 的 `ChapterAdvance`、`SessionRoomGame.nextChapter`），不用另外接；最後一章打完目前停在一般的勝利畫面，全破畫面也一起做。（進行中：@kyle614，分支 feat/ch3-boss）
- [ ] **G40 狙擊槍右鍵開鏡（ADS）與手感調整**（P1）：為 `Sniper` 補上右鍵開鏡／縮放 FOV（或透過武器 `secondary`／FOV 介面實作），讓高單發低射速武器符合關卡視距與操作預期。起點：`web/js/weapons/Sniper.js`、`web/js/player/PlayerCombat.js`、`web/js/App.js`。完成：持狙擊槍右鍵可切換縮放與準星、切槍／換彈自動退鏡、無 `play=1` 畫面不變。
- [ ] **G41 三位主角選角差異化被動與倒數計時**（P2）：讓 M8 選角不只是外觀，依 `HEROES` 給予輕量差異（例如 A 近戰傷害 +15%、B 換彈速度 +15%、C 體力上限／恢復 +15%，透過 `DamagePipeline` 與既有效果系統注入），並在 `HeroSelectScreen` 顯示 60 秒即時倒數，避免玩家誤以為選 B 會開局拿步槍。起點：`web/js/game/heroes/heroes.js`、`web/js/ui/hud/HeroSelectScreen.js`。完成：單機／線上規則一致、選角畫面顯示倒數與實際被動說明、附單元測試。
- **G8 線上多人連線**：設計和協定都在 [docs/tech/NETWORK.md](docs/tech/NETWORK.md)，每一項開工前先讀。雲端 Node server 跑 `GameSession`，瀏覽器用隊伍編號加入。相依：G8a、G8b、G8c 可以同時做；G8d 等 G8a、G8b；G8e 等 G8c、G8d；G8f 部署準備之後，G8m 最後。
  - [~] **G8q 多人開房選章節與一鍵複製邀請連結**（P0）：`OnlineLobbyScreen` 建立隊伍時可選第 1／2／3 章（不再綁死目前網址 `?level=`）；`TeamRoomScreen` 顯示目前房間章節，並補上「複製邀請連結」（直接帶 `?join=CODE`）按鈕。起點：`web/js/ui/hud/OnlineLobbyScreen.js`、`web/js/ui/hud/TeamRoomScreen.js`、`web/js/play/OnlineHost.js`。完成：任一網址進入都能開指定章節房間，隊友開邀請連結可直接進房。（進行中：@kyle614，分支 feat/online-chapter-invite）
  - [~] **G8r 多人開局準備安全期與暫停畫面提示修正**（P0）：選角結束進入遊戲後，server 給 3～5 秒開局倒數／暫緩出怪（或等全員就緒），避免玩家還沒點「進入遊戲」取得滑鼠鎖定就被貼臉打死；多人模式按 Esc 時 `PauseHud` 標題改為「選單（線上進行中）」提示不會暫停。起點：`server/game/SessionRoomGame.js`、`web/js/ui/hud/PauseHud.js`。完成：實測雙開選角後有緩衝時間不挨打、附單元測試。（進行中：@kyle614，分支 feat/online-start-grace）
  - [ ] **G8m 實際部署和實測**（最後）：照 README「線上多人」部署到東京（Fly.io，`fly.toml`）或新加坡（Render，`render.yaml`），確認只有一台機器在跑；兩台電腦在不同網路用隊伍編號一起打完第二章，用 `node tools/net-latency.mjs wss://<網址> 50` 記錄延遲（min／median／p95），把延遲和遇到的問題寫進 NETWORK.md「部署」或新的 TODO 項目。
- [ ] **C3b 線上換章也播過場**：G37 的線上換章是 server 直接換關、各瀏覽器重新載入，不播 `opening`。要讓全隊一起看過場（誰先看完、要不要等大家）再做。
  - 素材：分鏡在 `docs/story/cutscenes/storyboard/ch2/`（c2_01–c2_04、c2_06–c2_09，缺 c2_05、c2_10–c2_13），每鏡的內容和秒數在 `docs/story/cutscenes/script.md`「過場 2」，最後一鏡的字幕是「第二章　堅守陣地」。分鏡是 1672×941 的 PNG，一張約 3 MB，要轉成 webp 放進 `web/assets/cutscenes/`，參考 `c1_city.webp` 的 `image` 鏡頭寫法。
  - 怎麼接：腳本存成 `web/assets/cutscenes/<名字>.json`，在 `web/js/level/chapters.js` 第二章的 `opening` 寫那個名字，G37 的 `ChapterAdvance` 換章時就會先播。建議改用 `cutscenes/playCutscene.js` 直接在第一章頁面播（玩家剛按過鍵，聲音放得出來），播完再換頁，不要跳到 `cutscene.html`。
- [~] **G48 第三章權限卡和電梯**（G49 收集燃料已完成，可以開工）：燃料送滿後（`FuelProgress.complete`）到辦公室拿權限卡，用權限卡搭電梯上頂樓；沒送滿或沒有卡時電梯不能用。現在上頂樓走的是樓梯出口（`ch3_2f.json` 的 `to_ch3_roof`），故事設定樓梯被堵死，要改成電梯。規則見 `docs/story/chapter-3.md`。（進行中：@kyle614，分支 feat/ch3-keycard-elevator）
- [ ] **G47 第一章改成「一區一區清」的推進節奏**（P0，Nick 12/5 試玩要求）：現在第一章沿路一直生怪，`FrontDensity` 會把玩家前方 15～50 m 隨時補到 14 隻（`ch1.json` 的 `horde.front`），生怪速度從頭到尾差不多，清掉也馬上補，玩家只能一直往前衝。改成：
  - **每一區開頭有一大群**：沿 `horde.route` 把第一章切成幾區（建議用現有地標分：營地、卡車、小木屋、彎道、最後一段，邊界寫在關卡檔），玩家走近一區時，那一區的殭屍已經在前方（從樹林走出來或原本就在路上），數量明顯比現在多。
  - **清完這區，後面變零星**：這一區的那一群死到剩幾隻（門檻放設定檔，例如剩 ≤ 2 隻）就算「已清空」，之後在這一區只零星生怪（例如同時最多 2～3 隻、間隔 5～8 秒），讓玩家可以停下來撿東西、換彈、慢慢往前推。
  - **走進下一區才再來一大群**，強度照現有 `HordeRamp` 越後面越強（第一區最少，讓玩家適應）。
  - 保留之前定的規則：不從背後生、不在視野裡直接生出來、從樹林走出來（`DirectionMix`、`HordeSight`、`FoliageCover`）。
  - HUD 可選：清空一區時上方提示一下（例如「這一區安全了，往前走」）。
  - **G54 已經做了的部分**（G47 接著做時不用重做，也不要擋到它）：第一章 `front`（把前方補到 14 隻）已經拿掉，`ch1.json` 的 `horde` 縮成細流（`maxAlive 6`、每 4 秒一隻），大部分殭屍改成 `ambush` 區塊裡九群固定的（走近 46 m 才放出來、站著不動、靠近 18 m 或被打到整群醒、死光不再補，`AmbushDirector`、`GuardPost`，見 GAMEPLAY.md〈G54〉）。所以「每區開頭一大群」「清完後只剩零星」大半已經是這樣；G47 還要補的是：區的邊界和「清空」判定（`EncounterZones`）、清空後把那一區的隨機細流再壓得更低、HUD 提示、每區強度照 `HordeRamp` 調。可以把 `ambush.groups` 依區分組，或讓 `EncounterZones` 讀 `AmbushGroup` 的 `done` 狀態當「這區的群放完了」。
  - **做法**：新類別處理「區」的狀態（例如 `EncounterZones`：目前在哪區、這區的群生了沒、清空了沒），由它決定 `FrontDensity` 的目標和生怪間隔，不在 `AmbientHordeDirector` 裡加 `if`；數值都放 `ch1.json` 的 `horde`，第二、三章不受影響。線上由 server 的 Session 決定，單機和線上規則一樣。
  - **起點**：`web/js/game/AmbientHordeDirector.js`、`web/js/game/horde/FrontDensity.js`、`web/js/game/horde/HordeRamp.js`、`web/js/game/horde/HordeSettings.js`、`web/levels/ch1.json`、`docs/tech/GAMEPLAY.md`。
  - **完成**：單機和線上各實際走一遍第一章：每區進去先遇到一大群，清完後只剩零星幾隻、可以停下來；進下一區再來一群；`npm test` 通過，區的狀態切換有單元測試；規則寫進 GAMEPLAY.md。
- [ ] **G51 AI 隊友（玩家可以新增 NPC 隊友）**（P2，等 G50）：把 G50 的玩家大腦接到真的隊伍座位上，單人或人數不足時可以在組隊畫面按「新增 AI 隊友」，它跟著玩家走、幫忙打殭屍、會救倒地的隊友。由 server（或單機的 Session）跑大腦，不另外寫一套規則。起點：G50 的大腦、`server/game/SessionRoomGame.js`、`web/js/ui/hud/TeamRoomScreen.js`。

## 介面與流程

規劃和設計寫在 [docs/tech/MENU_FLOW.md](docs/tech/MENU_FLOW.md)，每一項開工前先讀。順序：M1 先做，M2、M4、M5 等 M1；M3 等 M2；M8 等 M1、M7。

- [~] **M10 暫停選單補「回到主選單／離開隊伍」與操作按鍵速查表**（P0）：在 `PauseHud` 加入單人「重新開始／回到主選單」與多人「離開隊伍」按鈕，並在 `SettingsScreen`「操作」分頁（或暫停側欄）列出完整按鍵對照（WASD、Shift、Space、左鍵、右鍵治療隊友、R、E、F、1–7／滾輪、Esc）。起點：`web/js/ui/hud/PauseHud.js`、`web/js/ui/hud/SettingsScreen.js`、`web/js/i18n/locales/`。完成：單機與線上皆可從暫停畫面乾淨退出，中英雙語完整，無殘留監聽或舊房間座位。（進行中：@kyle614，分支 feat/pause-menu）
- [ ] **M9c 介面美術素材（kyle 畫）**：正式的漫畫主視覺（1920×1080，換掉 `web/assets/ui/menu-gate.jpg`，程式不用改）、三位主角的頭像（正方形 512 px、透明背景，畫好後讓 `web/js/ui/hud/menu/HeroPortrait.js` 改讀圖片，選角卡片和 HUD 隊友頭像會一起換）。規格見 MODEL_WISHLIST.md「介面美術」和「主角頭像」。

## 場景與美術

開工前讀 [docs/art/CHAPTER_FILES.md](docs/art/CHAPTER_FILES.md)、[docs/art/ADDING_AN_ASSET.md](docs/art/ADDING_AN_ASSET.md)、[art/style/STYLE_GUIDE.md](art/style/STYLE_GUIDE.md)、[docs/tech/PERFORMANCE_PLAN.md](docs/tech/PERFORMANCE_PLAN.md) 第 3.1 節，以及 `docs/story/` 裡那一章的故事。資產要跑 `node tools/art/assets.mjs all --chapter <章>` 通過才能 commit；截圖 JPEG 品質 85、1280×720。回報 draw call 和三角面數。

- [ ] **S13 第三章調暗一點**（使用者 12/5 試玩：S11 調太亮了）：S11（PR #130）把第三章平均亮度從 7 拉到 19（第一章 18.2），現在又偏亮。改 `art/style/chapters/ch3.json`、`ch3_2f.json`、`ch3_roof.json` 的霧、半球光、曝光，往下調一些（例如平均亮度 12–15，暗處仍看得出桌椅輪廓）。用 `node tools/art/shots.mjs --level ch3 --format png --out <資料夾>` 拍前後，算平均亮度寫在 PR，並附前後截圖讓使用者選。
- [ ] **S14 第三章加回火光道具（不像桶子）**：G57 把 `ch3_fire_bin`（燃燒的鐵桶）刪掉了，因為它長得像燃料桶，玩家會誤認，而且辦公室房間裡不該有。之後第三章要補回一個火光或光源，但不能像桶子，例如地上的小營火、燃燒的雜物堆，位置放在辦公室房間外面（走廊、大廳、碎裂的窗邊之類）。可以沿用 `art/style/chapters/ch3.json` 現成的 `greybox.ch3Fire`（顏色、燈光、閃爍），新道具寫成 `Ch3Props.js` 裡的新靜態方法並註冊，再放進 `ch3.json` / `ch3_2f.json`；火光要在畫面中看得出來是火，但不會被當成可互動的東西。
- [ ] **S3 第一章擺模型和打光**（等 S1、S2）：霧的流動、遠景剪影；重拍所有機位，和灰盒截圖比較。
- [ ] **S5 第二章擺模型和打光**：招牌閃爍、警示燈、霧的流動；重拍所有機位存到 `art/style/refs/ch2/`，和 `ch2-greybox/` 比較。碰撞不要動。順便改善「20 m 外的殭屍只剩很淡的剪影」。
- [ ] **S7 第三章資產**（`art/manifest/ch3.json`）：`office_kit`（牆、門、窗、走廊、轉角、樓梯）、`server_rack`（LED 自發光）、`freight_elevator`、`fuel_barrel` 三種狀態（一般、冒煙、毀損）、`rocket`、`launch_pad`、`cage`。可以拆成幾項分別認領。
- [ ] **S8 第三章擺模型和打光**（等 S6、S7）：閃爍日光燈、機房綠色 LED、探照燈打在火箭上。
- [~] **S10 角色模型**：Boss、老黃（主角是 M7）。可以再做得更好的模型都列在 [docs/art/MODEL_WISHLIST.md](docs/art/MODEL_WISHLIST.md)。（進行中：@kyle614，分支 feat/boss-huang-models）
- [~] **S12 第三章權限卡模型和電梯門**：`ch3_2f` 的 `keycard_east_office` 桌上放權限卡模型、`elevator_core` 牆上畫電梯門和按鈕面板（現在只有 `play=1` 的光點）。G48 已經把邏輯和 marker 做好，這一項只做畫面。（進行中：@kyle614，分支 feat/ch3-access-models）

## 修 bug 與效能

細節和修法方向在 [docs/tech/KNOWN_ISSUES.md](docs/tech/KNOWN_ISSUES.md)。修好就在那份文件標成已修復，並從這裡刪掉。

- [ ] **B31 第二章 `gate.png` 截圖比對不穩定**：同一份程式拍兩次也會 `DIFF`（`node tools/art/compare-branch.mjs --level ch2 --shots gate`，main 對 main 連跑三次都是 DIFF，約 100–300 px、最大差 14–24，在畫面中間 509,257–791,484 一帶），每次改第二章都要重拍確認。找出那一帶在動的東西（警示燈、招牌閃爍、霧或粒子的時間沒固定），讓截圖模式下固定住，改完 main 對 main 連拍幾次都要 `same`。

- [ ] **B30 修正殭屍高低差攻擊判定、伺服器房間上限與文件亂碼**（P2）：`Enemy.canAttack` 加入垂直高度差檢查（避免跳上箱子仍被隔空打或變成無敵安全點）；`RoomServer` 加 `maxRooms` 上限防止記憶體無限增長；修補 `tools/playtest/README.md` 第 16 行亂碼，並視時間拆解 1,877 行的 `Ch3Props.js`。起點：`web/js/enemies/Enemy.js`、`server/RoomServer.js`、`tools/playtest/README.md`。完成：單元測試覆蓋高低差與房間上限。


## 其他

- **C7 其餘章節過場**（照 C6 第一章→第二章的做法，可以三個人分開認領）。做法：
  - 分鏡在 `docs/story/cutscenes/storyboard/<章>/`（PNG，1672×941），每鏡內容和秒數在 `docs/story/cutscenes/script.md`。用 Python PIL 轉成 1600×900 webp（品質 80，一張約 300 KB）放進 `web/assets/cutscenes/`，檔名用鏡頭代號（例如 `c3_01.webp`）。
  - 腳本寫成 `web/assets/cutscenes/<名字>.json`，照 `chapter2.json`：每鏡 `{ "type": "image", "image": ..., "duration": 秒數, "move": { "from": { "scale": 1 }, "to": { "scale": 1.08 } } }`（緩推 1.08、固定 1.03），字幕用 `captions`（`delaySeconds`、`charSeconds`、`lines`）跑打字機效果，最後一鏡用 `title` 標題卡。字幕只能改寫劇本裡寫好的字幕或每鏡標題，不要自己編劇情；沒有分鏡圖的鏡頭先跳過。
  - 換章時播放：在 `web/js/level/chapters.js` 下一章的 `opening` 寫腳本名字，`ChapterAdvance` 過關後會用 `ChapterIntermission`（`playCutscene`）在同一頁播完再換章；從選單選章節則走 `cutscene.html`。不在換章時播的過場（Boss 登場、結局）要在觸發的地方呼叫 `playCutscene(名字)`。
  - 檢查：`npm test`；無頭瀏覽器播一次截 2–3 張圖；Esc 可以跳過。詳細見 `docs/tech/GAMEPLAY.md`「章節串接」。
  - [ ] **C7a 過場 3：第二章 → 第三章**（9 鏡、約 28 秒，分鏡 `storyboard/ch3/` 有 c3_01–c3_08）：第二章破解完成後播，接第三章一樓。
  - [ ] **C7b 過場 4：頂樓 Boss 登場**（10 鏡、約 32 秒，分鏡 `storyboard/ch4/` 有 c4_01–c4_07；等 G38 的 Boss）：玩家到頂樓、Boss 出現時播。
  - [ ] **C7c 過場 5：結局**（8 鏡、約 32 秒，分鏡 `storyboard/ch5/` 有 c5_01–c5_09；等 G38 的打倒 Boss／全破）：打倒 Boss 後播，播完進全破畫面。
- [ ] **C3 過場接上遊戲流程**：第一次開始遊戲先播開場（整合 v2 語音／新聞／終端機，壓在 30～40 秒內，取代目前 65 秒無聲英文字幕版）；章節之間先用精簡標題／任務卡銜接，不強求全 5 章 AI 影片。起點：`web/assets/cutscenes/opening.json`、`web/js/level/chapters.js`。
- [ ] **O3 清掉已合併的遠端分支**：目前遠端 122 條分支裡有 **120 條已合併進 main**（本地 97 條）。列出來給全組確認後批次刪除（`git push origin --delete <分支>`），每人本地 `git fetch --prune`。之後 PR 合併一律勾「刪除分支」。
- [ ] **O4 認領太久沒動要放回來**：G27、G28 曾經掛「進行中」九天，但分支一直沒推，別人看不到也不能接手。建議在「怎麼用」加一條：認領後當天就推分支（就算還沒做完）；三天沒有新 commit 的 `[~]` 改回 `[ ]`。要全組同意再改「怎麼用」。
- [ ] **O6 發表前更新 `README.md` commit 統計表與 `OOP_DESIGN.md` 數據**：目前 `README.md` 統計停在 11/24、`OOP_DESIGN.md` 停在 610 項測試（現為 1,067 項）。發表前同步更新。


---

## 已完成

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
