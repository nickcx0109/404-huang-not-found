# 玩法骨架

這一版建立共用契約，以及 `Pistol`、`Walker` 最小範例，並已加入 `Rifle`、`Shotgun`。其他敵人、道具、章節任務與多人連線列在 [TODO.md](../../TODO.md)，照下面的步驟擴充，不把舊 prototype 整套搬回來。

## 啟動與範圍

```text
npm run serve
http://localhost:8080/web/index.html?level=ch2&play=1
```

- 只有 **`play=1`** 開啟玩法；沒有此參數、`play=0`、`play=true` 都仍是原有走動展示。
- `shot` 優先於 `play`，連 `?level=ch2&play=1&shot=gate_view` 也只拍原場景，不建立玩法實體或 HUD。
- 點畫面取得滑鼠鎖定才從 Lobby 開始。WASD 移動、Shift 跑步、左鍵開火（步槍按住連射）、R 換彈（彈匣打空且還有備彈時會自動換彈，見 `AutoReload`）、1–7 或滑鼠滾輪換道具欄（滾輪跳過空格）、E 撿地上的槍、投擲物與治療物，或使用彈藥箱；F 手電筒。放開左鍵、失去視窗焦點或解除鎖定會停止連射。
- Esc 解除鎖定會暫停玩法時鐘；重新點畫面繼續。不要用系統時間決定射速或換彈，以免暫停期間偷偷完成。線上模式不會暫停（server 繼續跑）。
- 波次清空後依波次表整備 6～10 秒；槍、投擲物與治療物從地上撿，彈藥由彈藥箱補充。撿取與補彈在戰鬥及整備期間都可進行。
- Lobby 顯示標題、操作提示與 CLICK TO START；按鈕仍先要求滑鼠鎖定，成功後才送 START_REQUESTED。生命歸零進入 GameOver，顯示到達波次與擊殺數；RESTART 按鈕或 Enter 不重新整理就回到全新 Lobby，再點擊開始。
- Victory 同樣凍結戰鬥並提供結算與重開。怎樣算贏由關卡的 `Objective` 決定（G6，見下方「過關條件」）：第一章走到吉普車旁按 E 上車、第二章守住大門 180 秒到開鎖完成（畫面是破解進度條）就進 Victory；沒寫 `objective` 的關卡（第三章目前）照舊無限波次。贏了一章且後面還有章節時直接換到下一章（G37，見「章節串接」）。
- 預設使用資料驅動的混合波次，陸續出怪且限制同時在場數量（見下方 G3 波次表）；數值不是最終遊戲平衡。沒有 `server=` 時是單人離線；加 `&server=ws://host:port`（或設定 `DEFAULT_SERVER_URL`）開始畫面會多出建立／加入隊伍，線上模式見 [NETWORK.md](NETWORK.md) 的「瀏覽器端（G8e）」。線上的 RESTART 是離開隊伍回到開始畫面。

## 類別關係

```mermaid
classDiagram
  App *-- GameSession
  App ..> installGameplay
  GameSession *-- GameContext
  GameSession *-- StateMachine
  GameSession --> WaveDirector
  GameSession --> CrowdSeparation
  GameSession --> EnemyFactory
  GameSession --> DamagePipeline
  GameContext o-- EventBus
  GameContext o-- CollisionWorld
  GameContext o-- PathFinder
  GameContext o-- ObjectPool
  State <|-- LobbyState
  State <|-- PlayingState
  State <|-- WaveBreakState
  State <|-- GameOverState
  State <|-- VictoryState
  GameSession --> Objective
  Objective <|-- EndlessObjective
  Objective <|-- HoldOutObjective
  Objectives ..> Objective : create(level.objective)
  StateMachine --> State
  Entity <|-- CombatPlayer
  Entity <|-- Enemy
  Enemy <|-- Walker
  Entity : id
  Entity : position
  Entity : update(dt, ctx)
  Entity : dispose()
  CombatPlayer *-- Damageable
  Enemy *-- Damageable
  Damageable ..> DamageInfo
  DamagePipeline o-- DamageRule
  DamageRule <|-- HeadshotRule
  DamageRule --> DamageRule : next
  CombatPlayer *-- WeaponHolder
  WeaponHolder o-- Weapon
  Weapon <|-- Pistol
  Weapon --> HitscanFire
  Enemy --> Brain
  Brain <|-- ChaseBrain
  ChaseBrain --> Node
  Node <|-- Sequence
  Node <|-- Selector
  Node <|-- Condition
  Node <|-- Action
  EnemyFactory o-- ObjectPool
  WaveDirector <|-- ExampleWaveDirector
  WaveDirector <|-- TimedWaveDirector
  TimedWaveDirector *-- WaveTable
  Hud <|-- SurvivalHud
  SurvivalHud o-- HudWidget
  SurvivalHud *-- PlayerStatus
  HudWidget *-- Attention
  HudWidget <|-- HealthWidget
  HudWidget <|-- AmmoWidget
  HudWidget <|-- CrosshairWidget
  HudWidget <|-- DamageOverlay
  HudWidget <|-- PromptWidget
  HudWidget <|-- EventCard
  HudWidget <|-- TeamWidget
  HudWidget <|-- StatusLine
  HudWidget <|-- StoryBeatWidget
  HudWidget <|-- ScreenWidget
  ScreenWidget <|-- LobbyScreen
  ScreenWidget <|-- ResultScreen
  ResultScreen <|-- GameOverScreen
  ResultScreen <|-- VictoryScreen
```

## 檔案與介面

| 位置 | 契約與責任 |
|---|---|
| `game/createSession.js` | 單機和 server 共用的玩法組合入口。從已解析的關卡資料及注入的玩家控制器建立一局 `GameSession` |
| `play/installGameplay.js` | `createGameplayRun(app)` 呼叫 `createSession()`，接上瀏覽器輸入、Three.js 視圖、音效和 HUD，再回傳 `{session, dispose}` 供初次安裝與重開共用 |
| `game/GameplayLifecycle.js` | 不依賴 DOM 的每局資源管理者：訂閱 RESTART_REQUESTED，先 dispose 舊局，再呼叫注入的 createRun；離頁時連自己的訂閱也清掉 |
| `game/GameContext.js` | `scene`、`collision`、`pathFinder`、`events`、`pools`、`players`、`enemies`、`rng`、`time`、`aim`、`session`；容器不是全域變數 |
| `game/GameSession.js` | 唯一模擬權威：輸入命令、傷害套用、擊殺計數、物品互動、波次與 GameOver；App 擁有它並推進時鐘 |
| `game/states/` | 薄的 State 子類，將生命週期／更新交回 Session，使用現有 `core/StateMachine` |
| `game/WaveDirector.js` | `start(wave, ctx)`、`update(dt, ctx)` 與 `nextSpawn(ctx, reusableResult)`；`remaining` 是尚未產生的數量。基底 update 為空操作，ExampleWaveDirector 保留即時出完 2 → 3 → 4 隻 walker 的範例行為 |
| `game/TimedWaveDirector.js`、`game/WaveTable.js` | 新 director 子類以模擬時鐘控制間隔、在場上限與輪流種類；WaveTable 在建構時驗證並複製資料，依明確規則延伸後續波次 |
| `game/waves/survival.js` | 純 JS 波次資料模組，供瀏覽器和 Node 直接載入，無需額外 fetch、JSON import assertions 或 build；資料與出怪演算法分開 |
| `game/CrowdSeparation.js` | 可注入／替換的 Strategy；Session.simulate 後套用，使用兩者半徑相加的距離，透過 ctx.collision.move/hit 防止推入牆與越界，同步外觀和 hitVolume |
| `entities/Entity.js` | 可辨識的實體，`position` 是普通 `{x,y,z}` 而非 THREE.Vector3；不在匯入時啟動任何事情 |
| `entities/DamageInfo.js` | 不可變值物件：`amount`、`sourceId`、`targetId`、`hitPart`、`kind`。`withAmount()` 回傳新值，不覆寫原始傷害 |
| `entities/Damageable.js` | 組合而非多重繼承：`health`、`maxHealth`、`alive`、`takeDamage(info)`、`reset()`；傷害限於剩餘生命，每條生命只發一次死亡事件 |
| `entities/DamagePipeline.js` | 按順序串接 `DamageRule.handle/modify`，每個 rule instance 只屬於一條鏈；範例 `HeadshotRule` 為 2 倍 |
| `weapons/Weapon.js` | `fire(ctx)` 固定檢查／扣彈／策略／通知流程，子類實作 `createShot(ctx)`，可覆寫 `onFired(ctx, hit)`；冷卻與換彈都用 `ctx.time` deadline |
| `weapons/ShotTargets.js` | 子彈除了殭屍還能打到的目標登記處（`ctx.shotTargets`）：每個提供者有 `nearestShot(origin, direction, range, shooterId)`，回傳 null 或 `{distance, targetId, hitPart?, shoot(ownerId, ctx, shot, weaponId)}`；`HitscanFire` 只問這個登記處，不認識任何一種東西 |
| `weapons/HitscanFire.js` | Fire-mode Strategy：`fire(shot, ctx, ownerId)`，輸出命中摘要或 null；用 `hitVolume`／`headHeight` 判定殭屍命中，用 `ShotTargets` 查詢隊友和場景物件，牆可擋住子彈 |
| `weapons/WeaponHolder.js` | `add`、`switchTo`、`current`、`update`。切走的槍仍會完成換彈，切槍不重設冷卻 |
| `player/CombatPlayer.js`、`player/PlayerCombat.js` | 前者接合走動控制器、Damageable、WeaponHolder；後者是瀏覽器輸入與重用瞄準向量，不決定命中結果 |
| `player/PlayerBody.js` | `PLAYER_BODY` 是玩家半徑 0.35 m、身高 1.8 m、視線高度 1.7 m 的單一來源，PlayerController、LevelData、PathFinder 共用 |
| `player/Footing.js` | 玩家的腳：站在地上或箱子上、走進矮箱子自動踏上去（`FOOTING.stepHeight` 0.45 m）、跳上箱子（箱頂不超過起跳面 + `FOOTING.maxClimb` 0.85 m）、走出邊緣掉下去。比這高的箱子照舊擋住；`visible:false` 的隱形邊界牆（`Aabb.climbable` 為 false）永遠擋住。不 import three.js，server 的 `FeetCheck` 用同一份數字 |
| `player/EyeSmoother.js` | 踏上或踏下時鏡頭高度的緩衝（每秒 11 的指數趨近），身體高度本身馬上到位 |
| `player/DownedView.js`、`player/DownedCamera.js` | 倒地（或死亡）時自己的視角（G82）：`DownedView` 是純數字，倒下 0.6 秒內眼睛降到離地 0.3 m、往上看天花板約 40°（滑鼠上下各 25°，最高 65° 剛好是鏡頭上限，所以整個範圍都看得到變化）、頭微側 9°，被救起後 0.8 秒回到站姿；倒地時滑鼠只能在倒下那一刻的方向左右 90°、上下 25° 內轉，所以起身時的 yaw 和倒下前差不多。`DownedCamera` 掛在 `PlayerController.viewPose`，控制器每次設好鏡頭後再改畫面（暫停時也維持躺著），模擬不受影響；被撲擊者壓住（G123）時用同一個躺姿，只是滑鼠的 yaw 不限（要轉一整圈找到撲擊者，pitch 仍是上下 25°）：`LyingLook` 決定躺不躺、用哪個範圍（倒地 `DOWNED_LOOK`、被壓 `PINNED_LOOK`），`DownedView.update` 多吃一個 `range`。準心方向是 `DownedCamera.shownLook`（`ShownLook.shownLook(controller)`，畫面的 yaw、pitch，不含 roll 和震動），單機 `PlayerCombat.updateAim` 和線上 `OnlineMode._sendPose` 都用它，所以子彈往畫面看到的方向飛。單機（`installGameplay` 的 gameViews）和線上（`OnlineMode.frame`，看 server 的 `downed`／`alive`／`pinned`）都接了。沒有 `play=1` 時 `viewPose` 是 null，畫面不變 |
| `player/WeaponHolster.js`、`views/weapons/DownedHolster.js` | 倒地（或死亡）時把手上的武器收起來（G89）：`WeaponHolster` 是純數字，0.5 秒內 ease 到收起、救起後 0.5 秒拿回來；`DownedHolster` 和 `DownedCamera` 問同一個「倒地或死了」，把武器自己那台小相機（`WeaponRig.camera`）往上移 0.12 m、往上仰 12°，槍就從畫面下緣沉下去，完全收起後 `WeaponRig.scene.visible = false`（連槍口火光都不畫）。不碰 `FirstPersonWeapon.visible`（那是開鏡在管），動畫照跑；倒地時本來就不能開槍（`GameSession.canAct`／`NetworkedSession.canAct`）。單機（`installGameplay` 的 gameViews）和線上（`OnlineMode.frame`）都接了；沒有 `play=1` 時沒有武器，畫面不變 |
| `player/Stamina.js` | `STAMINA` 是體力數字的單一來源（衝刺 4.5 秒耗盡、一放開衝刺就開始回（`regenDelay` 0）、3.5 秒補滿、一跳扣 8%、耗盡後要回到 30% 才能再衝）；`Stamina` 類別是純邏輯，PlayerController 和 server 的 `RemoteController` 各跑一份 |
| `player/StaminaCues.js` | 開啟單機／連線模式的體力限制，耗盡時發 `PLAYER_EXHAUSTED`（音效 `gasp`） |
| `ui/hud/StaminaWidget.js`、`ui/hud/logic/StaminaMeter.js` | 血量下方的細條：衝刺或沒滿時才顯示，快沒了變紅，耗盡閃一下並維持暗紅直到可以再衝，滿了淡出 |
| `player/PlayerSpeed.js` | `PLAYER_SPEED` 是走路 4.5 m/s、衝刺 7.0 m/s 的單一來源，PlayerController 和 server 的 `RemoteController` 速度檢查共用；不 import three.js |
| `enemies/Enemy.js` | Entity 子類與 Damageable 組合，持有 Brain、重用路徑、碰撞結果與命中盒；`activate/deactivate` 為物件池生命週期 |
| `enemies/Brain.js`、`enemies/behaviour/Nodes.js` | Brain Strategy 與最小 reactive 行為樹；Sequence 遇非成功就停止，Selector 遇非失敗就停止，running 會向上傳遞；下次 tick 從首個子節點重新判斷，沒有有記憶的游標 |
| `enemies/EnemyFactory.js` | `register(type, EnemySubclass)`、`create(type, spawn)`、`release(enemy)`、`dispose()`；每種類型獨立 ObjectPool，拒絕重複註冊與重複歸還；建出來的殭屍帶 `type`（註冊名稱，例如 `walker`），連線快照用它 |
| `ui/hud/SurvivalHud.js` | 遊戲內介面，繼承既有 Hud（`showError`、`#error`、debug/perf 顯示保留），裡面裝一組 `HudWidget`。只有 `play=1` 才建立；字型、`css/hud.css`、`css/menu.css`（選單和組隊房間）也是這時才加進頁面 |
| `ui/hud/HudWidget.js` 和各元件 | 每個元件一個類別、一個檔案：血量、彈藥、準星、受傷效果、提示文字、事件字卡、隊友、頂端狀態列。`bind()` 訂閱事件處理「某一刻發生的事」，`sync(status)` 收目前的數字、有變才寫 DOM；元件不持有遊戲物件。位置：任務倒數在上方中央、自己和隊友的生命在左下、武器和彈量在右下、道具欄在右側、準星和提示在中央（見 [MENU_FLOW.md](MENU_FLOW.md)「設定分頁和戰鬥 HUD 排版」） |
| `ui/hud/PlayerStatus.js` | HUD 唯一會讀 Session 的類別，每幀把血量、彈藥、波次、位置、隊友抄成普通數字。事件沒帶的數字（子彈數、是否換彈中）從這裡來；之後連線時 Client 可以用 Host 的快照填同樣的欄位 |
| `ui/hud/logic/` | 不碰 DOM 的純邏輯，各有測試：`Attention`（多久淡回去）、`HealthMeter`（低於 30% 算低血量）、`AmmoMeter`、`HitMark`、`DamagePulse`、`HitDirection`、`CardQueue`、`BrushStroke`。受傷效果 `DamageOverlay`：畫面上下左右四塊紅色光暈，各有一個 `DamagePulse`；`HitDirection.angle` 算出打你的殭屍在哪個方向，`HitDirection.share` 分給對應的一邊（斜 45° 兩邊各一半），再小的傷害也有約 0.8 的亮度，約 0.5 秒淡掉；兩邊同時被打兩邊都亮，找不到攻擊者算從後面（下方）。單機和線上都從 `ENTITY_DAMAGED` 加 `PlayerStatus.threats` 算 |

### 傷害與行為的邊界

1. 武器或敵人只送出 `DamageInfo` 的 `DAMAGE_REQUESTED`，不能自己改對方的 health。
2. Session 在 Playing 和 WaveBreak 驗證傷害來源與目標。範圍傷害可以在來源倒地後繼續生效。合法的傷害經過 DamagePipeline 後交給目標的 Damageable。
3. Damageable 發送傷害／死亡通知；Session 用 `deathRecorded` 對自己追蹤的敵人只記錄一次死亡，玩家造成的死亡才計入擊殺數；UI／特效可訂閱通知。
4. 已死敵人在下一個 simulation step 歸還 Factory，重新借出時用新的 id、生命與 deadline，舊的命中不能傷害新的生命。
5. 線上模式由 server 推進同一套 `GameSession`。Client 傳送輸入，由 server 裁定傷害、擊殺與狀態並傳送快照。連線流程見 [連線設計](NETWORK.md)。

### 隊友傷害（G113）

- 真人和 AI 共用 `CombatPlayer` 與 `GameSession`。不同隊友席位之間由 `FriendlyFireRule` 套用 `FRIENDLY_FIRE_MULTIPLIER`（50%），統一按身體命中計算。已倒地的隊友跳過命中與遮擋。隊友可以被打倒，照常顯示受傷方向、播放受傷音效並開放救援。擊殺數與擊殺分數只計殭屍，繃帶仍可治療受傷的隊友。
- 子彈和每顆散彈用隊友的身體盒判定。站立隊友擋下命中的子彈，包含穿透彈。穿透彈仍會依序打中隊友前方的殭屍。狙擊槍對隊友使用標稱身體傷害 150，依規則扣 75；對殭屍沿用個別的致命傷害策略。燃料桶與持有者的判定盒同距離時，命中燃料桶。
- 近戰共用 `MeleeTargets` 的距離、弧度與牆壁判定。新增的 `MeleeSwing` 模式只需覆寫 `select(candidates)`。蓄力球棒在出手時以持有者的視角判定，最多打中四個最近的目標，隊友也占一個名額。
- 玩家引爆的燃料桶、投擲物和持續火焰先算各目標原有的距離衰減及遮擋，再套用隊友倍率。引爆燃料桶的射手是爆炸傷害來源。自身範圍傷害和殭屍爆炸沿用原有傷害。
- AI 開火前檢查目前的射線與散布範圍，揮擊前檢查整個近戰弧。隊友仍在範圍內就等候。蓄力球棒在扣下扳機和出手時各檢查一次。

## G8b 共用的 Session 工廠

`createSession(levelRaw, { players, difficulty, events, rng, collision, createEnemyView })` 接收已解析的關卡 JSON，也接受瀏覽器已載入的 `LevelData`。回傳處於 Lobby 的 `GameSession`，呼叫 `start()` 後以 `update(dt)` 推進，結束時以 `dispose()` 釋放模擬資源並重設控制器的速度倍率。工廠建立波次、敵人工廠、關卡目標、地上物品和彈藥箱，並為每位玩家配置獨立的手槍和球棒。

- `players` 中每筆是 `{ id, name?, controller }`。`id` 須為非空白字串，在同一局內唯一，且 `enemy-` 前綴保留給 `EnemyFactory`。工廠先檢查整份名單，再配置裝備及發送事件。呼叫端先把控制器放到指定位置，再交給工廠。單機模式照既有的出生點選項呼叫 `PlayerController.spawnAt()`。
- 控制器只需提供有限數值 `x`、`z`，以及可選的腳底高度 `y`（預設為 0），單位為公尺。每個遊戲步讀取座標，並把移動效果的倍率寫入可寫的 `speedMultiplier` 欄位。一般資料物件即可，無須實作方法。
- `difficulty` 接受 `Difficulty` 實例。`events`、`rng`、`collision` 和 `createEnemyView` 都可省略。瀏覽器傳入既有的事件匯流排和碰撞世界，讓移動、尋路和路障共用同一份碰撞資料，並提供 `createEnemyView(type, context)` 建立敵人視圖。Node 可直接建立無視圖的 Session。

### G8d 遠端控制器契約

- Server 將通過驗證的座標寫入各玩家的控制器。`CombatPlayer.update` 在 Playing 或 WaveBreak 的模擬步把控制器座標複製到 `player.position`。拾取與救援查詢使用最近一次同步的位置。要讓同一批輸入中的拾取看見新座標，先更新控制器並推進一次模擬，再送出 `PICKUP_REQUESTED`。持續按住救援的距離會在每步同步座標後重新判定。
- 寫入位移前，先確認 `session.canMove` 並檢查 `session.isRooted(playerId)`。倒地、失去行動能力或手上的道具要求站定時，保留原本的水平座標；腳底若在空中（跳到一半倒地），直接落到下面的地板或箱頂（`RemoteController._dropToSupport`），不會懸在半空中直到被救起。控制器座標會由模擬步直接複製，位移限制由 Server 在寫入前執行。
- 每次分派開火或其他需要瞄準的命令前，依該玩家最近一次接受的姿勢填入共用的 `session.context.aim.origin` 和 `direction`。瞄準可以立即使用已接受的姿勢。射線從 `(x, y + PLAYER_BODY.eyeHeight, z)` 出發，`y` 是腳底高度。`yaw`、`pitch` 用弧度，`yaw = 0` 朝 −Z，正 `yaw` 向左轉，正 `pitch` 向上。瀏覽器的 `PlayerCombat` 直接讀取相機，射線起點包含跳躍偏移。

- G8d 的實作在 `server/game/`：`RemoteController` 就是上面的控制器，`accept(input, now)` 做速度和碰撞檢查，`aimInto(aim)` 填瞄準射線。`ChaseBrain` 每步追最近的、活著且沒倒地的玩家（單人時就是那一個人）。細節見 [連線設計](NETWORK.md) 的「server 實作」。

## 設計模式對照

| 模式 | 實際位置與理由 |
|---|---|
| Template Method | `Weapon.fire` 固定開火流程，`Pistol.createShot` 提供射擊規格，`onFired` 為選用 hook |
| Strategy | Weapon 注入 fire-mode 物件，Enemy 注入 Brain，Session 注入 separation.apply(ctx) 物件；可替換行為而不用改使用者。AI 隊友的 `TeammateBrain` 繼承 `PlayerBrain`，只換掉 behaviours／reflexes 的清單和目標（`FollowGoal`） |
| State | 五種 State 經由現有 StateMachine 管理；不能在 enter／exit 遞迴切換，要在 update 請 Session 轉換；結束狀態的 canRestart hook 供通用重開流程使用。AI 隊友的 `FollowBehaviour`、`ReviveBehaviour`、`RescuePinnedBehaviour` 也是 `BotBehaviour`（`State` 子類），由 `PlayerBrain` 的 StateMachine 依優先順序切換 |
| Strategy（過關條件） | Session 注入一個 `Objective`，每個模擬步呼叫 `update(dt, session)`，達成時由它呼叫 `session.win()`；`Objectives` 依關卡資料的 `type` 建立已註冊的子類，Session 不知道有哪幾種 |
| Observer | 所有玩法通知及輸入命令名稱統一在 `game/events.js`，用 App 的 EventBus 解耦 |
| Chain of Responsibility | DamagePipeline 串接 DamageRule.next，先前規則輸出交給下一個；目前只提供爆頭範例 |
| Object Pool | EnemyFactory 每種類型使用既有 ObjectPool；死亡隱藏、重設、歸還，跨波次重用 mesh 與路徑 buffer |
| Composite | `SurvivalHud` 裝著一組 `HudWidget`，每幀對每個元件呼叫 `sync` 和 `tick`；加元件不用改其他元件 |
| Template Method（介面） | `HudWidget.tick` 固定「計時的 class → 子類的 `advance` → 共用的淡入淡出」，子類只覆寫 `bind`、`sync`、`advance` |
| Factory／Registry | EnemyFactory 依字串類型建構已註冊子類；不靠大量 if/else 或匯入各種具體敵人。`WeaponCatalog`（含 pool）、`EffectViews.register`、`RecoilKick.register` 也是註冊表 |
| Template Method（投擲物） | `ThrownObject.update` 固定「重力 → 撞牆 → 落地 → afterMove」，`ThrownGrenade`、`ThrownMolotov` 只覆寫 `onWall`、`onGround`、`afterMove` |
| 多型 hook | `Weapon.secondary`、`holster`、`progress`、`depleted`、`canAbsorb`、`absorb`、`refuses` 預設什麼都不做，`CarriedItem`、`Bandage` 覆寫；`LoadoutHolder`、Session、HUD 只呼叫介面，不判斷種類 |
| Strategy（server 遊戲） | `Room` 持有一個 `RoomGame`，預設什麼都不做（只當大廳）；`SessionRoomGame` 繼承它，在房間開始時用 `createSession()` 跑同一套 `GameSession` |
| Command／Registry（連線動作） | `ActionRegistry` 依 `action.kind` 找 `ActionHandler` 子類（`FireAction`、`SwitchAction`、`ReviveAction`…），轉成 Session 原本的 `*_REQUESTED` 命令，沒有 switch |
| Strategy／State（AI 的行為清單） | `TeammateBrain.teammateBehaviours()` 是依優先順序的 `BotBehaviour` 清單；`HoldPositionBehaviour`（G74b，名字 `hold`）只在腦有 `SquadOrder` 且這位有要守的點時才想做，`FetchBehaviour`（G81，`fetch`）只在這位被叫去撿東西時想做，`LeashedReviveBehaviour`／`LeashedRescueBehaviour` 繼承原本的救人／救被撲倒、名字不變 |
| Strategy（每位 AI 的指令，G81） | `SquadOrder` 每個 slot 一個 `MateOrder`：`FollowOrder`／`HoldOrder`／`GoToOrder`／`FetchOrder` 各自回答 `spot`／`anchor`／`item`；大腦和行為不判斷種類，新指令就是新子類 |
| Decorator（目標） | `OrderedGoal` 包住 `FollowGoal`：跟隨時就是它，守點時改成守住的點；`SquadOrder.equip` 在腦建好後才包，`TeammateBrain.create` 一行都沒改 |
| Adapter（單機座位） | `LocalSeatLink` 把 `BotSeat` 的 `input`／`action` 訊息接到單機頁面自己的 `GameSession`（`RemoteController.accept`、`ActionRegistry`），`BotSquad` 不知道自己在 server 還是在瀏覽器（G70） |
| Observer（事件轉送） | `EventRelay` 訂閱 Session 的 EventBus，依 `RelayedEvent` 清單把事件抄成純資料送給房間裡每個人 |
| Observer＋Strategy（音效） | `SoundRule` 子類（`WeaponSounds`、`HitSounds`、`PlayerSounds`、`PickupSounds`、`ZombieSounds`、`WorldSounds`、`StoryBeatSounds`）訂閱事件、叫 `SoundBoard.play`；聲音本身是 `Sound` 子類（`SampleSound` 音檔、`SynthSound` 程式合成），武器和殭屍完全不知道有音效 |
| State（撲擊者） | `Pouncer` 的攻擊是一台小狀態機，沿用 session 的同一個 `core/StateMachine` 和 `core/State`：`PouncerState` 子類 `StalkState`（保持距離）、`CrouchState`（蹲下預警）、`LeapState`（直線飛撲）、`PinState`（壓住並抓）、`RecoverState`（落地硬直）；`Pouncer.update` 只問目前的狀態，沒有 `switch`，要換階段就 `go('名稱')` |
| Status effect（被壓住） | `PinnedState` 是掛在 `CombatPlayer.pin` 的狀態效果（和 G21 的 `TimedEffects` 同一類：玩家自己持有、`update` 時過期、倒地時 `clearEffects` 清掉）；`GameSession.canAct`、`isRooted`、`ReviveInteraction.targetFor` 只問 `player.pinned`，不認識撲擊者 |
| Strategy＋Registry（撲擊者的腦和身體） | `PouncerBrain extends Brain` 選目標後讓狀態機動；身體樣子登記在 `play/bodies/zombieBodies.js`（`addPouncerParts`），姿勢登記在 `zombieMotion.js` 的 `zombieStance` 表，`ZombieMeshes`、`EnemyViewSet` 都不判斷種類 |
| Strategy／Registry（受擊反應） | `HitReactions` 依武器 id（沒有就依傷害種類）查出一個 `HitReaction`：停頓、推開、身體後仰、頭往後甩、停格、鏡頭晃動各多少。和 `SlashStyles` 一樣，加武器只多一行 `register`，武器類別裡沒有 `if` |
| Observer（G31） | `HitReactionSystem` 聽 `ENTITY_DAMAGED` 啟動殭屍的 `Stagger`；`BloodOnHit` 聽同一個事件噴血；`HitShake`、`HitStop` 聽自己這位玩家打出去的傷害 |
| Observer（G46） | `AutoReload` 聽 `WEAPON_FIRED`，彈匣打空且備彈未盡就送 `RELOAD_REQUESTED`；`GameSession` 建立並在 `dispose()` 取消，所以單機和 server 都有，client 預測的槍聲（`predicted`）不算 |
| Composite（視角） | `ViewKicks` 把暫時的鏡頭偏移（如 `HitShake`）疊成一個 `update(dt)` 給 `PlayerCombat`。`RecoilKick` 直接改變玩家的瞄準角度 |
| Object Pool（血） | `BloodSpray` 的粒子和血跡用固定大小的池，滿了就重用最舊的，上限固定 |

## 事件清單

全部從 `EVENTS` 匯入。命令和通知不同：命令可能被 Session 拒絕，收到 `*_REQUESTED` 不代表已成功。

| 常數 | 字串 | Payload／方向 |
|---|---|---|
| `START_REQUESTED` | `game.start-requested` | 無；輸入 → Session（僅 Lobby） |
| `RESTART_REQUESTED` | `game.restart-requested` | 無；結算按鈕／Enter → GameplayLifecycle；只接受目前狀態的 canRestart 為 true，建立新 Lobby |
| `FIRE_REQUESTED` | `player.fire-requested` | `{ownerId}`；輸入 → Session |
| `RELOAD_REQUESTED` | `player.reload-requested` | `{ownerId}`；輸入或 `AutoReload`（`WEAPON_FIRED` 的 `ammo` 為 0、`reserve` 不為 0 且不是 `predicted`）→ Session |
| `SWITCH_REQUESTED` | `player.switch-requested` | `{ownerId,index}`；輸入 → Session |
| `SECONDARY_REQUESTED` | `player.secondary-requested` | `{ownerId}`；滑鼠右鍵 → Session，呼叫手上物品的 `secondary(ctx)`（繃帶：治療前方隊友） |
| `DAMAGE_REQUESTED` | `entity.damage-requested` | `DamageInfo`；攻擊策略 → Session |
| `ENTITY_DAMAGED` | `entity.damaged` | `{entity,info,amount,health}`；Damageable 通知，amount 為實際扣血 |
| `ENTITY_DIED` | `entity.died` | 同上；Damageable 通知，單一生命只發一次 |
| `ENTITY_HEALED` | `entity.healed` | `{entity,sourceId,amount,health}`；`Damageable.heal` 通知，amount 為實際補的血 |
| `KILL_RECORDED` | `game.kill-recorded` | `{killerId,weaponId,enemyId}`；`GameSession.recordDeath` 把一隻殭屍算進 `kills` 的同時通知（G66），`weaponId` 是 `DamageInfo.weaponId`，沒有就是 `null`。不轉送到線上 |
| `PLAYER_DOWNED` | `player.downed` | `{ownerId}`；`DownedHealth` 在玩家血量歸零倒地的那一刻通知一次（G66）。不轉送到線上；Session 收到時取消該玩家所有槍的換彈（手上和收起來的），發 interrupted 的 WEAPON_RELOADED |
| `PLAYER_REVIVED` | `player.revived` | `{ownerId,targetId}`；`ReviveInteraction` 救起人時通知，`ownerId` 是救人的、`targetId` 是被救的（G66）。不轉送到線上 |
| `AMMO_REFILLED` | `ammo.refilled` | `{ownerId,crateId}`；彈藥箱補滿時通知 |
| `ITEM_THROWN` | `item.thrown` | `{ownerId,itemId,effect}`；`ThrowFire` 通知 |
| `EXPLODED` | `effect.exploded` | `{kind,x,y,z,radius,ownerId}`；手榴彈爆炸通知，`EffectViews` 畫閃光 |
| `ENEMY_SPAWNED` | `enemy.spawned` | `{enemy,wave}`；Session 通知 |
| `WEAPON_FIRED` | `weapon.fired` | `{ownerId,weaponId,ammo,reserve,count?,hit}`；Weapon 通知，miss 時 hit 為 null |
| `WEAPON_RELOADED` | `weapon.reloaded` | `{ownerId,weaponId,ammo,reserve,count?,interrupted?}`；Weapon 換彈完成通知。一發一發裝的槍裝到一半開火時也會發，帶 `interrupted: true`；玩家倒地時進行中的換彈也會發，帶 `interrupted: true` 和 `cancelled: true`，彈匣和備彈不變，被救起後要重按 R，HUD 的補彈閃光看到 `cancelled` 就不閃 |
| `ROUND_LOADED` | `weapon.round-loaded` | `{ownerId,weaponId,ammo,reserve}`；一發一發裝的槍每裝進一發發一次（線上也轉送） |
| `WEAPON_RELOAD_STARTED` | `weapon.reload-started` | `{ownerId,weaponId,ammo,reserve,count?,duration}`; real seconds at start, including buffs and expiry |
| `WEAPON_REFILLED` | `weapon.refilled` | `{ownerId,weaponId,ammo,reserve,count?}`; emitted by refill(ctx) only when ammunition changes |
| `WEAPON_CHANGED` | `weapon.changed` | `{ownerId,weaponId,ammo,reserve,count?}`；WeaponHolder 通知 |
| `STATE_CHANGED` | `game.state-changed` | `{state,wave}`；Session 通知，state 是 lobby／playing／wave-break／game-over／victory |
| `WAVE_STARTED` | `wave.started` | `{wave,count}`；Session 通知，count 是整波預計總數（含尚未出生者），在第一隻出生前發送 |
| `WAVE_CLEARED` | `wave.cleared` | `{wave,kills}`；Session 通知，kills 為本局累計 |
| `GAME_OVER` | `game.over` | `{wave,kills}`；Session 通知 |
| `VICTORY` | `game.victory` | `{wave,kills}`；VictoryState 進入時由 Session 通知，一局只進入一次 |
| `ENEMY_SPAWN_REQUESTED` | `enemy.spawn-requested` | `{type,x,y,z,sourceId,enemy}`；敵人要 session 放另一個敵人進場（Boss 的召喚，G96f）。`GameSession.answerSpawn` 同步接，只在 `playing` 時生，把新的敵人寫回 `enemy`（拒絕是 `null`）。只在本機／伺服器，不轉送 |
| `BOSS_PHASE_CHANGED` | `boss.phase-changed` | `{id,phase}`；`Boss` 進第二階段時通知一次（血量掉到上限的 `phaseTwoAt` 以下）。線上不轉送：瀏覽器的第二階段字卡和音效看 `gauge.phase`（G62），不聽這個事件，血條顏色也看它 |
| `PROMPT_CHANGED` | `hud.prompt-changed` | `{id,text,progress}`；任何模組 → HUD，在畫面下方顯示一行提示。`progress` 是 0–1（省略就不畫進度線）；`text` 給 `null` 表示收掉這個 `id` 的提示 |
| `ANNOUNCED` | `hud.announced` | `{text}`；任何模組 → HUD，在畫面中上顯示一張字卡，約 2 秒後淡出 |
| `STORY_BEAT` | `hud.story-beat` | `{beat}`；`StoryBeatWidget` → 音效。HUD 從 `PlayerStatus` 看到第三章的時刻（`keycard`／`lift`／`bossPhase`）時發一次；單機和線上同一條路，伺服器不轉送 |

Weapon event counts are fresh post-action snapshots. Non-ammunition weapons report null ammo/reserve; stacks add count. WEAPON_CHANGED includes stack absorption, even in a holstered slot. AMMO_REFILLED remains the per-crate notification. Reload duration reflects effects at start; later effects can change completion. HeldWeaponDriver still polls reload/progress to support equipping during a reload.

Payload 中的 entity 是同步事件借用的實體參照，不是網路快照。長期保存請複製所需數值與當時 id；物件池會重用該物件。訂閱 `on()` 回傳的取消函式由訂閱者在 dispose 時呼叫。

## G3 波次資料與群體分離

| 波次 | Walker | Runner | Tank | Exploder | 出怪間隔（秒） | 同時存活上限 | 清波休息（秒） |
|---|---|---|---|---|---|---|---|
| 1 | 4 | 0 | 0 | 0 | 1.2 | 3 | 6 |
| 2 | 4 | 2 | 0 | 0 | 1 | 4 | 7 |
| 3 | 5 | 2 | 1 | 1 | 0.9 | 6 | 8 |
| 4 | 6 | 3 | 1 | 2 | 0.75 | 8 | 9 |
| 5 | 8 | 4 | 2 | 2 | 0.65 | 10 | 10 |

第 `5 + k` 波（k ≥ 1）依資料中的 `overflow.addPerWave` 計算：walker = `8 + 2k`、runner = `4 + k`、tank = `2`、exploder = `2 + k`；間隔、上限及休息時間維持第五波數值。增加的是整波待出怪量，在場上限仍為 10，驗證器允許的最大上限為 40。

每波第一隻立即可出生，其後從最近一次成功出生起等待完整間隔。種類依 walker → runner → tank → exploder 輪流選尚有配額的類型，空配額略過。到上限後暫停出怪；等待期間不累積補發額度，空位出現最多先出一隻，再等完整間隔。出生點沿用關卡圓形區域與碰撞／邊界檢查，32 次嘗試都失敗時這次不出怪、不消耗配額，0.25 秒後（`SPAWN_RETRY_SECONDS`）再試，不會從遊戲迴圈拋錯；完全沒有出生區域仍會在 `start()` 拋錯。

Session.beginWave 只啟動 director、讀取該波 breakSeconds 並要求當下已到期的怪；Playing 每幀模擬、分離，再呼叫 director.update 與 nextSpawn。只有 `director.remaining === 0` 且場上陣列已空，才算過波，出怪間隔中的空場不會提早清波。舊 ExampleWaveDirector 的 update 不等待，因此原有測試與一次出完的範例仍成立。

CrowdSeparation 對存活、啟用且高度相交的敵人做兩輪 O(n²) 配對修正，重疊距離按兩者半徑總和計算；中心相同時固定沿 X 軸分開。推力先對半分配，一方受牆限制時由另一方補足可移動的距離。每次位移透過 CollisionWorld.move（含薄牆分段和邊界夾限），再以 hit 驗證終點。狹小空間可能仍有重疊，不會為了完全分開而穿牆。每幀重用碰撞結果，不配置陣列、向量或新物件；最後同步 hitVolume 與 mesh。此任務只實作設計文件 6.1 第 1 點，沒有包抄、分流或其他 AI 擴充。

資料錯誤會在 WaveTable 建構時拋出帶欄位路徑的錯誤，例如 `waves[0].counts.runner`。四種數量必須完整、為非負安全整數且總數大於零；未知種類會被拒絕，間隔必須為正有限數、上限為 1～40 整數、休息為非負有限數，overflow 也必須完整指定四種增量。後續波次溢出安全整數範圍亦會明確拒絕。

## 開局裝備和地上的槍（G11）

- 玩家用 `LoadoutHolder`（`WeaponHolder` 子類），固定八格，順序也是數字鍵：1 `primary`（槍）、2 `sidearm`（手槍）、3 `melee`（球棒）、4 `special`（撿到的近戰）、5 `throwable`、6 `healing`、7 `booster`、8 `carry`（第三章抱著的燃料桶 `FuelCan`，G92）。武器的 `locksHands` 為真（目前只有 `FuelCan`）而且在手上時，`LoadoutHolder.handsLocked` 為真：`switchTo`／`cycle` 不換格、`canEquip` 不撿任何東西，直到它離開手上（`release`）。`cycle(step)` 是滾輪：往前或往後跳到下一個有東西的格子，會繞回來；`CYCLE_REQUESTED` 由 Session 檢查後呼叫。右側的 `InventoryWidget` 從 `PlayerStatus.slots`／`selected` 畫每一格，圖示是 `hud.css` 裡依物品 id 的 mask，沒有 mask 的物品就印名字。武器用 `slot` getter 說自己放哪一格，`Weapon` 預設是 `primary`，所以 `Rifle`、`Shotgun` 不用改。
- 開局只有 `StarterPistol`（繼承 `Pistol`，備彈 `Infinity`，彈匣打完還是要換彈，換彈 1.6 秒，比 `Pistol` 範例的 1.1 秒慢）和 `Bat`，手上拿手槍。這兩格永遠不會丟。
- `MeleeWeapon` 是近戰基底：`usesAmmo` 為 false，`fire` 不扣子彈、`reload` 不做事，冷卻照舊。`Bat`（群控工具，第一人稱揮擊 yaw 約 160 度）：傷害 30、距離 2.3 m（算到敵人身體邊緣）、前方 110 度、揮棒前搖 0.7 秒、冷卻 0.35 秒、一次最多 4 隻。命中用 `MeleeSwing` Strategy：最近、在前方扇形內、沒被牆擋的活敵人，送 `kind: 'melee'` 的 `DAMAGE_REQUESTED`，打的是身體，不算爆頭。
- 地上的槍是關卡 `type: "weapon"` marker。位置固定；`item` 寫了就放那一把，**不寫就每局用 `ctx.rng` 從 `WeaponCatalog` 發一把**（`installGameplay` 註冊 `rifle`、`shotgun`、`smg`、`revolver`）。發法是 `ItemDeck`：每個 pool 像洗好的一副牌，每種都先出現一次才會重複，所以點數夠的話每種武器地上都有一把，只是每局位置不同。**規則：所有撿得到的武器（槍和撿來的近戰）都要在這份名單裡**，新武器在 `WeaponCatalog` 註冊就會自動加入。開局就有、不會丟的手槍和球棒不在名單裡。**投擲物和治療物不放進這份名單**：之後各有自己的清單和 marker 種類（`throwable`、`healing`），三種分開抽。**每個場景（每個關卡檔）至少 8 個 `weapon`、4 個 `healing`、4 個 `throwable`、2 個 `melee` marker 和 3 個 `ammo` 彈藥箱**，`test/LevelPickupSpots.test.js` 會檢查；`healing`、`throwable` 的點從各自的 pool 抽（見下一節）。`PickupField.fromLevel` 每個 marker 建一個 `WeaponPickup`，裡面放的是真的 Weapon 物件。
- E 送 `PICKUP_REQUESTED`；Session 在玩家能移動時（Playing、WaveBreak）呼叫 `PickupField.take`：撿最近、搆得到的那把，用 `LoadoutHolder.equip` 放進主武器格並拿在手上，原本那把留在同一個位置，子彈數不變。撿到同款的槍也是交換，**不會補子彈**。成功發 `WEAPON_PICKED_UP`。
- 換樓層（B45）：每層是新的 session，`PickupField.fromLevel` 會重新發一次，所以離開時要記住地上剩什麼。`pickups/GroundMemory` 記每層每個 marker 現在放的東西和它的狀態（`carryState`；撿走就是空的），也記 `dropped-<n>`（被請走的 AI 留下、還沒人撿的）和它的位置；回到那層時 `restore(session)` 在地上模型建好前放回去，沒去過的樓層照常發。單機：`travelTo` 呼叫 `app.mode.groundCarry()`（`GameMode` 預設 `null`），用 `level/GroundCarryStore` 存進 sessionStorage（key `level-flow:ground`，取一次就刪），`installGameplay` 取出交給 `LocalMode` 的第一次 run，重新開始就全部重發。線上：`SessionRoomGame.grounds` 在 `changeLevel` 記下要離開的那層、放到新 session；換章和全隊重來（`start()`）時清掉。瀏覽器照快照的 `pickups` 畫，不用另外處理。彈藥箱的冷卻不記。測試：`GroundMemory.test.js`、`GroundCarryStore.test.js`、`GroundRoomGame.test.js`。
- 畫面：`WeaponPickupViews` 讓本機與線上的槍、近戰武器、治療物和投擲物共用第一人稱的 3D 模型。每種道具的靜態模型快取一份，依關卡擺放點旋轉，地面用一圈共用材質的脈動光環標示，模型外面再套一層高光外框（共用的 `OutlineShell`，見下一條；每種顏色一個：槍和近戰橘色、治療物紅色、投擲物黃色），黑暗場景 10～15 m 外看得到。空掉的點連模型帶外框一起隱藏。不加燈。交換後會顯示留在原地的道具。HUD 的提示從 `PlayerStatus.pickup` 來（`E  PICK UP RIFLE` 或 `E  SWAP FOR RIFLE`）；撿到時不跳字卡。拿球棒時 `PlayerStatus.armed` 為 false，彈藥欄不顯示。

## 治療物、投擲物、跳躍、後座力（G16、G20）

- `CarriedItem`（`Weapon` 子類，抽象）：一小疊物品，`count`／`maxCount`，不用子彈。用完 `depleted`，`LoadoutHolder.update` 把它拿出格子，手上的換到下一格。撿到同一種就疊（`canAbsorb`／`absorb`），放不下的留在地上；滿了就不能撿（`refuses`）；別種就整疊交換。槍不疊，同款也是交換。
- `Bandage`（第 6 格 `healing`，最多 2）：左鍵治療自己、右鍵（`SECONDARY_REQUESTED`）治療前方 2.5 m、70 度內的隊友；3 秒後補 40，這時才扣一個。滿血不能用；換武器（`holster`）、自己或對方死掉都會取消，不扣。`progress(time)` 給 HUD：`PlayerStatus.action` 是「自我治療」「正在治療 ○○」「○○ 正在治療你」，`PromptWidget` 在下方畫字和進度線。
- `Throwable`（第 5 格 `throwable`，最多 2，抽象）用 `ThrowFire` Strategy 丟出：從眼睛沿準心方向，速度 13 m/s 加上 3 m/s 往上，丟出去的東西放進 `ctx.effects`。`Grenade` → `ThrownGrenade`：撞牆、落地會彈，3 秒後爆，半徑 5 m，中心 150、邊緣 30，牆後的擋住。`Molotov` → `ThrownMolotov`：碰到牆或地就破，留下 `FireArea`：半徑 3 m、6 秒、每 0.5 秒 12.5（每秒 25）。傷害都只送 `DAMAGE_REQUESTED`（`kind` 是 `explosion`／`fire`），Session 規則不變，所以不會傷到玩家。 波次之間的休息也照樣結算傷害和擊殺（`GameSession.inCombat`：`playing` 或 `wave-break`），休息前丟出去還沒爆的、還在燒的都算。
- `ctx.effects`：`Effect` 子類，`update(dt, ctx)` 回傳 false 就被 `GameSession.updateEffects` 移除（Playing 和 WaveBreak 都跑）。畫面是 `EffectViews`，依 `kind` 註冊做 mesh 的函式，App 每幀呼叫 `update(dt)`。
- 地上的點：`WeaponCatalog.register(id, { pool })`，pool 就是 marker 種類。`healing` 抽 `bandage`，`throwable` 從 `grenade`、`molotov` 等機率抽；新的治療物、投擲物註冊到對的 pool 就會出現。
- 傷害自己和隊友：`AreaDamage.damageInRadius` 對範圍內的敵人和玩家（包括丟的人）都送傷害，`DamageInfo.friendlyFire` 為 true。Session 只讓這種傷害從玩家打到玩家，子彈和近戰還是打不到隊友。丟的人在爆炸或火燒完前倒地，這種傷害照樣打得到殭屍（和打得到隊友一樣）；倒地的人自己的子彈不算。

## 撿來的近戰和彈藥箱（G18、G19、G13）

- `Katana`（`MeleeWeapon` 子類，第 4 格 `special`）：用 `MeleeSweep` Strategy（`MeleeSwing` 子類），範圍內、前方 150 度、沒被牆擋的殭屍**全部**砍到，各 70，間隔 0.5 秒，距離 2.6 m。
- `Chainsaw`（第 4 格）：`automatic`，按住每 0.1 秒對前方 60 度、3 m 內最近的殭屍打 20（每秒 200）。每次砍扣電，電量 100 約 30 秒用完，沒電 `fire` 回傳 false。換電就是撿另一把鏈鋸（交換）。`Weapon.charge` 讓道具欄顯示剩餘百分比。
- 兩者註冊在 `pool: ['weapon', 'melee']`：一般武器點也可能抽到，`melee` 點只抽這兩把。球棒（第 3 格）不會丟。
- 彈藥箱：關卡 `type: "ammo"` marker → `AmmoCrateField` 裡的 `AmmoCrate`。按 E 把身上所有槍的彈匣和備彈補滿，之後這個箱子休息 60 秒（大家共用）。槍都滿的時候不會用掉。提示：`E  REFILL AMMO`、`AMMO  READY IN 42s`、`AMMO  FULL`。發 `AMMO_REFILLED`。畫面是 `AmmoCrateViews`：橄欖色箱子加綠色脈動外框（`OutlineShell`，每個箱子一個）；休息時外框變成暗綠、不再脈動。
- E 現在交給 `InteractionList`（Composite）：`[PickupField, AmmoCrateField]`，誰在這裡有東西誰回應。兩者都實作 `take(player, ctx)` 和 `offerFor(player, out, time)`；offer 帶 `verb`（PICK UP／SWAP FOR／REFILL）和 `note`（FULL、READY IN …），`PromptWidget` 只照著拼字。

- 跳躍：空白鍵，`PlayerController` 裡組合一個 `Footing`（內含 `JumpMotion`：起跳 4.6 m/s、重力 13，頂點約 0.81 m、約 0.7 秒）。高度是腳的絕對高度：箱頂 ≤ 0.45 m 直接走上去，≤ 0.85 m 要跳上去，更高的擋住；可以站在箱子上、走出邊緣掉下去。`CollisionWorld.move` 多了 `lift` 參數（可踏上的高度），`supportAt`／`ceilingAt` 查腳下的面和頭上的天花板。
- 體力：`PlayerController.stamina`（`limitSprint` 為 true 才限制，只有 `StaminaCues` 會打開；沒有 `play=1` 時不存在）。衝刺且實際速度超過走路的 60%（`SPRINT_MIN_SPEED_SHARE`）才耗體力，站著按 Shift 不耗。
- 後座力：`RecoilKick` 聽自己的 `WEAPON_FIRED`，依武器 id 查表把視角往上（和隨機往旁邊）踢，約 0.25 秒內回來一部分，連射會一路往上飄。每把槍可以有自己的 `recoverShare`（回來的比例，沒寫就是 60%）。數值在 `RecoilKick.standard`：手槍 3.8°、回彈 80%（每發看得到槍口跳一下，約 0.4 秒內大部分回來，連點每發只淨上升約 0.8°）、步槍 0.9°、衝鋒槍 0.6°、霰彈槍 4.5°、狙擊槍 5°、左輪 4°。沒登記的（球棒、投擲物）不踢。射線用的是鏡頭中心，所以上抬後下一發自然打高；線上時送給 server 的視角也已包含後座力。
- 散布：`BloomFire`（包著 `SpreadFire`）給手槍用：第一發準確，連點每發加約 1.1° 散布（最多約 3.4°），停手每秒消 0.04，停半秒就回到準確。手槍冷卻 0.4 秒（每秒 2.5 發），點再快也不會更快；每發 22 傷害（爆頭 ×2），Walker 身體 4 發、爆頭 2 發，Runner 身體 2 發、爆頭 1 發。

## 音效（G10）

- 只有 `play=1` 才裝：`installGameplay` 呼叫 `audio/installAudio.js`，它回傳的物件放進 `gameViews` 每幀 `update`。瀏覽器規定要先點一下或按鍵才會出聲，`WebAudioOutput.unlock()` 在第一次 `pointerdown`／`keydown` 才建立 AudioContext。遊戲暫停（滑鼠解鎖）時 `installAudio` 聽 `pointerlockchange` 呼叫 `pause()` 讓 AudioContext 停住，電鋸的循環聲和正在播的音效一起停，暫停中按鍵也不會喚醒；鎖回滑鼠時 `resume()`。
- 分兩層：`SoundBoard`（純邏輯，有測試）決定播什麼、多大聲、左右聲道；`WebAudioOutput`（瀏覽器）決定聽起來怎樣。`SoundBoard` 用 `SpatialMix` 把世界座標換成左右 pan 和距離音量（30 m 外聽不到），`cooldown` 防止同一個音效疊太多次，`hold`／`loop` 管電鋸這種持續的聲音。
- 規則都是 `SoundRule` 子類，只聽事件：`WeaponSounds`（自己的 `WEAPON_FIRED`、`WEAPON_CHANGED`、`WEAPON_RELOADED`，用 `register(武器 id, { fire, hit, held, working, casing, round, reload })` 查表；`round` 是一發一發裝時每發的聲音，`reload` 是換彈完成的聲音，被開火或倒地打斷的換彈不播）、`HitSounds`（自己子彈的命中、爆頭、擊殺）、`PlayerSounds`（受傷、治療、丟東西）、`PickupSounds`（`register(武器 id, 音效)`：槍是金屬卡榫聲、刀和電鋸是拿起重物的聲音，沒登記的補給品是塞進包包的沙沙聲；彈藥箱是壓子彈的喀喀聲。不用叮咚提示音）、`ZombieSounds`（`register(敵人類別, { spawn, groan, death, groanEvery })`，沒登記的用 `Enemy` 的，表在 `audio/zombieVoices.js`；隨機一隻每 1.5～3.5 秒叫一聲；叫之前先問 `enemy.canGroan()`，預設 true；撲擊者登記 `groanEvery: [5, 9]`，每隻自己計時、不搶共用的叫聲，只在走動（`Pouncer.canGroan()`，pose 為空）時發出小丑般的狂笑 `pouncer_laugh`，蹲下、跳、壓住、恢復時不笑，計時到了就等回到走動再笑；線上靠快照的 `pose` 寫進替身的 `snapshotPose`，一樣會笑）、`WorldSounds`（爆炸、波次開始、清完、結束）、`StoryBeatSounds`（`register(beat, 音效)`，表在 `audio/storyBeatCues.js`；同一刻的兩個 beat 相隔 0.6 秒播，用 `SoundBoard.later`）、`TeammateWeaponSounds`（只有線上才裝：隊友的 `WEAPON_FIRED` 在隊友的位置播，用和 `WeaponSounds` 同一張武器音效表的 `fire`／`hit`，不播電鋸循環；自己的槍不歸它管；槍聲傳得比較遠，用 `SoundBoard.play` 的 `range` 改成 60 m）。武器音效表在 `installAudio.js` 的 `WEAPON_CUES`，新武器加一行，兩個規則都會有。
- 音檔在 `web/assets/sfx/`：刀、爆炸、殭屍從舊專案複製（CC0）；五把槍的槍聲（`gun/`）來自 gunsoundeffect.com；電鋸剪自 BigSoundBank 的 Stihl MS260 錄音（CC0，G28b，`tools/audio/cut_chainsaw.py`）；其他（換彈、一發一發裝、彈殼、子彈打中、受傷、撿東西、丟東西、波次）在 `real/`，來自 BigSoundBank 和 OpenGameArt（CC0，G28，`tools/audio/cut_sfx.py` 剪）。來源都在 `CREDITS.md`。`manifest.json` 是「音效名稱 → 檔名（陣列就隨機挑）」。`SynthSounds.js` 的合成配方只在音檔載入前或載入失敗時出現。
- 受傷聲：`PlayerSounds` 用 `volume` 1.35 和 `duck: true` 播 `hurt`；`WebAudioOutput` 讓它走自己的 bus（仍受音效音量滑桿控制），同時用 `DuckEnvelope` 把其他音效和音樂壓低約 6 dB 約 0.3 秒再回來，所以槍聲和殭屍叫聲裡也聽得到。`hurt` 的 `cooldown` 是 0.35 秒：被三隻圍住每秒約響兩到三次，不會疊成噪音。
- 手槍、衝鋒槍、步槍、狙擊槍開槍後 0.45 秒有彈殼落地聲（`WEAPON_CUES` 的 `casing`，`WeaponSounds` 用 `SoundBoard.later` 照遊戲時鐘延遲，暫停時一起停）。
- 新增武器的聲音：`installAudio` 裡 `WeaponSounds` 加一行 `register`；有音檔就放進 `sfx/`、寫進 `manifest.json`，沒有就在 `SynthSounds.js` 加一個配方。
- 只有合成配方、沒有音檔的音效（`manifest.json` 不用加）：`keycard_take`、`lift_unlock`、`boss_phase`（G62）。
- Reload-start sounds are not subscribed yet; teammate sounds await G8.

## G22 難度倍數

`game/Difficulty.js` 把整個遊戲一起調難或調簡單，不動波次表（`waves/survival.js`）和各種殭屍類別：

- `waves(data)`：回傳放大後的波次資料副本。每種數量和 overflow 都乘 `count`，同時活著的上限也乘（但不超過 `maxAliveCap`，預設 40），生怪間隔除以 `count`（最短 0.05 秒），休息時間不變。
- `tune(enemy)`：速度乘 `speed`，近戰和自爆傷害乘 `damage`。由 `EnemyFactory` 的 `prepare` 在每隻殭屍第一次建出來時呼叫一次；物件池重複使用同一隻，所以不會越用越快。
- `createSession()` 預設使用 `new Difficulty({ count: 10 })`（速度、傷害都是 1 倍，不再偷偷乘 2）。第一波 40 隻、同時最多 30 隻。速度直接寫在各殭屍檔：Walker 4.8 m/s、Runner 5.4、Exploder 4.8，都只比玩家走路 4.5 m/s 快一點（最多快 1 m/s）、比衝刺 7.0 慢，所以走路會被慢慢追上、衝刺甩得掉，體力就是逃命的本錢；Tank 2.5，走路就甩得掉。手槍每秒 2.5 發打 Walker 時它仍以約 0.4 m/s 淨前進（每發停約 0.29 s、退約 0.33 m）；Runner 的 `stunScale` 0.8，停得比較短，同樣火力下淨前進約 1–1.3 m/s。`test/EnemyTypes.test.js` 鎖住這個速度區間。近戰傷害：`Enemy` 預設每秒一下 6（Walker、Runner、Exploder 的爪子），Tank 18；玩家 100 血，站著被 1 隻 Walker 打約 16 秒倒地，被 3 隻圍住約 5 秒，`test/ZombieDamagePacing.test.js` 鎖住這兩個時間。步幅在 `play/zombieMotion.js`，每種都 ≤ 1 m，腳不滑。

## G44 持續生怪（第二章）

第二章是守點，殭屍從左街、右街和北邊停車場（`spawns.zombies` 的四個出生區，停車場有兩個）來。關卡檔有 `stream` 區塊時，`createSession()` 用 `StreamDirector`（`WaveDirector` 的子類別，`openEnded` 為 true）：每 `spawnInterval` 秒從隨機一個出生區抽一個不卡碰撞、離每位玩家至少 3 公尺（`STREAM_PLAYER_CLEARANCE`，站在出生區上的玩家身上不會冒出殭屍）的點生一隻，活著的數量到 `maxAlive`（每多一位玩家加 `perExtraPlayer`，最多 40）就先不生；沒有波次也沒有休息。種類依 `types` 權重抽。數字由 `StreamSettings` 檢查，`Difficulty.horde()` 一樣會放大。

- 第二章：`maxAlive` 14（每多一人 +3）、每 0.14 秒一隻（原本 1.4 秒，後來調成十倍快，所以死一隻幾乎馬上補回上限）、Walker 60 / Runner 28 / Tank 4 / Exploder 8 / Pouncer 4；第一章是 26 隻、每 0.8 秒。
- 挑 director 的順序在 `game/directors.js` 的 `DIRECTOR_CHOICES`（`horde`、`stream`，都沒有就用波次表），要加新的 director 就加一列。
- 欄位說明見 `web/levels/README.md` 的 `stream`。
- **第三章（G53）**：`ch3`、`ch3_2f` 也各有 `stream` 區塊，數字比第二章輕：`{ maxAlive: 8, perExtraPlayer: 2, spawnInterval: 2.2, types: walker 72／runner 18／tank 4／exploder 6 }`（第二章是 14／3／0.14）。以前沒有區塊，走波次表（每波乘 10，第一波 40 隻、同時最多 30 隻）；現在同時最多 8 隻（四人 14 隻）、每 2.2 秒最多補一隻，一分鐘最多約 27 隻，背桶走得慢也有喘息的空間。G94 之後二樓（`ch3_2f`）改成同時最多 12 隻、每 1.4 秒補一隻（二樓只剩找權限卡，不用背桶），一樓不變。只改關卡檔，第一、二章不變。頂樓（`ch3_roof`）是 Boss 戰，由 `BossObjective` 自己出怪（`ownsSpawning`），所以沒有 `stream` 區塊（G58）。

## G32 持續生怪（第一章）

關卡檔有 `horde` 區塊時，`createSession()` 用 `AmbientHordeDirector`（`WaveDirector` 的子類別）代替 `TimedWaveDirector`；沒有 `horde` 的關卡照舊走波次，行為不變（第二章改走下面的 `stream`）。單機和線上 server 都經過 `createSession()`，所以是同一份邏輯。

- `AmbientHordeDirector`：每 `spawnInterval` 秒在某個站著的玩家周圍 `minDistance`～`maxDistance`（18～35 m）的環上生一隻（第一章是 18～50 m，見下面的「從樹林走出來」）。點要通過：在地圖範圍內、不卡碰撞、離所有玩家夠遠、玩家看不到（沒有 `sight` 區塊時：超過霧距離、被牆擋住，或在視野 `viewHalfAngle` 以外），而且走得到玩家（直線走得通，或 `PathFinder` 的路徑不超過直線的 `maxPathRatio` 倍）。活著的數量到 `maxAlive`（隨人數和 `Difficulty` 增加，最多 40）就不生。找不到點就 0.25 秒後再試。
- `DirectionMix`：前、左、後、右四個扇形，權重來自 `directions`，`arcs` 是前後扇形的角度。`back` 可以是 0：後方扇形永遠不抽，`DirectionMix.allows()` 也會擋掉被挪到後方的點（第一章是前 60%、兩側 40%、後 0，`arcs.back` 180，所以兩側一直延伸到正左、正右）。`ForwardGuide` 決定哪裡是「前」：`RouteGuide` 沿 `route`（關卡的路線）往前看 `lookAhead` 公尺，轉角前就先轉向，和玩家面向無關；沒有 `route` 時用 `FacingGuide`（玩家面向）。
- 窄路上兩側的點多半在牆外走不到，會被丟掉重抽；有 `woods` 區塊的關卡改成把點挪到路邊（見下面），不會被丟掉。
- `nextReclaim(ctx)`：離所有玩家超過 `reclaimDistance`（60 m，等於 snapshot 的 `SNAPSHOT_RANGE`，線上玩家不會看到它消失）的殭屍由 `GameSession.despawn()` 悄悄收回物件池，不算擊殺、不發事件，空出的名額會生在前面。
- `openEnded`：開放式的 director 沒有「這一波結束」，`GameSession` 不會進入波次休息。
- `Difficulty.horde(data)` 照 `hordeScale` 放大 `maxAlive`、`perExtraPlayer`、縮短 `spawnInterval`，預設倍率 1，資料不變。
- 任務列：`Objective.statusLine`（預設 `null`）有值時，HUD 最上面的 `StatusLine` 在戰鬥中顯示這行字；沒有值就留白。所有關卡都不再顯示「剩餘 N 隻」（波次休息、等待開始、結算的字照舊）。第一章用 `ReachObjective`（關卡檔 `"objective": {"type": "reach", ...}`）顯示「找到裝甲車」。線上時 `SnapshotWriter` 在 snapshot 加 `line`，client 的 `SnapshotStatus.statusLine` 讀它。
  - 距離和方向（G37b）：`Objective.hintTarget(level)` 回傳狀態列要指向的地點 `{x, z, r}`；它預設跟著 `Objective.focusMarker()`（G60，「現在全隊該去的 marker」，預設 `null`；`focus` 是它的 id），`ReachObjective` 回傳它的 marker（第一章的裝甲車）。`PlayerStatus.target` 抄這個值；`StatusLine` 有 `target` 且玩家還在 `r` 以外時，用純類別 `TargetHint`（`game/objectives/`，公尺和八方向箭頭 ↑↖←↙↓↘→↗，相對玩家面向的方向）把這行補成「找到裝甲車：94 公尺 ↗」（語言鍵 `status.hint`）。線上 snapshot 帶 `focus`（marker 的 id，每張都送）：`SnapshotStatus` 在自己手上的關卡裡找這個 marker 當 `target`；只有 snapshot 沒有 `focus`（舊 server）時才退回 `OnlineMode` 傳給建構子的那個 `hintTarget`，所以線上也有同樣的提示。
- 前方補怪（`front` 區塊，`FrontDensity`）：一直往前衝時，前方 `minDistance`～`maxDistance`（第一章 15～50 m）、左右各 `halfAngle`（45°）內的活殭屍少於 `target`（第一章 14）就用 `front.interval`（1.5 s）的節奏補，補的點從霧外開始（看不到出現），**不受 `maxAlive` 限制**，只受 `maxAwake`（40，三人最多 48）限制。被一般殭屍碰到一次扣 6 血（Tank 18；Exploder 貼身點燃 0.7 秒引信後爆炸，40 爆炸傷害），所以 `interval` 是強度旋鈕：越小，衝刺不開槍越快死。
- 休眠（`rest` 區塊，`HordeLod`、`DormantHorde`）：離所有玩家超過 `sleepDistance`（第一章 40 m，要 ≥ 霧距離，沒人看到它消失）、又不在玩家前方 `aheadAngle`（75°）內的殭屍，變成只剩 `{type, x, z, health, speed}` 五個數字的紀錄（`GameSession.despawn()`：沒有模型、沒有 AI、不找路、不進 snapshot），不算在 `maxAlive` / `maxAwake`，前方的名額照樣補。休眠的紀錄每 `rest.interval`（0.25 s）以自己速度 × `drift`（1）朝最近的玩家直線走一點（沿牆滑，不穿牆）；玩家回頭到 `wakeDistance`（24 m，小於 `sleepDistance`，不會在邊界閃爍）內，最近的先醒，每次最多 `wakePerCheck`（3）隻，醒來帶著原本的種類和血量，不發 `ENEMY_SPAWNED`（不會有生怪音效）。休眠總數最多 `maxDormant`（120，上限 400），滿了就忘掉離玩家最遠的那筆。每筆紀錄是固定的小物件重複使用，滿 120 筆也只有幾 KB，休眠期間不配置新物件。判定在 server 上做，client 只看到醒著的殭屍，snapshot 不變。沒有 `rest` 的關卡不受影響。
- 找路預算（`pathSearchesPerStep`，`PathBudget`）：BFS 找路是伺服器一步裡最貴的事（40 隻時佔 94%），而且很多隻同一步一起找會卡一下。現在殭屍和玩家之間直線走得通（`PathFinder.lineFree`）就不找路，直走；要找路的每步最多 `pathSearchesPerStep`（3）個，沒輪到的下一步再找；`PathFinder.warm()` 在開局先把格子快取算好，第一次找路不會卡。沒設這個數字（其他關卡）就不限。
- 難度漸進（`ramp` 區塊，`HordeRamp`／`RouteHordeRamp`，Strategy＋Null Object）：`ramp.points` 是沿 `route` 的幾個點，`at` 是路線的比例（0～1，要遞增），`strength` 是那裡的屍潮強度（0 以上、最多 1），`types` 是各種殭屍權重的倍率（沒寫就是 1）。點和點之間線性內插，第一個點之前、最後一個點之後維持端點的值。進度看**最前面的玩家**在路線上的位置（`RouteGuide.progress / length`），只會前進不會後退：回頭走不會讓屍潮變少；和時間無關，站著不動屍潮不會變強。director 每次要生怪前問一次 ramp（`survey`），所以進度變化最晚在下一隻該生的時候生效。強度 `s` 套在：`maxAlive`（含多人加成）和前方補怪用的 `maxAwake` 都變成 `max(1, round(原值 × s))`，`front.target` 同樣縮；`spawnInterval` 和 `front.interval` 都除以 `s`；種類權重乘 `types` 倍率。休眠醒來（`HordeLod`）不經過 ramp：它們是已經生過的殭屍。沒有 `ramp` 的關卡用 `HordeRamp`（永遠滿強度，數字原封不動），行為完全不變（`test/HordeRamp.test.js` 用同一個種子比對過整串生怪）。`ramp` 必須搭配 `route`，否則 `HordeSettings` 直接報錯。單機和 server 都經過 `createSession()`，所以兩邊一樣。
  - 第一章（路線約 292 m）：前 20%（約 58 m，直路前段）強度 0.35、Runner 權重 ×0.3 → 單人同時最多 9 隻、前方補到 5 隻、清醒上限 14、一般生怪每 2.3 秒、前方補怪每 4.3 秒，Runner 約佔 13%（原本 33%）；20%～60%（約 175 m，第二段橫街尾）線性升到滿強度（26 隻、前方 14、每 0.8／1.5 秒、Runner 33%），之後維持。要調整只改 `web/levels/ch1.json` 的 `horde.ramp`。
- 從樹林走出來、不在視野裡出現（`sight`、`woods` 區塊，AOOP-071）：
  - 視線（`HordeSight`，Strategy）：`createSight()` 在有 `sight` 區塊時給 `CameraSight`，問的是畫面真的畫得出來嗎：殭屍取腳到頭頂幾個高度（`sight.heights`）× 從左手到右手（`sight.halfWidth`）的直排：間隔不超過 12 cm 的平均直排，再加上每根樹幹、每個箱子的影子邊緣兩側各 2 mm 的直排，所以再窄的縫看得到一條身體都算（只取平均直排時，隔著樹林從幾公分寬的樹幹縫看到的一條身體會漏掉）。第一章取 0.1／0.9／1.4／1.85 m、左右各 0.55 m，涵蓋最寬最高的 Tank（手到手約 ±0.5 m、頭頂約 1.85 m），`test/Ch1Emerge.test.js` 用網格的手和頭的位置檢查這件事。任一點同時在視錐內（左右 `viewHalfAngle`、上下 `sight.verticalHalfAngle`，用玩家的 yaw／pitch）、**視線深度**（沿鏡頭方向的距離，不是直線距離，因為 three.js 的霧和遠裁切面都看深度）小於 `fogDistance`、而且從眼睛（`eyeHeight`）過去沒被擋到，就算看得到。會擋的只有玩家看得到的箱子（隱形牆 `visible:false` 不算；`sight.boxCover: false` 時箱子也不算）和樹幹（`FoliageCover`：關卡裡 `cover` 列出的道具，半徑是道具寬度一半 × `trunkScale`，4 m 網格查詢）。倒地的玩家也有眼睛，所有活著的玩家都算。沒有 `sight` 區塊時用 `LegacySight`，就是原本的判斷，一個字都沒改（`test/HordeLegacyPin.test.js` 用原本程式的整串生怪、休眠、醒來釘住）。
  - **第一章不算任何遮擋**（`cover: []`、`boxCover: false`），只靠畫面邊緣和霧。實機逐幀比對（同一幀畫有這隻和沒這隻）發現，被判定「躲在 3～5 m 外樹幹或車後」的殭屍還是有 4～19 個像素露出來：
    - 樹是 `ForestProps` 自己長出來的：會彎、傾斜到 14°、有些道具根本沒畫，和道具的位置和寬度對不起來；
    - 樹和車輛殘骸的碰撞是方盒，殘骸有車窗和車底的縫。
    - 遮擋只多給約 5% 的生怪機會，所以拿掉。遮擋的程式（含影子邊緣取樣）留給畫的東西和碰撞一致的關卡用。
  - 霧量測：第一章調色盤的 FogExp2 density 0.058，`Atmosphere` 把遠裁切面放在剩 1% 顏色的地方：√ln100 ÷ 0.058 ≈ **37.0 m**（瀏覽器裡實測 `camera.far` 36.9994）。殭屍材質的霧深度再乘 0.85，所以 37 m 以內都可能看得到一點；原本的 `fogDistance` 28 m 太近（28 m 時殭屍還留約 15% 顏色）。垂直 FOV 70°，16:9 左右各 51.2°、21:9 各 58.5°。第一章因此設 `fogDistance` 38、`viewHalfAngle` 70、`verticalHalfAngle` 45，都比實際多一點餘裕；`test/Ch1Emerge.test.js` 直接從調色盤算出遠裁切面來檢查。
  - 位置（`SpawnPlacement`，Strategy）：`createPlacement()` 在有 `woods` 區塊時給 `WoodsEdgePlacement`：環上抽到的點沿最近一段路線的橫切方向挪到離中線 `woods.inner`～`woods.outer`（第一章 6.6～8.1 m）的地方，同一側、同樣的前後位置。第一章的隱形牆在 8.75 m、樹排從 9.4 m 開始，所以這是樹前的灌木叢，殭屍從那裡朝玩家走上路。挪完要是離別段路太近（轉角）或變成在後方，就丟掉重抽；之後照樣檢查碰撞、`_walkable`（走得到）和視線。沒有 `woods` 時用 `RingPlacement`，就在環上（原本的行為）。
  - 休眠和醒來也問視線（`createRestSight()`：有 `sight` 給 `CameraSight`，沒有給 `BlindSight`＝沒人在看，和原本一樣）：有人看得到的殭屍不休眠；會被看到的休眠紀錄不醒，而且只漂到 `wakeDistance` 內 1 m 就停下來等，等所有人都轉開才醒。原本醒來沒有任何視線檢查，`wakeDistance` 24 m 又比霧近，玩家回頭就會看到殭屍憑空冒出來，這是這次修的主要原因之一。
  - 限制：第一章路寬加隱形牆只有 17.5 m，玩家看著前方時，旁邊 18 m 以上又不在視野裡的點幾乎不存在，所以近距離的生怪只會在玩家轉頭看別處時發生；平常殭屍是從前方霧裡的路邊走出來。樹林本身（隱形牆外）沒有碰撞也不能走，殭屍不會從林子深處穿出來，而是從樹前的灌木叢走出來。
  - 驗收：`test/Ch1Emerge.test.js` 用獨立寫的鏡頭模型（21:9、遠裁切面 37 m、看得到的箱子和樹幹會擋；Tank 大小的整個身體，左右每 5 cm、上下 5 個高度。第一章的視線不算遮擋，所以這個模型實際檢查的是視錐和霧，比視線寬鬆的遮擋部分不算數；遮擋要看實機逐幀比對）跑兩分鐘的第一章：「來回走」（單人兩個種子、三人一個種子，路線 60～250 m 來回，會左右看、回頭、低頭）和「衝刺不開槍再折返」（單人、三人各一個種子），玩家會射殺 9 m 內看得到的殭屍，所以出怪量和實際遊玩相近（每場新生 63～75 隻）。每一隻出現的殭屍都沒被任何人看到，也沒有一隻生在所有玩家的後方（三人時偶爾會在其中一人的後方，但在別人前方）。醒來在正常遊玩裡很少發生（來回走 0～1 次）。單人「衝刺再折返」每次都會醒（另外掃過的 20 個種子醒 1～4 次），測試要求這一場至少醒一次，並檢查醒來時沒被看到；三人分散時有沒有殭屍休眠看種子（20 個種子裡 3 個沒醒），所以三人那場只要求生成。休眠和醒來的視線規則另外由 `test/HordeRestSight.test.js` 直接檢查（看著就不醒、轉身才醒、沒有 `sight` 區塊照舊）。同一個測試換回舊設定會失敗（看得到、從後方生）。
- 量測：`node tools/perf/horde.mjs --zombies 40 --players 3`（server 一步的耗時，不開瀏覽器）、`node tools/perf/bench.mjs --level ch1 --zombies 60`（畫面）、`node tools/perf/bench.mjs --level ch1 --teammates 2`（單機 AI 隊友；`teammates.*Ms` 是 `BotSquad.update` 一步）。
- 新增另一種生怪方式：繼承 `WaveDirector`，在 `createSession()` 之外的地方註冊或換上去，不要在 `GameSession` 加判斷。

## G54 第一章固定生怪（約 80% 固定、約 20% 隨機）

第一章原本整條路都靠 `AmbientHordeDirector` 一直隨機生，清掉也馬上補，玩家沒機會停下來撿武器。G54 改成：大部分殭屍擺成幾群固定在路上，走近才放出來、站著不動、有人靠近才醒，打完就不再補；隨機生怪只剩一小股細流，讓路不會完全空掉。關卡檔有 `ambush` 區塊（還要有 `horde` 區塊）時，`directors.js` 的第一列（`block: 'ambush'`）用 `LayeredDirector` 把 `AmbushDirector`（固定的）和 `AmbientHordeDirector`（隨機的）疊起來；沒有 `ambush` 的關卡照舊。單機和 server 都經過 `createSession()`，兩邊一樣。

- `AmbushSettings`（`game/horde/`）：檢查 `ambush` 區塊，欄位名稱寫在錯誤訊息裡。`spawnDistance`（玩家進到這個距離，這群才放出來）、`wakeDistance`（群裡任何一隻離玩家這麼近就整群醒）、`patience`（一群放不出去的最長等待秒數）、`perExtraPlayer`（每多一位玩家，每群多這個比例）、`groups`。每一群 `AmbushGroupSpec`：`id`、`marker`（關卡標記的 id）或 `at: [x, z]` 擇一、`radius`（殭屍站在中心這個半徑內）、`count`、`wakeDistance`（選填，蓋過預設）、`types`（選填，這群的種類權重，沒寫用 `horde.types`）。數量另外乘 `Difficulty.hordeScale`。
- `AmbushGroup`：一群在一局裡的狀態，`waiting` → `placing` → `done`。`done` 是終點：打死或放不出去的都不會再放。
- `AmbushDirector`（`WaveDirector` 的子類別）：每次被問就看每一群。玩家（活著、沒倒地）進到 `spawnDistance` 就開始放，每次放一隻，點從群中心 `radius` 內抽：在地圖內、不卡碰撞、離每個玩家 ≥ `horde.minDistance`、**沒有人看得到**（和隨機生怪同一個 `HordeSight`）、**不在所有玩家的後方**（同一個 `ForwardGuide`；玩家跑過頭的群不會在他背後冒出來）。`spawnDistance` 必須大於 `horde.fogDistance`（所以放出來時在霧外、沒人看到）也小於 `reclaimDistance`。同時醒著的數量照 `horde.maxAwakeFor()` 的上限，滿了就等。`patience` 秒內沒放完的就丟掉（`dropped`）。
- `GuardPost`（`enemies/`）＋ `Enemy.guard`：群裡的殭屍共用一個站崗點。還沒醒時 `Enemy.update` 直接跳過腦（不動、不找路、不攻擊）；有玩家進到 `wakeDistance` 或群裡任何一隻受傷，整群同時醒，之後和一般殭屍一樣追人。導演在 `nextSpawn` 的 `result.guard` 放站崗點，`GameSession.spawnDue` 套到剛生出來的那一隻（只套這一隻）；池裡的殭屍重用時 `guard` 會清掉。其他導演不寫 `result.guard`，行為不變。
- `LayeredDirector`（Composite）：依序問每個部分有沒有下一隻，先有先贏；`main` 部分（第一章是隨機的那個）的 `settings` 當整體的 `settings`，`createSession()` 因此照舊讀到 `rest`、`pathSearchesPerStep`。`spawned[i]` 記每個部分放了幾隻（除錯和量測用）。
- 隨機的那約 20%：`ch1.json` 的 `horde` 改成 `maxAlive 6`、`perExtraPlayer 2`、`spawnInterval 4`，**拿掉 `front`**（不再把前方補到 14 隻）。`ramp` 還在，所以前 20% 路更稀。休眠（`rest`）照舊：被丟在後面的殭屍（包括固定群醒了之後沒打死的）會休眠、玩家回頭再醒。
- 第一章九群（沿 `horde.route`，由開頭往終點）：`camp`（0, -46）5 隻、`truck`（0, -72）6、`bend`（-1, -98）7、`mid`（30, -100）7、`cabin`（62, -99）8、`corner`（90, -118）8、`wrecks`（90, -146）9、`last_leg`（90, -170）9、`car`（90, -184）7，共 66 隻（單人）；前三群沒有 Tank，越後面越接近 `horde.types` 的原比例。群中心離武器和補給點很近，所以是「先清群、再安心撿」。數字都在 `ch1.json` 的 `ambush`，改檔就好。
- 量測（`tools/sim/run.mjs` 的模擬玩家，單人 normal 20 局，種子 1～20）：每局遇到的殭屍 77 隻（固定 66、隨機約 12），固定佔約 84%；舊的是 81 隻全部隨機。身邊 30 m 內沒有任何殭屍的時間 21%（舊 7%），過關 19/20（舊 3/20），平均每局死 0.1 次（舊 0.8）。隨機那份是照時間算的，玩家停越久遇到越多，所以實際比例會隨玩的速度在 80/20 附近浮動。
- 驗收：`test/Ambush.test.js`（設定檢查、群的狀態、導演放出的位置／不被看到／不在後方／上限／只放一次、疊加導演、director 表、第一章資料、真的 `createSession` 跑一段：站著不動、走近才醒、打光不再生）、`test/GuardPost.test.js`。舊的第一章隨機生怪設定原封不動放在 `test/support/ch1AmbientHorde.js`，`HordeLod`、`HordeRamp`、`HordeLegacyPin`、`StreamDirector` 的測試用它當「滿強度的隨機生怪」。
- 新增另一批固定群：在關卡檔的 `ambush.groups` 加一列，不用改程式。

### G47 一區一區清（`EncounterZones`）

G54 之後第一章已經是「每區一大群、打完不補」，G47 再補上「區」的概念：把路切成幾區，清空一區後那一區的隨機生怪改成「先安靜 18 秒喘口氣，之後每 6 秒一批，單人每批 4 隻、場上最多 8 隻，每多一人每批多 3 隻、上限多 6 隻」（G63 改成一批一批來，G64 加上喘口氣和照人數調整；原本是壓成零星一兩隻），讓玩家清完一區後還要面對一波波追上來的殭屍、邊走邊打進下一區。關卡檔 `horde.zones`（要有 `horde.route`；沒寫的關卡照舊，第二、三章沒有）：

```json
"zones": {
  "clearedAlive": 2,
  "trickle": { "quietSeconds": 18, "interval": 6, "batch": 4, "maxAlive": 8, "perExtraPlayer": { "batch": 3, "maxAlive": 6 } },
  "list": [ { "id": "camp", "to": 0.32, "groups": ["camp", "truck"] }, ... ]
}
```

- `ZoneSettings`（`game/horde/`，由 `HordeSettings.zones` 讀）：`list` 依序把路切成幾段，`to` 是路線進度（0～1）的終點，起點是上一區的 `to`，最後一區要到 1；`groups` 是這一區的 `ambush.groups` 的 id，一個 id 只能在一區。`clearedAlive`：這一區的固定群都放完後，還活著的（站在這一區崗哨下的）殭屍剩這麼多以下，就算「已清空」。`trickle`（讀成 `ZoneTrickle`）：清空的區裡，單人時隨機生怪最多同時活幾隻（`maxAlive`）、幾秒來一次（`interval`）、一次來幾隻（`batch`，整數 1 以上，沒寫就是 1）；`quietSeconds`（0 以上，沒寫就是 0）是清空後先完全不生怪的秒數；`perExtraPlayer { batch, maxAlive }`（0 以上，沒寫就是 0）是每多一位玩家加多少，寫法和 `HordeSettings.maxAliveFor` 一樣，`maxAliveFor(players)`、`batchFor(players)` 算出實際數字。舊的關卡檔沒有新欄位也照樣能用。欄位錯誤會帶路徑丟錯。
- `EncounterZones`（`game/`，`WaveDirector` 的子類別、從不生怪）：每一步看最前面那位活著的玩家走到路線的幾成（只增不減，回頭不會讓清掉的區重來），算出目前在哪一區；每一區的所有群都 `done`、而且屬於這些群的殭屍（用 `GuardPost` 辨認）活著的不超過 `clearedAlive`，就標成已清空並發一次 `EVENTS.ZONE_CLEARED { zoneId, index }`。清空是永久的。`trickle` 屬性：玩家所在的區沒清空是 `null`；清空後前 `quietSeconds` 秒是 `QuietTrickle`（狀態物件，`maxAliveFor()` 和 `batchFor()` 都回 0，所以什麼都不生；時間是每步 `update(dt)` 累加的模擬時間，不用牆上時鐘，每區各記清空的時間 `clearedAt`）；之後才是 `ZoneTrickle`。`EVENTS.ZONE_CLEARED` 還是會發、也還是轉給線上玩家（別的程式可以聽），只是 HUD 不再顯示提示。
- `ZoneRamp`（`game/horde/`，`HordeRamp` 的 Decorator）：包住原本的 `RouteHordeRamp`，清空的區裡 `count()` 直接是 `trickle.maxAliveFor(人數)`、`interval()` 直接是 `trickle.interval`、`batch()` 是 `trickle.batchFor(人數)`，人數是 `survey(standing)` 看到的還站著的玩家（倒地的不算；取代原本的，不是只往下壓；所以可以比原本的 6 隻、4 秒更多更快）；沒清空的區原樣穿過去。種類比例照舊，照 `HordeRamp`（越後面越強）。`HordeRamp.batch()`（基底回 1）是一次生幾隻的多型方法，`AmbientHordeDirector` 等間隔時間到，就生到 `ramp.batch()` 隻為止，每隻都照原本的規則（不在玩家後方、不在視線內、從樹林邊緣、`DirectionMix`／`HordeSight`／`FoliageCover`），場上活的到了 `count()` 或找不到合適的點就提早收，然後才開始算下一個間隔；導演裡沒有任何關卡判斷。沒清空的區和第二、三章 `batch()` 都是 1，行為和以前一樣。
- 接法：`directors.js` 的 `ambush` 那一列，`horde.zones` 有寫才建 `EncounterZones`，把 `ambient.ramp` 換成 `ZoneRamp`，並把 `EncounterZones` 放進 `LayeredDirector` 的最後一個部分（`spawned[2]` 恆為 0）。zones 裡寫了 `ambush.groups` 沒有的 id 會在建導演時丟錯。單機和 server 都經過 `createSession()`，規則一樣；`ZONE_CLEARED` 由 `EventRelay` 轉給線上玩家，`NetEventTranslator` 照名稱再發一次。
- HUD：沒有提示（G63 拿掉了「這一區安全了」，`EventCard` 不再聽 `ZONE_CLEARED`）。
- 第一章五區（路線進度）：`camp` 0～0.32（`camp`、`truck`，11 隻）、`bend` ～0.53（`bend`、`mid`，14 隻）、`cabin` ～0.70（`cabin`，8 隻）、`corner` ～0.88（`corner`、`wrecks`，17 隻）、`finale` ～1（`last_leg`、`car`，16 隻）。清空後先安靜 18 秒，之後每 6 秒一批：1 人每批 4 隻、場上最多 8 隻；2 人 7／14；3 人 10／20（原本最多 6 隻、每 4 秒一隻）。
- 驗收：`test/ZoneSettings.test.js`、`test/EncounterZones.test.js`、`test/ZoneRamp.test.js`、`test/Ch1EncounterZones.test.js`（資料涵蓋所有群、真的 `createSession` 走到第一區清空、清空後 18 秒內不生怪、之後單人每批 4 隻不超過 8 隻、三人每批最多 10 隻不超過 20 隻）、`test/AmbientHordeBatch.test.js`（導演一次生一批）、`test/HordeRamp.test.js`、`test/ZoneClearedRelay.test.js`。
- 調整：改 `ch1.json` 的 `horde.zones`（邊界、哪些群算同一區、門檻、細流），不用改程式。

## 新增武器

1. 從 `weapons/Weapon.js`、`weapons/Pistol.js`、`test/Weapon.test.js` 開始，新增自己的檔案與具名 export，不更動 Pistol 範例來冒充新武器。
2. 繼承 Weapon，constructor 呼叫 super，提供唯一 `id`、`magazine`、`reserve`、`reloadSeconds`、`cooldownSeconds`、`fireMode`。子彈數是非負整數、彈匣與時間必須為正值。
3. 覆寫 `createShot(ctx)`，回傳 `{damage,range}`。固定規格可在模組層 Object.freeze 一次；不要每幀建物件。沿用 HitscanFire，或自行寫 `fire(shot,ctx,ownerId)` Strategy。
4. 命中時只發 DAMAGE_REQUESTED，不直接讀 Walker 類別或扣血。視覺／音效用 onFired 或訂閱 WEAPON_FIRED，別把 Three.js 引進純邏輯基底。
5. 在共用組合入口 `play/installGameplay.js` 匯入新類別，呼叫 `player.weapons.add(new 你的類別())`。WeaponHolder 已支援數字鍵切換，不需改 Enemy。
6. 自己補假時鐘測試（射速、空彈、換彈、切槍），用 Conventional Commit 提交，一把武器一組 commit。

### G17 狙擊槍

- `Sniper`：傷害 150（G97 起實際由 `LethalShotDamage` 決定，見下方 G97）、射程 120 m、5 發彈匣／25 備彈、每發間隔 1.2 秒，換彈 2.8 秒。沿用 `Weapon` 與 `HitscanFire`，地上撿到後放主武器格。
- 在 `installGameplay` 的 `WeaponCatalog` 註冊，加入 `weapon` 牌堆；沿用共用拾取輪廓及 HUD 彈藥，另有側欄圖示、第一人稱模型與動畫。右鍵開鏡見下面「G40」。
- `?play=1&debug=1` 的 `__gameDebug.giveSniper()` 可直接裝備並更新 HUD，供煙霧測試。

### G40 狙擊槍開鏡與穿透

- **穿透**：`Sniper` 預設的 `fireMode` 改成 `PiercingHitscanFire`（Strategy，和 `HitscanFire`、`SpreadFire` 並列，`maxTargets` 預設 10）。一發子彈沿射線打中所有活著的殭屍，**由近到遠**，最多 10 隻（超過的取最近的 10 隻）；每隻各發一個 `DAMAGE_REQUESTED`，爆頭／身體照該殭屍的命中點高度各自判定，傷害不遞減。**碰到第一面牆就停**（`ctx.collision.raycast`），牆後的殭屍不會中。`ctx.shotTargets` 裡的東西（燃料桶）也會擋住子彈：比它近的殭屍照打，桶子被打中（`shoot`）、後面的不再打；但前面已經打滿 10 隻就到不了桶子。死掉的殭屍跳過，不占名額。
- **回傳值**：和 `HitscanFire` 一樣是最近的一個命中 `{targetId, hitPart, distance}`（沒打中是 `null`），多了一個 `hits`：依距離排好的全部命中，每個 `{targetId, hitPart, distance}`（桶子是 `hitPart: 'object'`）。其他武器的回傳形狀沒變；`WEAPON_FIRED` 的 `hit` 只用到「有沒有命中」和第一個（準星、音效、網路事件的 `hitSummary`），不需要改。
- **線上**：伺服器的武器目錄用同一個 `new Sniper()`，所以規則一樣；每隻殭屍的傷害由伺服器各發一個 `DAMAGE_REQUESTED`（`entity.damaged` 事件各一個）。
- **開鏡（ADS）**：持狙擊槍按右鍵切換開鏡。`Weapon.scopeZoom`（預設 `null`；`Sniper` 是 3.5 倍）表示這把武器有沒有鏡；新類別 `ScopeState`（純邏輯，`weapons/`）聽自己的 `SECONDARY_REQUESTED`，手上武器有 `scopeZoom` 才切換，並且在**切槍、開始換彈（含最後一發自動換彈）、死亡／倒地／不能行動**時自動退鏡；換彈中不能開鏡。`ScopeView`（`views/`）負責畫面：鏡頭 FOV 變成 `70 / 倍率`（約 0.12 秒緩動）、滑鼠轉動同比例變慢（`PlayerController.lookScale`）、黑色圓框＋細十字＋紅點（`hud.css` 的 `.scope-overlay`）、藏起第一人稱槍模和一般準星（`FirstPersonWeapon.visible`、`body.is-scoped`）。`PlayerCombat` 帶著它：每幀 `update`，視窗失焦／解除滑鼠鎖定就退鏡。單機（`installGameplay`）與線上（`OnlineMode`，手上武器取自 `RemoteLoadout`，`WeaponSpecs` 帶 `scopeZoom`）都接了，伺服器不需要知道開鏡。
- **右鍵的優先順序**：右鍵永遠是「手上這件東西的第二個動作」，不是全域的治療鍵。`SECONDARY_REQUESTED` 照舊交給 Session 呼叫 `weapon.secondary(ctx)`（`Weapon` 預設什麼都不做，只有繃帶覆寫成治療前方隊友），同一個事件 `ScopeState` 也聽。拿狙擊槍：開鏡，`Sniper.secondary` 是空的，所以不會治療；拿繃帶：治療前方隊友，繃帶沒有 `scopeZoom`，所以不會開鏡；其他武器：兩邊都不做事。也就是說要治療隊友必須先切到繃帶（第 6 格），沒有衝突，也沒有任何地方判斷武器種類。

### G97 狙擊槍一槍斃命，打 BOSS 扣 3%

- **規則**：狙擊槍打中 BOSS 以外的殭屍（走路、跑者、坦克、自爆、撲擊者）一律直接打死；打中 BOSS 一發扣 BOSS **最大血量**的 3%（`BossRules.lethalHitShare` = 0.03；最大血量照 `Boss.muster(人數)` 算，所以多人時一發扣得多）。爆頭不會變成 6%。穿透照舊：一發照 G40 由近到遠打中最多 10 隻，每隻各自套用這條規則（BOSS 前面的殭屍死掉，BOSS 照樣扣 3%）。
- **設計（Strategy + 多型）**：新檔 `weapons/ShotDamage.js`：抽象 `ShotDamage.infoFor({shot, enemy, ownerId, hitPart, weaponId})` 決定一發子彈對一隻殭屍造成的 `DamageInfo`。`FlatShotDamage` 是原本的「`shot.damage`」；`LethalShotDamage` 問殭屍自己 `enemy.lethalHitDamage()`。`PiercingHitscanFire` 多一個 `damage` 選項（預設 `FlatShotDamage`），`Sniper` 預設的 fire mode 換成 `new PiercingHitscanFire({ damage: new LethalShotDamage() })`。`Enemy.lethalHitDamage()` 預設回傳剩下的全部血量，`Boss` 覆寫成 `maxHealth * rules.lethalHitShare`。`Enemy`、`Sniper`、fire mode 都沒有判斷種類。
- **固定傷害**：`DamageInfo` 多一個 `fixed`（預設 `false`）；`DamagePipeline.apply` 遇到 `fixed` 的傷害不跑規則鏈（所以 `HeadshotRule` 不會加倍）。其他武器的 `DamageInfo` 都是 `fixed: false`，行為不變。
- **線上**：伺服器的武器目錄用同一個 `new Sniper()`、跑同一個 `GameSession.resolveDamage`，單機和線上一樣。
- 測試：`test/SniperLethalShot.test.js`（真的殭屍和 BOSS、1／3 人、爆頭、穿透、步槍不變、pipeline 不改 `fixed`）。

### G23 衝鋒槍和左輪

- `SubmachineGun`（id `smg`）：傷害 13、40 發彈匣／240 備彈、0.06 秒冷卻（約每分鐘 1000 發）、2.4 秒換彈、散布 0.02、射程 45 m，按住連射。
- `Revolver`：傷害 90（打身體一發倒 walker）、6 發／36 備彈、0.75 秒冷卻、射程 70 m，一次點一發。一發一發裝（`RoundByRoundWeapon`）：甩出彈巢 0.8 秒，之後每 0.5 秒裝一發，裝滿 6 發 3.8 秒；裝到一半按左鍵就停止換彈直接開火。腎上腺素的換彈加速照樣適用。
- 兩把都放主武器格，只能在地上撿到。

### G1 武器與散布

- `Rifle`：傷害 24、30 發彈匣／210 備彈、0.095 秒冷卻、2.5 秒換彈、單顆彈丸散布 0.006，可按住連射。
- `Shotgun`：每顆傷害 15、每發 9 顆彈丸、6 發彈匣／36 備彈、0.85 秒冷卻、散布 0.065。一發一發裝：準備 0.4 秒，之後每 0.55 秒塞一顆，裝滿 6 顆 3.7 秒。每次點擊只消耗一發，完成全部彈丸後只發一次 WEAPON_FIRED。
- 上述數值取自舊 prototype 的 player/player.js；射程沿用現有武器契約的 60 公尺，不引用 reference/ 模組，也不移植後座力、熱量或移動散布加成。
- `SpreadFire` 以均勻圓盤取樣偏移，轉換到瞄準方向的正交平面後正規化，各彈丸委派既有 `HitscanFire`，因此沿用最近命中、牆壁遮擋、爆頭與 Session 傷害流程。回傳第一顆命中摘要，全部未命中則回傳 null，不修改共用 ctx.aim。
- 亂數可用 `new SpreadFire({rng})` 注入，否則採用 `ctx.rng`；測試不依賴 Math.random。`WeaponTrigger` 僅送輸入命令，Session 仍決定是否允許開火，Weapon 仍管理彈藥與模擬時鐘 deadline。

### 第一人稱武器模型（G25，接 G9 的 `WeaponRig`）

- 只有 `?play=1` 才建立：`installGameplay` 建 `views/weapons/FirstPersonWeapon.js`，設成 `app.overlay`。`App` 每幀呼叫 `overlay.update`，`PostFX.render` 在場景畫完、後製之前畫它。沒有 `play=1` 時 `overlay` 不存在，畫面不變。
- 誰畫什麼：`views/standardViewModels.js` 把武器 id 對到 `WeaponView` 子類（握的位置、動畫片段），`models/standardModels.js` 對到模型工廠。手槍是 G9 的 `pistol.glb`，其他十把用 `models/ModelKit.js` 拿 Three.js 幾何體拼，顏色取 `art/style/chapters/weapons.json` 的 `_assets.colors`。
- `views/HeldWeaponDriver.js` listens for WEAPON_CHANGED, WEAPON_FIRED and WEAPON_RELOADED. It still polls reloading and progress(time), including reloadSecondsLeft(time), so equipping during a reload works.
- 槍口火光只在模型有 `muzzle` 標記時出現（只有槍有）。武士刀每刀左右交替，和 `SlashWidget` 的刀光同步；刀光畫在 HUD 的 canvas 上，在模型前面，不會被擋住。
- 新增一把武器的樣子：寫一個 `WeaponView` 子類（`views/RifleView.js` 當範例，常用動畫用 `views/ClipKit.js`），寫模型工廠，然後在上面兩個檔案各加一行。
- 除錯：`?play=1&debug=1` 時 `window.__weaponView.equip('katana')` 換成任一把，`freeze('fire', 0.05)` 停在某個動畫瞬間，`now()` 看現在播什麼。

## 新增敵人類型

殭屍近戰的高低差規則（`enemies/AttackReach.js`，數字在 `enemies/attackReachSettings.js`）：`Enemy.canAttack` 先比雙方腳底高度，目標比殭屍高超過 `up`（1 公尺）或低超過 `down`（1 公尺）就打不到，單機和 server 共用同一份 `Enemy`，所以兩邊一樣。殭屍不會爬箱子，玩家站地面、起跳（最高約 0.81 公尺）、站在 1 公尺以下的矮箱上都還是打得到；站在 1.1 公尺以上的高箱（第二章有 1.1、1.15、1.4）或殭屍所在樓層差超過 1 公尺的地方，近戰碰不到。這是刻意只擋高箱：低箱殭屍還是打得到，所以矮箱不是安全點；高箱要玩家先跳上去（一次最多爬 0.85 公尺，見 `Footing`），能站上去的地方本來就有限，站上去也只是躲近戰，仍然會被爆炸和遠程效果影響。`Exploder` 沿用同一個判定，所以也不會在高箱下點燃引信。
已註冊 `walker`、`runner`、`tank`、`exploder`、`pouncer`（見下面「G65 撲擊者」），以及第三章頂樓的 `boss`（見下面「G38 最終 Boss」）。Runner：40 HP、速度 5.4、近戰 6（共用 `Enemy` 預設）；Tank：240 HP、速度 2.5、近戰 18；兩者沿用每秒一次近戰。Exploder：50 HP、速度 4.8，接觸玩家（高度差在 `AttackReach` 範圍內、視線無遮擋）時點燃引信（`FuseState`，秒數在 `enemies/exploderSettings.js`，目前 0.7 秒），引信燒著時原地不動、身體閃紅、發出 `ENEMY_FUSE_LIT`（播嘶嘶聲）；時間到，或引信期間被打死，就立刻爆炸：以身體中心為球心、半徑 3 公尺（含目標身體半徑）內、無牆壁遮擋的存活玩家**和其他殭屍**各受 40 爆炸傷害（`effects/AreaDamage.js` 的 `damageInRadius`，`spherical`），再向自己送出致死傷害，並發出 `EXPLODED`（`kind: 'exploder'`，和手榴彈同一套火光與爆炸聲）。全部走 `DAMAGE_REQUESTED` → Session → DamagePipeline；Session 只讓標了 `friendlyFire` 的殭屍範圍傷害打到別的殭屍。自己引爆不算玩家擊殺，引信期間被玩家打死算擊殺；爆炸打死的殭屍不算擊殺；被炸死的另一隻 Exploder 若引信正燒著也會跟著爆。每次池重生只可自爆一次；引信還沒點燃就被打死不會爆。數值是此版灰盒平衡，不實作參考文件的敵人屬性成長；預設混合出怪使用上方 G3 波次資料。

1. 從 `enemies/Enemy.js`、`enemies/Walker.js`、`enemies/Brain.js`、`test/Enemy.test.js` 開始，新增自己的 Enemy 子類。
2. constructor 接收 Factory 傳入的 dependencies，呼叫 `super(dependencies,{health,speed,brain})`。所有新生命狀態在 activate 重設；有自訂狀態時覆寫 activate 並先呼叫 super。
3. 自訂 Brain 的 `update(enemy,dt,ctx)`，或組合 Sequence／Selector／Condition／Action，明確回傳 STATUS。移動沿用 moveToward，攻擊沿用事件傷害，不直接操作玩家或 HUD 的具體類別。
4. 在組合入口呼叫 `factory.register('你的唯一類型', 你的類別)`，再由 WaveDirector 回傳相同 type。Factory 本身不用新增 switch；不要在 update 使用 new Enemy。
5. 範例由共用 PathFinder 的 radius／height 決定碰撞及灰盒大小；若要不同體型，要一起調整對應的尋路 clearance 與 hitVolume 契約，不能只放大 mesh。
6. 自己測試註冊、池回收、重新出生狀態、路徑可達與牆後攻擊。調整 WaveDirector 的難度／出怪表時，不改關卡 JSON 來掩蓋碰撞問題。

## 新增狀態

```mermaid
stateDiagram-v2
  [*] --> Lobby
  Lobby --> Playing: START_REQUESTED + simulation step
  Playing --> WaveBreak: all enemies cleared
  WaveBreak --> Playing: break deadline
  Playing --> GameOver: no player alive
  Playing --> Victory: session.win()
  WaveBreak --> Victory: session.win()
  GameOver --> Lobby: RESTART_REQUESTED / dispose old run + create new run
  Victory --> Lobby: RESTART_REQUESTED / dispose old run + create new run
```

### 過關條件（G6）

- 關卡檔可以寫 `"objective": { "type": "hold", "seconds": 180, "label": "GATE OPENS IN", "goal": "..." }`。`LevelData.objective` 只檢查 `type` 是字串、`seconds`（有寫的話）是正數，其餘設定原樣交給那個種類。
- `game/objectives/`：`Objective`（抽象；`cornerGoal` 是左上角那一行目標的字串鍵，由關卡 JSON 的 `objective.cornerGoal` 給、`Objectives.create` 統一設上，沒給就是 null；`goal` 開始畫面那一行、`status` 給 HUD 的 `{label, seconds}`、`update(dt, session)`）、`EndlessObjective`（永遠不贏，沒寫 objective 時用）、`HoldOutObjective`（倒數，波次中和波次之間都在跑，Lobby 不跑；時間到呼叫 `session.win()`）、`Objectives`（註冊表，`standard()` 註冊 `hold`）。
- Session 在 Playing／WaveBreak 每步先檢查全滅（全滅就是 GameOver，倒數停住、之後 `win()` 也不收），再跑 objective；objective 讓狀態變了就不再出怪或結束整備。
- 第二章的開鎖時間故事文件還沒訂，先訂 180 秒放在 `web/levels/ch2.json`，要調只改那一個數字。
- HUD：`PlayerStatus.goal`、`PlayerStatus.objective` 由 Session 的 objective 抄出；`ObjectiveWidget` 在狀態列下面顯示「GATE OPENS IN 2:35」，`LobbyScreen` 用 `goal` 當副標題。
- `HackObjective`（`hack`，繼承 `HoldOutObjective`，G45）：計時和勝利條件一樣，但 `status` 給 `{label, progress}`（0 到 1，沒有 `seconds`）。第二章用它：`ObjectiveBarWidget`（`ui/hud/`）在最上面畫破解進度條和百分比（`objective.hackGate`「破解大門門鎖」），不顯示倒數；`ObjectiveWidget` 遇到沒有 `seconds` 的狀態就保持隱藏，狀態列會往下讓位。線上的 `SnapshotWriter.objective()` 原樣送出 `status`，所以快照帶 `progress`。
- 新增一種過關條件：寫一個 `Objective` 子類，在 `Objectives.standard()` 加一行 `register`，在關卡檔寫 `objective.type`。
- `ReachObjective`（`reach`）：有 `marker` 時，站著（活著、沒倒地）的玩家走進那個 `objective` 標記的 `r` 就 `win()`。`BoardObjective`（`board`，繼承它）：走到不算，要在標記裡按 E。E 在 `PlayerCombat` 先送 `PICKUP_REQUESTED`、再送 `OBJECTIVE_REQUESTED`，Session 在可行動時轉給 `objective.request(playerId, session)`（`Objective` 預設什麼都不做）；線上是 `board` action。E 不是結算畫面的按鍵，不會和「重新開始」的 Enter 衝突；吉普車旁若剛好也有可撿的東西，同一下 E 也會撿起來。救援範圍內有倒地的隊友時，E 先救人、不上車（Session 在 `revives.targetFor` 有對象時不轉給 objective），救起來後再按一次才上車。
- `Objective.beacon`：要玩家走過去互動的標記 id（`BoardObjective` 才有）。有的話 `views/objectives/ObjectiveBeacon.js` 在 `outline` 指定的道具外面套一層放大 5%、只畫背面的藍色外殼，和地上武器一樣脈動；`ObjectivePrompt` 在本地玩家站進標記時顯示「按 E 上車」；旁邊有能救的倒地隊友時不顯示（E 先救人，`play/BoardingStand`：單機問 `session.revives.targetFor`，線上看快照的 `offer` 是不是救人）。只有 `play=1` 才建立。

### 高光外框 OutlineShell（`web/js/views/outline/`）

可以互動的東西（地上的武器／治療物／投擲物、彈藥箱、第一章吉普車、第三章燃料桶）都用同一個類別畫外框，不再有浮動光球。做法是反向外殼：複製一份模型、放大一點（預設 1.05 倍）、所有 mesh 換成同一個只畫背面的 `MeshBasicMaterial`，所以只有一圈邊露在真模型外面；單色、不受霧影響、不投影、不複製燈。

- `OutlineShell`（用到 Three，不能在 Node 測）：一個實例一份材質（一個顏色、一種脈動），可以有很多份複本，一起變化。`around(source)` 回傳放在同一個空間的複本（吉普車、彈藥箱用，呼叫端自己加進場景）；`on(source)` 把複本直接掛成 source 的子物件（武器模型、燃料桶用，source 移動、轉向、隱藏時外框跟著）。`setLit(false)` 讓外框變成 `restColor`、停止脈動（休息中的彈藥箱）。脈動靠每個 mesh 的 `onBeforeRender` 用 `clock` 更新，view 不用每幀呼叫。
- `OutlinePulse`（純邏輯，有測試）：`opacity(time, lit, phase)`，亮時在 `min`～`max` 之間呼吸，不亮時固定 `rest`。
- 外框會不會被牆擋由選項 `depthTest`／`renderOrder` 決定（預設被牆擋、`renderOrder` 0）。要讓某種東西穿牆就用 `XrayOutlineShell`（`OutlineShell` 子類，固定 `depthTest: false`、`renderOrder` 1000，最後才畫，G56）。不過關掉深度測試後整個放大的複本會蓋在模型上，看起來是一整塊實心色，所以會蓋住模型的穿牆外框改用 `RimXrayOutlineShell`（`XrayOutlineShell` 子類，G86）：先在 `renderOrder` 999 畫一份不寫顏色、不寫深度、也穿牆的原尺寸複本，只在 stencil 寫 1；外殼的 stencil 測試是「不等於 1」，所以只剩模型外面那一圈。`around`／`on` 回傳裝著遮罩和外殼的 `Group`，view 照舊顯示、隱藏、移除。外框寬度由 `RimScale`（純邏輯，有測試）依模型最大邊算成大約 8 cm（倍數夾在 1.02～1.25），大道具（發射台）不會變成一大片，小東西也看得到；呼叫端給 `scale` 就用固定倍數（權限卡的 3 倍）。stencil 要畫進有 stencil 的 render target：`PostFX` 的 `stencil` 選項，`App` 只在 `play=1`（且不是截圖）時打開，因為深度＋stencil 緩衝的深度位數比較多，會讓靜態畫面幾個 z-fighting 像素不同；沒有 stencil 時測試永遠通過，看起來就和一般 `XrayOutlineShell` 一樣。`standardOutlines.js` 的 `fuel` 和 `focus` 用 `RimXrayOutlineShell`，亮度在 0.3～0.55 之間呼吸（原本最高 1）；權限卡上方的細柱 `focusBeaconOutline` 底下沒有模型，維持整根半透明的 `XrayOutlineShell`，0.2～0.4。其他都是一般 `OutlineShell`（被牆和模型本身擋住，本來就只露一圈）。view 裡不用判斷種類，表裡的 `focus` 是一個工廠（收選項、不依過關條件種類），G60 的 `FocusOutlineViews` 對每個道具呼叫一次、可以帶自己的 `scale`：藍色（`FOCUS_COLOR`）穿牆，畫「下一步」的東西（權限卡、電梯門、樓梯、發射台）。被隊友背著的燃料桶，外框是桶子的子物件，跟著桶子走（也穿牆）；自己背著、進電梯或爆掉時桶子本身隱藏，外框一起不見。
- 各 view 的顏色／脈動寫在自己的資料裡：`WeaponPickupViews` 的 `OUTLINE_COLORS`（依道具的第一個池）、`AmmoCrateViews`、`ObjectiveBeacon`（藍）、`views/outline/standardOutlines.js`（依關卡 objective `type` 做一個 OutlineShell，由 `ObjectiveViews.standard(outlines)` 交給對應的 view，現在只有 `fuel`）。
- 隊友求救外框（G87）：隊友倒地或被撲擊者壓住時，`RemotePlayerViews` 在他身上畫一圈紅色穿牆外框（`ALERT_COLOR`），救起或脫困就消失；本機玩家自己不畫。要不要畫由 `TeammateAlert.needsHelp(record)`（純邏輯，有測試：`downed` 或 `pinned`）決定，單機 AI 的 `LocalSquad` 姿勢多帶 `pinned`，線上快照本來就有。英雄是 skinned mesh，放大的複本會被骨架抵消，所以用 `PushedRimOutlineShell`（`RimXrayOutlineShell` 子類，倍數固定 1，在頂點著色器沿法線往外推 3.5 cm；遮罩和外殼都開 `skinning`）。所有隊友共用一份材質，一起脈動（0.35～0.6）。線上倒地的隊友快照是 `alive: false`（`DownedHealth` 血量 0），原本整個身體被藏起來（G76），現在 `downed` 時照樣畫（躺著＋紅框）。
- 全部只在 `play=1` 才建立，沒有 `play=1` 的畫面不變。

### 章節串接（G37）

- `level/ChapterProgression`：照 `chapters.js` 的順序回答某個關卡所屬章節的下一章（最後一章和故事外的關卡是 null）。
- 單機：`level/ChapterAdvance`（`LocalMode` 建立）聽 `VICTORY`，有下一章就把 `CarryOverState`（血量、各格武器和子彈）存給下一章的第一關，然後在同一頁播下一章的過場（C6）：`ChapterAdvance` 呼叫注入的 `intermission.play(chapter)`（`play/ChapterIntermission`，`ChapterOpenings` 說有腳本才播，用 `playCutscene(chapter.opening)` 蓋在遊戲畫面上，長按空白鍵可跳過；沒有腳本就立刻回來、壞掉也不擋路），播完再 `ChapterLauncher.enter(chapter)`：發 `ChapterTicket`、直接載入下一章第一關（不經 `cutscene.html`）。播的時候 `LocalMode.canRestart` 是 false，Enter 不會把底下的局重開。**兩章之間不顯示結算畫面（G84）**：`LocalMode` 把 `ChapterAdvance.leadsOn` 經 `createGameplayRun` 的 `leadsOn` 交給 `SurvivalHud.standard` → `PlayerStatus`，勝利而且還有下一章時 `PlayerStatus.continues` 是 true：`VictoryScreen` 不出現、`StatusLine` 不寫「點擊重新開始」、`ui/hud/ContinueGuard`（不畫東西，只有 `blocksStart`）讓滑鼠放開後的「CLICK TO START」層不出現，贏了就直接播過場。最後一章（`finale` → `GameClearScreen`）和不屬於故事的關卡照舊停在結算畫面；線上的 `SnapshotStatus` 沒有 `continues`，行為不變。
- 章節和樓層開頭沒有開始畫面（G108，取代 G42 的 `ChapterTitleCard` 和選章後的「點一下開始」畫面）：不管是從選單選章、贏了上一章接著來、走樓梯換樓層，還是 `&start=1`，關卡都直接在畫面上，左上角有一行目標（`ui/hud/ObjectiveCornerWidget`）。第一局用 `play/RunStarts` 的 `ChapterStart`：它的畫面是 `ui/hud/QuietStart`（G111 取代原本畫面下方的「點一下畫面開始」：什麼字都不顯示、不擋點擊，只在 lobby 狀態用 `blocksStart` 讓「CLICK TO START」層不出現，並加上 `is-waiting` 讓 CSS 把頂端狀態列的「點一下開始」藏起來）。瀏覽器規定換頁後要有使用者動作才能鎖滑鼠，所以 `play/FirstInputTrigger` 聽第一次 keydown／mousedown（不算 Esc、單獨的修飾鍵、Ctrl／Alt／Meta 組合和按住的重複鍵）就 `player.requestLock()`，鎖到後走原本的 lock → `mode.start()`；被瀏覽器拒絕就在下一次按鍵再要，鎖到或已開始就自己拆掉。「重新開始」的 `RetryStart` 也是 `ChapterStart`，只是建好就先要一次滑鼠。
- 線上：`SessionRoomGame` 每步看到 `victory` 就呼叫 `nextChapter(room)`，用 `changeLevel(..., { freshFallen: true })` 換到下一章第一關；每個人都帶著身上的東西，站著的人保留自己的血量，倒地的人以被救起來的血量（`REVIVE_HEALTH` 40）抵達，槍和彈藥照倒下時的樣子（G120）。各瀏覽器因為房間的 `level` 變了自己重新載入。線上目前不播過場。
- 要在兩章之間播過場：把腳本放進 `web/assets/cutscenes/<名字>.json`，在 `chapters.js` 下一章的 `opening` 寫那個名字。第二章的是 `chapter2.json`（`docs/story/cutscenes/storyboard/ch2/` 的分鏡轉成 1600×900 webp，緩推加打字機字幕，字幕只重述劇本鏡頭標題，結尾章名卡）；從主選單選第二章仍走 `ChapterLauncher.launch` 的 `cutscene.html`。第三章的是 `chapter3.json`（C7a，分鏡 c3_01–c3_08，做法同上，章名卡「第三章　總部救人」）。
- Boss 登場過場（C7b）：`web/assets/cutscenes/boss.json`（`storyboard/ch4` 的 10 張圖 c4_01–c4_10，c4_02、c4_08 是 C7e 補的；結尾「最終戰」標題卡，沒有 `next`）已經有了，可用 `cutscene.html?name=boss` 單獨播；接進遊戲的方式見下面「頂樓的兩段過場（C7d）」。
- 結局過場 `web/assets/cutscenes/ending.json` 已經有了（過場 5，8 鏡加「完」卡，可用 `cutscene.html?name=ending` 看）；接進遊戲的方式見下面「頂樓的兩段過場（C7d）」。
- 頂樓的兩段過場（C7d）：
  - `BossObjective.summon` 在叫出 Boss 時發 `BOSS_APPEARED { id }`（只發一次，在登場秒數之前）。`game/story/StoryCue` 聽一個事件、播一個過場、只播一次；`CutsceneHold` 是「過場正在播」的計數旗標；`StoryCues` 把兩個 cue 組起來：`boss` 聽 `BOSS_APPEARED`，`ending` 聽 `VICTORY` 且 `objective.finale` 為真（第一、二章贏了不會播）。過場播放器（`playCutscene`）是注入的，所以整套能在 Node 用假播放器測。`play/LocalMode` 建立 `StoryCues.inPage`。
  - 播的時候：cue 在事件那一刻就同步 hold，並放開滑鼠（`exitPointerLock`）；`LocalMode.frame` 看到 hold 就不跑 session（Boss、波次、計時都停），`canRestart` 和暫停選單的離開項也關掉。播完或長按空白鍵跳過，hold 放開，畫面回到平常「滑鼠沒鎖」的暫停狀態（暫停選單，點一下回到遊戲，音樂也照暫停的規則回來），Boss 的登場秒數從這時才開始走。結局：`VICTORY` 一發就蓋上去，播完才看得到全破畫面。
  - 每段每次進頁面只播一次：cue 活在 `LocalMode` 裡，同一頁重開（除錯的 `restart()`、「回到主畫面」）不會再播 Boss 登場；整頁重新載入（換樓層回來、重新整理）才會重來。死後「重新開始」會回第一章（G106），再打到頂樓時是新的一頁，會再播。
  - 線上：不播。伺服器一出現 Boss 就開打，沒有可以拿來等過場的延遲，所以線上兩段都不播（和 C3b 換章不播一樣），`StoryCues` 只由單機的 `LocalMode` 建立。

### G5 頁內重開

- `GameOverState`、`VictoryState` 設定 `canRestart = true`；Lifecycle 只問這個 hook，不依名稱分派。`win()` 僅在玩家仍可行動的 Playing／WaveBreak 接受，不會自動判定過關，也不允許死後改成勝利。
- `GameSession.dispose()` 取消自己的全部 EventBus 訂閱、停止 StateMachine、釋放 Factory（含池裡的敵人 mesh／geometry／material）、清空 enemies／effects／pools 並將舊 `ctx.session` 清為 null。
- 組合層先取消結束事件，再釋放地上道具外觀、特效、彈藥箱、音效、MovementLock、PlayerCombat、第一人稱武器和 HUD。延後完成的武器載入會檢查舊 Context 是否仍有 Session，不會把舊 overlay／事件訂閱接回新局。
- 然後共用 `createGameplayRun` 建立新 Context、玩家（100 HP、滿彈無限備彈起始手槍＋球棒、其他格空）、新武器牌堆／地上物與 readyAt=0 的彈藥箱；time／wave／kills 都歸零。保留關卡與靜態場景，玩家回到原出生點，清除按鍵、跳躍和移動速度。道具位置沿用 marker，隨機內容重新發牌。
- 音效輸出 dispose 會中止尚未完成的 manifest／音檔 fetch，已開始的 decode 完成後也不再寫回舊音庫；第一人稱 WeaponRig 停止尚未完成的 equip 並釋放已建立／延後載入的 model 資源，避免快速重開時接回舊局。
- 重開回 Lobby，不自動鎖滑鼠；再點 CLICK TO START 才走既有 pointer-lock/start 流程。沒有 play=1 或使用 shot 時不安裝這些功能。

1. 從 `core/State.js`、`game/states/`、`test/GameSession.test.js` 開始，在 states/ 新增 State 子類，提供唯一 name。
2. enter／exit 只處理該狀態生命週期，update(dt,ctx) 委派給 Session 對應方法；不可在 enter／exit 內呼叫 changeState。
3. 決定哪些命令可用、是否移動、如何離開、是否處理死亡。在 Session.states 建立實例，將條件與轉換集中於 Session，避免 UI、敵人各自判斷勝負。
4. 用 `session.changeState(state)` 轉換以保留 STATE_CHANGED 通知，不從其他模組直接呼叫 machine.change。
5. 加上可進入、可離開、事件只發一次、禁用命令被拒絕的測試；如果增加事件，先在 events.js 定義常數再讓其他模組訂閱。

### B15 換樓層保留玩家狀態

- 換樓層（`level/installLevelFlow.js`）仍是重新載入頁面；載入前用 `app.mode.carryOver()` 取得 `game/CarryOverState`（`GameMode` 預設 `null`，只有 `LocalMode` 會帶，線上不換關），由 `level/CarryOverStore` 寫進 sessionStorage，記下要去的關卡名稱。
- `CarryOverState` 是純資料：血量、手上是哪一格、每一格的武器 id 和它自己的狀態。武器要帶什麼由武器決定：`Weapon.carryState()`／`restoreCarry(state)`（槍：`ammo`、`reserve`，起始手槍無限的備彈不寫；`CarriedItem`：`count`；`Chainsaw`：`battery`；其他近戰：沒有）。新武器有別的會用完的東西就覆寫這兩個方法。
- 下一頁 `installGameplay` 用 `CarryOverStore.take(關卡名)` 取一次（取完就刪，重開或之後重新整理都是新的開始），只交給第一個 `LocalMode` 的第一次 run：`createGameplayRun` 把狀態套到新玩家（起始手槍和球棒原地還原，其他用 `createWeaponCatalog()` 重建），開始畫面換成 `ui/hud/ContinueScreen`（「點一下繼續」，整個畫面都能點），點一下就重新鎖滑鼠並開始。
- 不帶的：計時效果（腎上腺素）、波次、擊殺數；新的一層從第一波開始。sessionStorage 不能用時只是不帶，不會出錯。

### G49 第三章收集燃料

- 規則在 `docs/story/chapter-3.md`；數值全部在 `game/fuel/FuelRules.js`（要送幾桶、場上幾桶、背著的速度倍數、撿得到的距離、爆炸傷害和半徑）。關卡檔只寫 `"objective": { "type": "fuel", "required": 10, "total": 20, "depot": "lift" }`：燃料桶是 `type: "fuel"` 的 marker，`depot` 是貨梯那個 marker 的 id（二樓沒有貨梯就不寫）。G101 之後 20 桶全部在一樓（`ch3`），二樓（`ch3_2f`）沒有燃料桶，只放權限卡和電梯。撿得到的距離只看 `FuelRules.barrelReach`（1.3 m，從玩家身體邊緣算，中心距離約 1.65 m）：`FuelField.fromLevel` 不讀燃料 marker 的 `r`（`LevelData` 會給每個 marker 補 `r`，那個數字只決定除錯圓圈大小）；貨梯仍用自己 marker 的 `r`（1.6）。
- `game/fuel/`：`FuelBarrel`（一桶；狀態 ground／carried／delivered／destroyed）、`FuelDepot`（貨梯旁的收貨點）、`FuelField`（這一層所有的桶子加收貨點，是一個 Interaction：`take` 背起或放進貨梯，`offerFor` 給 HUD 的提示，`update` 讓桶子跟著人並用 `effects.refresh('fuel-carry')` 放慢、拿著的人倒地（`downed`）或死掉就把桶子放在他倒下的位置（`FuelBarrel.setDown`，`FUEL_DROPPED { ownerId, barrelId, x, z }`，誰都可以再撿起來接著送），`shoot` 讓被子彈打中的那一桶爆炸）、`FuelProgress`（純資料：送達、作廢、誰背著哪一桶；`complete`、`failed`；`toJSON`／`fromJSON`）。
- `game/objectives/FuelObjective`（`Objectives.standard()` 註冊 `fuel`）擁有 `FuelField`：HUD 那一行送滿前是 `status.fuel.collect`，送滿後換成 `status.fuel.done`；`tally` 是 `{label, count, target}`；剩下的桶子不夠送滿就 `session.lose()`。送滿不會過關，下一步（權限卡、電梯）是 G48。
- 這次給 `Objective` 加的 hook（其他種類都有預設值，不用改）：`interactions`（交給 `PickupInteraction` 的 `extras`，排在武器和彈藥箱前面）、`tally`、`carriedBy(playerId)`（這個玩家現在為過關條件背著東西時回語系鍵，`FuelObjective` 背著桶子時回 `carry.fuel`，否則 `null`）、`begin(session)`、`dispose()`、`carryState()`／`restoreCarry(state, session)`、`takeDeparture()`（G48：這個過關條件要全隊換到另一層時回 `{ target }`，只交出一次，否則 `null`）。
- **燃料桶要被子彈打到才爆（G52）**：`game/fuel/FuelBarrelTargets` 把這一層的桶子登記進 `ctx.shotTargets`（`FuelObjective.begin` 登記、`dispose` 取消）。子彈（`HitscanFire`，所以步槍、散彈每顆彈丸、狙擊等都算）比較牆、殭屍、隊友與燃料桶的命中距離，最近的是燃料桶就引爆（`FuelField.shoot` → `explode`：爆炸傷害、`FUEL_DESTROYED`、`EXPLODED`）；牆擋住就打不到。地上的桶和背著的桶都算，判定盒在 `FuelRules`（`shotRadius`、`shotHeight`、`backLow`、`backHigh`）。**殭屍打到背桶的人不會爆。**隊友的子彈可以打爆你背上的桶，爆炸會傷到附近的人；背桶的人自己的子彈不會打到自己背上的桶。散彈的彈丸一桶只爆一次（桶爆了就不再是目標）。線上由伺服器跑同一個 session，`FuelMirror` 照快照顯示作廢的桶。
- **給後面的流程讀**：`session.objective.complete` 是「這一局送滿了沒」；換樓層或換頁之後讀 `FuelProgress.fromJSON(objective.carryState()).complete`（不是燃料的資料 `fromJSON` 回 `null`）。
- **燃料桶拿在手上（G92）**：背起來時 `FuelField` 把一個 `weapons/FuelCan`（`CarriedItem` 子類別，id `fuel_barrel`，第 8 格 `carry`，`locksHands`）放進那個人的 `LoadoutHolder` 並拿在手上：不能開槍、不能換武器、不能撿武器，第一人稱看到雙手抱著的桶子（`views/weapons/views/FuelCanView` + `itemModels.buildFuelBarrel`），右邊背包第 8 格是桶子圖示；仍然變慢（`carrySpeed`）。桶子送進貨梯、爆炸、或拿著的人倒地時，`FuelField` 用 `release('carry')` 拿掉它，手回到下一格武器。倒地時桶子留在倒下的地方（`FuelBarrel.setDown`；`displaced` 表示不在關卡原本的位置），其他人（或被救起來的自己）按 E 撿起來繼續送。換樓層時 `CarryOverState` 會記下第 8 格，但武器目錄做不出 `fuel_barrel` 所以略過，桶子照舊由 `FuelProgress` 帶過去、`restore` 再放回手上。真人以外的 AI 隊友不扛桶（見 AI 隊友小節），倒地放下的規則對每個拿著桶的人都一樣。
- 換樓層：單機是 `level/ObjectiveCarryStore`（sessionStorage，取一次就刪），`installLevelFlow` 存、`installGameplay` 取；線上是 `SessionRoomGame.changeLevel` 直接交給下一層的 session，全隊重來（`start()`）時清掉。背著桶子換樓層，桶子跟著過去（`visiting`）；背的人離開，桶子回原位。
- 畫面：`views/FuelBarrelViews` 不新增模型，直接移動、隱藏關卡裡原本的 `fuel_barrel` 道具（自己拿著的不畫，由第一人稱的 `FuelCanView` 畫；隊友拿著的畫在他身體前面；地上的畫在 `FuelBarrel.position`，所以倒地放下的桶畫在倒下的地方）；`play/ObjectiveViews` 依過關條件的種類註冊外觀。HUD 是 `ui/hud/TallyWidget`（「燃料 3 / 10」）和 `ui/hud/CarryWidget`（背著桶子時在上方中間多一行「背著燃料桶」加桶子圖示，背起時跳一下，送進貨梯、爆炸或桶子回原位就消失；判斷在 `ui/hud/logic/CarryNotice`；資料只從 `PlayerStatus.carrying` 來，單機由 `Objective.carriedBy` 填，線上由快照每個玩家的 `carrying` 欄位經 `SnapshotStatus` 填）。沒有 `play=1` 時這些都不安裝。
- 貨梯的穿牆標記（G59）：`game/fuel/LiftMarker`（純邏輯：貨梯 `depot` marker 上方 3.4 m；還沒送滿才顯示；離本地玩家幾公尺；本地玩家背著桶子時 `emphasis` 為 1）加上 `views/FuelLiftMarkerView`（字樣是「貨梯：把燃料桶送到這裡」加距離，字串在 i18n 的 `marker.fuel.lift`、`marker.distance`；送滿就消失）。G85 起它和隊友頭上的名字一樣是 `views/tags/NameTag`：同樣的深色底條和字型（`views/tags/TagLook`），只差在 `throughWalls`（`depthTest: false`、`renderOrder` 1000，隔牆也看得到）和大小策略。大小是 `views/tags/TagSize` 的 Strategy：隊友名字用 `WorldTagSize`（在世界裡固定 0.28 m 高），貨梯用 `ScreenTagSize.likeWorldAt(5)`（在螢幕上永遠和 5 m 外隊友名字一樣大）；兩者都不會變大或脈動。背著桶子時只把字變成金色。`play/ObjectiveMarkers` 依過關條件種類註冊，單機（`installGameplay`）和線上（`OnlineMode`，用 `FuelMirror` 跟著伺服器的桶子）都從這個註冊表建立。`ch3_roof` 沒有燃料條件，所以只有 `ch3` 有。沒有 `play=1` 時不建立。
- 貨梯的穿牆藍框（G91）：燃料還沒送滿時，貨梯本身和燃料桶一樣有穿牆的外框（G86 的 `RimXrayOutlineShell`，同樣 0.3～0.55 的亮度），只是顏色是 `FOCUS_COLOR` 藍；送滿就消失，之後交給 `FocusOutlineViews`（權限卡等）。關卡 objective 區塊寫 `"depotProp": "freight_elevator"`（收貨點的道具名，沒寫就沒有）。`game/fuel/DepotHighlight`（純邏輯，有測試：還沒送滿才顯示，和 `LiftMarker` 同一條規則、同一個 `readField`）加上 `views/objectives/DepotOutlineView`（不 import `three`，像 `FocusOutlineViews` 一樣用 `PropFactory` 另做一份道具再包外框），外框工廠是 `standardObjectiveOutlines().depot`。`play/ObjectiveViews` 在 `fuel` 和 `fuel_keycard` 都加上它；單機讀 objective 的 `field`，線上讀自己的 `FuelMirror`（`applySnapshot` 接快照的 `fuel`）。不改 `focusMarker()`（HUD 提示照舊）。
- 燃料桶可以放下（G107）：`game/fuel/FuelSetDown`（純邏輯，有測試）是一個 Interaction，背著桶子按 E 而且沒有別的可以用時，把桶子放在面前約 1 m（`FuelField.setDown`，同樣發 `FUEL_DROPPED`），誰都可以再撿；前面有牆、道具或超出關卡範圍就放在腳邊。它由 `Objective.lastInteractions`（預設空）交給 `PickupInteraction` 的 `lasts`，排在救人、貨梯、權限卡、電梯、地上武器和彈藥箱之後，所以在貨梯旁按 E 仍是放進貨梯。提示語系鍵 `prompt.fuel.setDown`。
- 還沒做：背著時沒有禁止衝刺（整體速度乘 0.55）、沒有專屬音效；`FUEL_LIFTED`／`FUEL_DELIVERED`／`FUEL_DESTROYED` 事件線上不轉送（狀態走快照）。

### G48 第三章權限卡和電梯

- 規則：權限卡放在 `ch3_2f` 東邊辦公室（x 6..16、z -12..8）南邊角落、翻倒的桌子後面的地上（G95：從辦公室門口看不到，也沒有光柱和放大的外框），marker `keycard_east_office`；HUD 最上面那一行在燃料送滿前是燃料那行加「燃料 n / 10」，送滿後變 `status.keycard.find`（找權限卡），拿到卡後變 `status.elevator.take`（搭電梯上頂樓），一樓和二樓都一樣。拿卡是全隊的旗標（單機、線上都是一個人拿全隊有），不放進任何人的背包。通往頂樓的樓梯永遠封死，只有電梯能上去，電梯要「燃料送滿」且「拿到權限卡」。線上由按 E 的那個人用既有的 `SessionRoomGame.changeLevel` 帶全隊上去。
- 決定：卡要燃料送滿後才拿得到（之前只顯示 `prompt.keycard.fuelFirst`）；電梯在二樓樓梯間 `elevator_core`，取代原本的 `to_ch3_roof` 出口；頂樓的 `to_ch3_2f` 也拿掉（樓梯毀了，下不去），到頂樓站在原本的玩家出生點；卡和電梯門的模型是 S12，找路靠 G60 的穿牆藍框和距離提示。
- 關卡檔：`ch3`、`ch3_2f` 的 `objective` 是 `"type": "fuel_keycard"`，`ch3_2f` 多一個 `"to": "ch3_roof"`（電梯去的那一層，樓層有電梯 marker 就必須寫）；marker 種類 `keycard`（一層最多一個）、`elevator`（一層最多一個，`r` 是按電梯的距離）。二樓的 `block_to_ch3_roof` 碰撞盒和 `ch3_barricade` 道具留著，沒有 `to_ch3_roof` 出口，`LevelFlow` 就不會把它當成可以搬開的障礙，變成一面牆。卡的 marker 不能放在桌子的碰撞盒裡（`ColliderFootprint` 測試會擋），所以放在桌子前緣外面。
- 一樓的路障要燃料送滿才能搬（G105）：`Objective.exitLock(exitId)` 回傳「這個出口的障礙現在為什麼不能搬」的語言 key，預設 `null`（都能搬）。`FuelKeycardObjective` 在貨梯還沒滿時對 `upstairs` 那個出口回 `prompt.clearWay.needFuel`（關卡檔可用 `upLockNote` 換一句）。`LevelFlow` 的 `lock` 選項每一步問一次：鎖著時按住 E 不累積進度，`update` 回 `{ exitId, progress: 0, note }`，提示顯示那句話、沒有進度條。單機由 `installLevelFlow` 接到 `app.game.objective`，線上由 `RoomLevelFlow` 接到 server 的 `session.objective`，`note` 跟著快照的 `flow` 送到瀏覽器（`OnlineMode.flowPrompt`）。場景檢視（沒有 `play=1`）沒有目標，照舊隨時能搬。
- `game/access/`（純邏輯）：`ReachSpot`（有距離的一個點，從玩家身體邊緣算）、`KeycardPickup`（卡，一個 Interaction）、`ElevatorCall`（電梯按鈕，一個 Interaction；鎖著時 `take` 回 `false`，E 交給後面的武器和彈藥）、`ElevatorLock`（有順序的需求清單，Strategy，`missing` 是第一個還沒滿足的語系鍵）、`AccessProgress`（純資料：有沒有卡、誰先拿；`toJSON`／`fromJSON`）。`game/objectives/FuelKeycardObjective` 繼承 `FuelObjective`（不覆寫 `begin`／`update`），把它們組起來，`interactions` 是燃料場、卡、電梯，`accessStatus` 是 `{ keycard, open }`。事件 `KEYCARD_TAKEN`、`ELEVATOR_CALLED`（只在本機，不轉送）；拿卡和電梯解鎖的字卡、音效見 G62。
- 換層：`takeDeparture()` 由共用迴圈輪詢，不看種類：單機 `play/LocalMode.frame` 呼叫 `level/travelTo`（原本 `installLevelFlow` 的換頁流程，出口和電梯共用）；線上 `SessionRoomGame.step` 設 `pendingLevel`，有人倒下時 `changeLevel` 拒絕，再按一次 E 重試。
- 跨樓層：卡的狀態放在燃料的 carry 裡，多一個 `access: { version: 1, keycard, by }`；`FuelProgress.fromJSON` 讀這份資料仍然有效（多的欄位忽略），所以上頂樓時 `objectiveCarry` 照舊。
- 畫面（S12）：`props/Ch3AccessProps`（PropSet `ch3_access`）畫 `ch3_keycard`（桌上的識別證和掛繩）和 `ch3_elevator_door`（電梯門、樓層顯示、讀卡機）。關卡蓋出來就是「卡在桌上、門關著、紅燈」，沒有 `play=1` 也看得到。道具把會動的零件列在 `userData.access`（`leaves`、`locked`、`open`），`views/objectives/AccessPropViews` 只照 `accessStatus` 去動它們：卡被拿走就不畫，電梯解鎖時燈換成藍色、門在 0.9 秒內滑開並露出車廂。它和 `AccessViews`（光點）讀同一個來源，在 `ObjectiveViews.standard()` 的 `fuel_keycard` 一起註冊。顏色在 `art/style/chapters/ch3.json` 的 `ch3Access`、`ch3Locked`、`ch3LiftCar`、`ch3LiftLamp`、`ch3LiftLeaf`、`ch3Card*`、`ch3Lanyard`。
- 畫面：`AccessViews`（沒人傳 `beacons` 的光點）已刪；只剩 `AccessPropViews`，它把線上快照的 `access` 交給 `AccessMirror`。藍色穿牆外框由 `FocusOutlineViews` 畫（見下面 G60／G61 小節；關卡 objective 區塊的 `focusProps` 表，一樓另有 `upstairs`）。燃料那一半（`fuel_keycard`）和 `fuel` 一樣拿 `standardObjectiveOutlines().fuel` 的外框，貨梯告示（`ObjectiveMarkers`）也一樣掛。`play/ObjectiveViewGroup` 把燃料桶和這個合成一個外觀。線上用 `net/AccessMirror` 接快照的 `access`。沒有 `play=1` 什麼都不裝，畫面不變。
- 測試：`test/Access*.test.js`、`ReachSpot`、`KeycardPickup`、`ElevatorCall`、`ElevatorLock`、`FuelKeycardObjective`、`Ch3Access`（真的關卡檔）、`KeycardRoomGame`（線上，含真的 `ch3_2f`）。手動：單機要跳過燃料時，在 `localhost` 的頁面 DevTools 跑 `sessionStorage.setItem('level-flow:objective', JSON.stringify({ level: 'ch3_2f', state: { type: 'fuel', version: 1, delivered: ['fuel_01', …, 'fuel_10'], destroyed: [], carried: {}, required: 10, total: 20 } }))`（`fuel_01` 到 `fuel_10` 照寫，讀一次就刪），再開 `?level=ch3_2f&play=1`。

### G38 最終 Boss

- 故事在 `docs/story/final-boss.md`。數字分兩處：Boss 自己的（血量、每多一人加幾成、兩階段的速度、第二階段從幾成血開始、冷卻倍數、體型 `scale`、每一招的傷害／距離／蓄力／收招／冷卻、召喚的數量和上限）全部在 `enemies/boss/BossRules.js` 的 `BOSS_RULES`（還有出現後的登場秒數 `entrance`）；戰鬥流程的（站多近叫出 Boss、第二階段小殭屍每次幾隻、間隔、同時最多幾隻、種類）在 `game/objectives/BossFightRules.js` 的 `BOSS_FIGHT_RULES`。關卡檔只寫 `"objective": { "type": "boss", "spawn": "boss", "trigger": "launch_pad" }`：`spawn` 是 Boss 爬上來的 marker、`trigger` 是叫出 Boss 的 marker（火箭發射台），`BOSS_FIGHT_RULES` 的鍵也可以寫在這裡覆寫。
- `enemies/boss/`：`Boss`（繼承 `Enemy`，`createSession` 註冊成 `boss`；`phase` 1／2、`muster(人數)` 依人數設血量（`healthShares` 依人數取比例：1 人 6600、2 人 13200、3 人以上 26400）、`maxHealth`、`telegraph`（正在蓄力那一招的警示，給畫面和快照的 `cast`）；走路和尋路用一般殭屍的柱體，子彈打的 `hitVolume`、`hitRadius`／`hitHeight`／`headHeight` 是 `scale` 倍）、`BossBrain`（招式進行中只讓那一招跑；沒有招式時追最近的站著的玩家，照清單順序開第一個 `canStart` 的招式，走到身體碰到玩家就停；身體碰到了但中間隔著牆或欄杆就繼續找路繞過去）、`BossMove`（抽象：蓄力 → 出手 → 收招 → 冷卻，第二階段冷卻乘 `cooldownScale`，傷害乘 `damageScale`，都走 `DAMAGE_REQUESTED`）、`SummonMove`（召喚屍潮，見下面）、`SwipeMove`（揮擊，沒有地上警示）、`SlamMove`（目標在 `slamTrigger` 內才蓄力，砸地打 `slamRadius` 內看得到的所有人）、`ChargeMove`（目標在 `chargeMinRange`～`chargeMaxRange` 且中間沒牆才蓄力，朝目標當時的位置直線衝過去，撞牆就停）、`SpitMove`（吐腐蝕液，見下面）。招式清單的順序：召喚、砸地、揮擊、衝刺、吐腐蝕液。
- **體型和難度（G96a／G96b／G96c）**：`scale` 8（約 14 m 高、身體半徑約 2.8 m；走路和尋路的柱體還是一般殭屍的）。跟著身體重調：砸地 `slamRadius` 7（從中心量到玩家身體邊緣，比身體邊緣多約 4 m）、`slamTrigger` 5、蓄力 1.2 秒（從貼著身體的地方走路也逃得出圈）；揮擊 `swipeReach` 2（從身體邊緣算）、蓄力 0.5 秒；衝刺的路線寬度還是身體（半寬 `hitRadius`），站在線上的玩家要往旁邊走約 3.2 m，所以蓄力拉長到 1.1 秒（走路 4.5 m/s 走得出去），距離 `chargeMinRange` 8～`chargeMaxRange` 22、衝過頭 `chargeOvershoot` 3。`pushScale`、`stunScale` 都是 0：打它不會退也不會停。冷卻變短（揮擊 1、砸地 4.5、衝刺 5.5 秒）、傷害變高（揮擊 40、砸地 50、衝刺 50）；走路第一階段 3.6 m/s（玩家走路的 0.8 倍）、第二階段 4.5 m/s（和玩家走路一樣快，只有衝刺 7 m/s 拉得開，體力用完就被追上）。
- **召喚屍潮（G96f）**：`SummonMove`（`kind: 'summon'`）。任何距離都能用；第一次在 Boss 登場結束、第一次能選招式之後 `summonOpening`（3 秒）。Boss 停下來吼 `summonWindup`（1.5 秒），之後來一批小殭屍：第一階段 `summonCount` 10 隻、第二階段 `phaseTwoSummonCount` 14 隻，其中 `summonRunnerShare`（0.3）是跑者、其餘是走屍；`summonNearShare` 的比例出現在它追的那個玩家周圍 `summonRingMin`～`summonRingMax`（5～8 m）的圈上（在範圍內、不在碰撞盒裡、離每個站著的玩家至少 3 m、不在 Boss 身體裡），找不到位置的和其餘的從關卡的殭屍出生區來。G104 起這個比例是 0：頂樓 `ch3_roof.json` 只有一個出生區 `roof_stairs`（樓梯間裡、樓梯口旁邊），所以召喚和第二階段補的殭屍全部從樓梯口走出來，不會憑空出現在玩家身邊或圍牆邊。冷卻 `summonCooldown` 20 秒（第二階段一樣乘 `cooldownScale`）。上限：場上除了 Boss 以外活著的敵人不超過 `summonCap`（24）隻，召喚只補到上限；場上滿了就不吼。蓄力時的警示：`{ kind: 'summon', x, z, toX, toZ, radius, progress }`，x/z 和 toX/toZ 都是 Boss 的位置，`radius` 是 `summonRadius`（8 m），也就是 Boss 周圍的一圈；它走和砸地、衝刺一樣的路（單機 `localEnemyRecords`、線上 `SnapshotWriter` 的 `cast`），`CastViews` 沒有註冊的 `kind` 就不畫。
- **吐腐蝕液（G96d）**：`SpitMove`（`kind: 'spit'`）。它追的玩家在 `spitMinRange`～`spitMaxRange`（9～26 m，中心到中心）而且中間沒牆才用；清單排在衝刺後面，所以通常是衝刺在冷卻時出。蓄力 `spitWindup`（0.9 秒）時記下目標**當時**站的位置，之後玩家怎麼走都不改；出手時從嘴（`headHeight`）吐出一團 `effects/AcidGlob`（繼承 `ThrownObject`，`kind: 'acid'`），算好拋物線 `spitFlight`（1.2 秒）後落在那一點，碰到牆或地面就破，留下一灘 `effects/AcidPool`（繼承 `Effect`，`kind: 'acidPool'`，半徑 `spitPoolRadius` 3 m，算到玩家身體邊緣）。池子持續 `spitPoolSeconds`（6 秒），每 0.5 秒對站在裡面的玩家（活著、沒倒地、腳的高度差 1.5 m 內）發 `DAMAGE_REQUESTED`（`kind: 'acid'`，`sourceId` 是 Boss，每秒 `spitDamagePerSecond` 12，乘 `damageScale`）；和燃燒瓶的火不同，它只燒玩家，不傷殭屍。收招 0.6 秒、冷卻 `spitCooldown` 7 秒。蓄力加飛行共 2.1 秒，走路就走得出 3 m 的圈。警示：`{ kind: 'spit', x, z, toX, toZ, radius, progress }`，x/z 是 Boss、toX/toZ 是落點、`radius` 是池子的半徑；`castDrawers.js` 的 `SpitCastDrawer` 在落點畫黃綠色的圈，越接近出手越滿越亮。畫面：`EffectViews.standard` 註冊 `acid`（黃綠色的一團）和 `acidPool`（黃綠色的地面加幾顆泡泡，會微微起伏）。單機和線上走同一條路：球和池子是 `ctx.effects`，線上由快照的 `effects` 送（池子帶 `radius`），`EffectMirror` 接住後交給同一個 `EffectViews`；警示走快照的 `cast`。
- **敵人叫出別的敵人（`ENEMY_SPAWN_REQUESTED`）**：招式只拿得到 `(boss, dt, ctx)`，拿不到 session，所以召喚和出手一樣用事件：`SummonMove` 發 `ENEMY_SPAWN_REQUESTED { type, x, y, z, sourceId, enemy: null }`，`GameSession.answerSpawn` 同步接住，只在 `playing` 時呼叫 `spawnEnemy`（照樣發 `ENEMY_SPAWNED`），把新的敵人寫回 `request.enemy`（拒絕時是 `null`）。單機和伺服器都是同一個 `GameSession`，所以兩邊一樣；這個事件不轉送給瀏覽器。找空位的邏輯在 `game/FreeSpots`（`fits`、`inSpawnArea`、`onRing`），`BossAdds.freePoint` 也用它。
- `game/objectives/`：`BossObjective`（`Objectives.standard()` 註冊 `boss`）一開始沒有 Boss；第一次有站著的玩家走進 `trigger` 標記的 `r`（頂樓用 `pad_deck`：發射台中心 (2, -18)、r 6.5，踩上台就算），就在 `spawn` 標記叫出 Boss 並 `muster` 全隊人數。HUD 那一行之前是 `status.boss.approach`，之後是 `status.boss.fight`；Boss 死了呼叫 `bossDown(session)` 這個 hook，預設是 `session.win()`（`boss` 型別不變）；第三章頂樓改用下面的 `boss_rescue`，Boss 死了不會直接全破。`BossAdds`：第二階段每 `addInterval` 秒從關卡的殭屍出生區補 `addsPerWave` 隻小殭屍，但只補到場上（除了 Boss 以外所有活著的敵人，Boss 召喚的也算）有 `maxAdds` 隻為止：召喚和第二階段的補怪數的是同一群，所以場上最多 `summonCap` 隻小殭屍加 Boss（25 隻）。Boss 死的時候還活著的小殭屍（召喚的和補的都一樣）留在場上，不會清掉；玩家要一邊打一邊陪老黃走到火箭。輸還是 Session 的事（全滅）。
- 這次給 `Objective` 加的 hook（其他種類都有預設值，不用改）：`gauge`（HUD 血條 `{label, value, max, phase}`，預設 `null`）、`ownsSpawning`（`true` 時 Session 不開波次、不跟 director 要殭屍，局面一直是 `playing`，預設 `false`）、`finale`（贏了這一關就是全破，預設 `false`）。`GameSession.spawnEnemy(type, spot)`：director 和過關條件都從這裡放殭屍並發 `ENEMY_SPAWNED`。
- HUD：`ui/hud/BossBarWidget`（上方中間的名字和血條，資料是 `PlayerStatus.gauge`，判斷在 `logic/GaugeMeter`）。`PlayerStatus.finale` 為 `true` 且 `victory` 時，`ui/hud/GameClearScreen`（繼承 `ResultScreen`，在 `SurvivalHud.compose` 註冊在 `VictoryScreen` 旁邊）顯示「全破」、結局一句和擊殺數（這關沒有波次，所以用 `result.killSummary`，不寫第幾波），`VictoryScreen.describe` 遇到 `finale` 就回 `null`。
- 血條的位置（`web/css/hud.css`，`test/HudLayout.test.js` 釘住）：單獨出現時在 `top: 1.5em`，狀態列往下讓到 4.8em；同時有倒數或擊殺計數（`.hud-objective`、`.hud-tally`）時，血條下移到 6.3em，狀態列再讓到 9.6em。版面都用 `:has()` 依「哪些元件沒 `hidden`」切換，新增上方中間的元件時要一起算進去。`HudLayout.test.js` 讀 CSS 時先把 CRLF 換成 LF，因為 Windows 的 checkout 是 CRLF，而樣式清單是跨行比對的。
- 線上：快照帶 `gauge`、`finale`，Boss 的殭屍紀錄 `type: 'boss'`，蓄力時多 `cast`（見 NETWORK.md）。頂樓是最後一章的最後一關，`SessionRoomGame.nextChapter` 找不到下一章，房間停在 `victory`；單機的 `ChapterAdvance` 一樣什麼都不做。從二樓帶上來的燃料進度 `BossObjective` 不讀也不改（`carryState()` 是 `null`，`restoreCarry` 沿用基底什麼都不做），換回二樓時照樣交回去。
- 畫面（只在 `play=1` 安裝）：`play/zombieMotion.js` 的外觀表 `boss` 一項：`scale` 直接取 `BOSS_RULES.scale`（畫的大小和子彈打的大小是同一個數字），`reach` 讓手臂從肩膀拉長；`play/EnemyViewSet` 依 `scale` 放大模型。地上的警示是 `views/casts/CastViews`：每筆殭屍紀錄的 `cast`（單機由 `play/localEnemyRecords` 從 `telegraph` 抄，線上來自快照）交給該 `kind` 註冊的畫法，`castDrawers.js` 的 `SlamCastDrawer`（慢慢填滿的圓）和 `ChargeCastDrawer`（衝刺路線的長條）。
- **屍體留在地上（G96e）**：外觀表 `boss` 一項有 `remains: true`。`EnemyViewSet` 對這種殭屍不會在屍體時間（`ZOMBIE_TIMING.corpse`）後把模型拿掉：Boss 倒下（往後倒、滑到 `topple` 的位置）之後就一直躺在那裡，老黃從它倒下的地方爬出來，直到這組畫面 `dispose`（關卡結束、換關、離開線上房間）。只動畫面，模擬裡 Boss 照樣從 `ctx.enemies` 移除、快照照樣不再列出它，所以單機和線上一樣。同一個 id 又以活著的紀錄出現（重新開始）時，舊屍體先拿掉再畫新的 Boss。
- **新增一招**：寫一個 `BossMove` 子類（建構時給 `kind`、`windup`、`recover`、`cooldown`，實作 `reaches` 和 `strike`，或出手要持續好幾步就覆寫 `act`；要地上警示就覆寫 `telegraph`），數字加進 `BOSS_RULES`，再在 `Boss` 建構子的 `moves` 清單加一項（清單順序就是優先順序）。`BossBrain` 不用改。
- **新增一種警示**：在 `castDrawers.js` 寫一個 `CastDrawer` 子類，在 `CastViews.standard` 加一行 `register('你的 kind', new 你的畫法(THREE))`；`kind` 要和那一招 `telegraph` 寫的一樣。
- 在真的頂樓上（`test/BossRoof.test.js`、`test/BossRoomGame.test.js`）：Boss 在 `boss` 標記（1, -1.5），發射台標記在（2, -11.6），相距約 10 m，在衝刺範圍內（觸發標記是 `pad_deck`）。Boss 出現後先有 `entrance`（2.5 秒，`BOSS_RULES`）的登場時間：`Boss.activate` 叫 `BossBrain.rest(時間)`，這段時間只面向最近的玩家，不走路、不出招、沒有警示（物件池重用時重來，`muster` 不影響）；之後第一招通常是衝刺，登場結束約 3 秒後第一次召喚；靠近後會砸地；玩家躲到火箭後面它也找得到路繞過去。
- A8 結局：頂樓的關卡檔改成 `"objective": { "type": "boss_rescue", "spawn": "boss", "trigger": "launch_pad", "launch": "launch_pad", "huang": "huang_launch" }`，並新增 marker `huang_launch`（2, -14.4，火箭南側，朝火箭 `yaw` 0）。`RescueObjective`（繼承 `BossObjective`，覆寫 `bossDown`）：Boss 打贏前和原本一樣；Boss 死的那一步，老黃在 Boss 倒下的 x/z 臉朝下趴著出現（`HUANG_RESCUED { x, z }`），趴 0.5 秒（右手舉一下）、再 2.0 秒站起來（`riseSeconds` 2.5），然後以 1.8 m/s 沿 `HuangRoute`（用 session 的 `PathFinder.findPath` 找路，再用 `lineFree` 拉直成幾段）走到 `huang_launch`、面向火箭等著。他不是 entity：沒有碰撞、不會受傷、殭屍不理他、玩家可以穿過。Boss 死前看不到老黃（也不在籠子裡，`hostage` 標記和 `cage` 不用）。`game/rescue/`：`Huang`（純狀態機 hidden → rising → walking → waiting，`status` 給畫面和快照）、`HuangRoute`、`LaunchCall`（繼承 `access/ReachSpot`，`ElevatorLock` 當條件清單）。發射點是 `launch_pad` 標記（`r` 2.5，從身體邊緣算）：Boss 死前什麼都不給（E 照常撿槍彈）；Boss 死後老黃到之前站在圈內看到 `prompt.launch.waitHuang`，按 E 沒反應；他到了之後出現 `prompt.launch.go`，任何一個站著的玩家按 E 就 `launch`（`ROCKET_LAUNCHED { ownerId }`），下一步 `session.win()`，單機是全破畫面、線上房間 `victory`。HUD 那一行：`status.boss.fight` → `status.rescue.escort`（Boss 死到老黃走到）→ `status.rescue.launch`。畫面：`net/HuangMirror`（線上接 `snapshot.huang`）、`views/objectives/HuangView`（平滑、向 `huangMotion` 要姿勢）、`play/huangMotion`（`HuangMotion` 繼承 `HeroMotion`，趴、起身、走路）、`play/HuangFigure`（唯一 import three 的檔案，只由 `installGameplay` 和 `OnlineMode` 引入，經 `ObjectiveViews` 的 `huang` part 傳入）。測試：`Huang`、`HuangRoute`、`LaunchCall`、`RescueObjective`、`RescueRoof`（真的頂樓）、`HuangMirror`、`RescueRoomGame`（線上）、`huangMotion`、`HuangView`。
- 還沒做：老黃被吞下、按指紋發射的**過場**（老黃現在直接在 Boss 倒下處出現）；（Boss 第二階段的字卡和音效是 G62；Boss 專屬的其他音效還沒有）；Boss 沒有專屬的受擊和招式動作（蓄力時只有地上的警示）；老黃站著等的地方沒有光圈；地上沒有標出發射台在哪裡（`launch_pad` 不是 `beacon`）。

### G62 第三章事件回饋

三個時刻各有一張字卡（中英文）和一個合成短音效，單機和線上都有：

| beat id | 怎麼偵測 | 字卡鍵 | zh-TW／en | 音效 |
|---|---|---|---|---|
| `keycard` | `access.keycard` 由 `false` 變 `true` | `card.keycard` | 拿到權限卡／GOT THE KEY CARD | `keycard_take` |
| `lift` | `access.open` 由 `false` 變 `true` | `card.liftOpen` | 電梯解鎖了／ELEVATOR UNLOCKED | `lift_unlock` |
| `bossPhase` | `gauge.phase` 變大（`1 → 2`） | `card.bossPhase` | 巨型殭屍暴怒了／IT'S ENRAGED | `boss_phase` |

- 資料路徑：單機 `PlayerStatus` ← 過關條件（`accessStatus`、`gauge`）；線上 `SnapshotStatus` ← 快照的 `access`／`gauge`。`StoryBeatWidget`（`SurvivalHud.compose` 加的，兩種模式都有）每個畫面把 `PlayerStatus` 交給 `BeatWatch`，升起的 beat 發 `ANNOUNCED`（`EventCard` 顯示）和 `STORY_BEAT`（`StoryBeatSounds` 播音效）。沒有新的伺服器事件，也沒改通訊協定。
- `BeatWatch` 四條規則：(1) 只在 `playing`／`wave-break` 看；(2) 第一次看到的值只當起點，不發（帶著卡進 2F、中途加入、頂樓沒有 `access` 都不會誤報）；(3) `null`／`undefined` 是「不知道」，保留上一個值；(4) 新值比舊值大才發，往下掉（重開）只更新值，下次再升會再發。同一個畫面升起的依註冊順序發：`keycard`、`lift`、`bossPhase`。
- 2F 的卡和電梯解鎖同一刻發生，兩張字卡由 `CardQueue` 排隊，兩個音效由 `StoryBeatSounds` 隔 0.6 秒。
- 新增一個時刻：`BeatWatch.standard()` 加一行 `register(new StoryBeat({...}))`、兩個語系加 `card.*`、`storyBeatCues.js` 加一行、`SynthSounds` 加配方。
- 不做：火箭發射到全破畫面之間、過場，留給 C7d。

### G60／G61 第三章指引

一個通用的 hook：`Objective.focusMarker()` 回傳全隊「現在」該去的 level marker（`{id, x, z, r}`）或 `null`，`focus` 是它的 id。狀態列的距離提示（`hintTarget`）和藍色外框都跟著它；線上由 snapshot 的 `focus` 帶（`FocusMirror`、`SnapshotStatus`）。

| 樓層 | 狀態 | `focus` | 外框 |
|---|---|---|---|
| 一樓 `ch3` | 燃料沒滿 | `null` | 無 |
| 一樓 | 燃料滿了（卡沒拿或已拿） | `to_ch3_2f`（`upstairs`；「上二樓找權限卡」／「上二樓搭電梯」） | 樓梯 `ch3_stairs` |
| 二樓 `ch3_2f` | 燃料沒滿 | `null` | 無 |
| 二樓 | 燃料滿了、卡沒拿 | `keycard_east_office` | 權限卡（原尺寸，G95 拿掉了 `scale: 3` 和光柱） |
| 二樓 | 卡拿了、還沒搭 | `elevator_core` | 電梯門 |
| 頂樓 | Boss 還沒出現 | `pad_deck` | 發射台 `launch_pad` |
| 頂樓 | 打 Boss | `null` | 無 |
| 頂樓 | Boss 死了、老黃在走 | `huang_launch` | 發射台 |
| 頂樓 | 老黃在等 | `launch_pad` | 發射台 |
| 頂樓 | 發射後 | `null` | 無 |

- 外框：`views/objectives/FocusOutlineViews`（不 import `three`）依關卡 objective 的 `focusProps: { markerId: { prop, scale? } }` 建立，用 `PropFactory` 另做一份道具副本再 `OutlineShell.around`（因為 `StaticBatcher` 已經把關卡自己的 mesh 合併掉了），只顯示 `source.focus` 對應的道具；每筆可選 `scale`（外框放大倍數）、`strength`（0..1，外框不透明度倍率，預設 1，同一個道具以第一筆為準，和 `scale` 一樣）、`beacon: true`（道具上方 0.3～2.6 m 的藍色穿牆細柱 `FocusBeaconMesh`，用 `focusBeaconOutline` 工廠畫（沒有就用 `focus`），跟著外框一起出現和消失；給又扁又小、遠看不到的權限卡用）；view 不判斷過關條件種類或關卡名。單機 `source` 是 objective，線上是 `net/FocusMirror`。
- 頂樓的觸發標記 `pad_deck`（type `boss_trigger`，中心 (2, -18)、r 6.5）蓋住整個發射台，`triggerReach` 仍是 0。它的中心在 `rocket` 碰撞盒裡，所以 `LevelData` 的「marker 不能在碰撞盒裡」檢查和除錯畫面的 unreachable 檢查（`level/findUnreachable.js`）都跳過 `boss_trigger`。
- 新增一個有指引的步驟：在過關條件裡實作 `focusMarker()`，再在關卡的 `focusProps` 加一筆（marker id → 道具名）。

## G51 AI 隊友

線上房間的 AI 座位，由 server 跑 G50 的大腦。單機見下一節（G70）。

- **AI 是座位，不是特例。** 組隊畫面房主按「新增 AI 隊友」，`Room.addBot()` 放一個 `bot: true` 的成員（`BotMember`），佔一個 `p1..p3`。`SessionRoomGame` 開始時用 `BotSquad.forRoom` 替每個 AI 座位建一個 `TeammateBrain` 加一個 `BotSeat`，每一步 `squad.update()` 先送 `input`／`action` 進 `SessionRoomGame.input()`／`action()`，所以速度、牆、體力、開槍倒回時間都和真人同一套檢查。不替 AI 組快照。`changeLevel` 把 squad 帶到新的一層，AI 不放進 `reloading`。大腦的身手是房主在組隊畫面選的 `room.botSkill`（G80，預設 `normal`，換樓層、下一章不變）。細節見 NETWORK.md 的「AI 隊友（G51）」。
- **大腦**（`web/js/bots/`，不碰 DOM、不 import three.js，可以直接用在單機）：`TeammateBrain extends PlayerBrain`，換掉 behaviours 和 reflexes 的清單。`TeamAwareness` 是它對隊友的認知（`SessionSeatView.mates()`：誰在哪、誰倒地、誰被壓、跟誰；倒地隊友 40 m 內一律知道，相當於語音喊救命）。
- **優先順序**：

| 順序 | behaviour | 條件 |
|---|---|---|
| 1 | `rescue`（`RescuePinnedBehaviour`） | 隊友被撲倒，20 m 內：打壓人的那一隻，站穩打；還看不到就往被壓的人走 |
| 2 | `revive`（`ReviveBehaviour`） | 有倒地隊友，沒在包紮，3 m 內沒有看得到的殭屍（已經開始救就不管殭屍）：走到 1.4 m 內、而且兩人胸口高（0.9 m）之間沒有東西擋（和遊戲的 `ReviveInteraction` 同一條線），才按住 `revive`；隔著拒馬或車子就繼續繞過去 |
| 3 | `heal` | G50 原本的 |
| 4 | `engage` | G50 原本的；推進的方向是 `FollowGoal` |
| 5 | `investigate` | G50 原本的（只聽到、沒看到的殭屍轉頭看最多 2.5 秒；卡在牆後一直不出現就不管它，同一隻要等聽不到或看到後才會再轉頭） |
| 6 | `loot`（`LeashedLootBehaviour`） | 只撿離跟隨對象 8 m 內的東西 |
| 7 | `follow`（`FollowBehaviour`） | 預設：走到跟隨對象背後 |

  Reflex：選武器、換彈、`ObjectiveHandsReflex`（最後）。沒有 `board`：AI 的座位是 `TeammateSeat`（`BotSeat` 子類），按 E 只送 `pickup`、不送 `board`，所以 AI 去撿吉普車圈裡的槍也不會上車過關（吉普車的 `BoardObjective` 沒有 `interactions`，`ObjectiveHandsReflex` 看不到它）。
- **`FollowGoal` 取代關卡目標。** 距離最近的站著的真人 > 6 m 開始跟、< 3.5 m 停（遲滯），目標點在他背後 2.5 m、側邊 ±1.2 m（兩個 AI 一左一右），每 0.5 秒或他移動超過 2 m 才重算；那個點在牆後（例如他背靠第二章的大門）就改成同一側的他前方 2.5 m，再不行是同一側的旁邊 2.4 m，都在牆後才是他本人的位置（以前直接用他本人的位置，兩個 AI 會走到同一點疊在一起）；> 10 m 而且體力允許才衝刺。因為每一關都是跟著真人走，ch2、ch3 不需要另外的 `LevelGoal`。擋在走路的真人前面（門口）就往旁邊讓；停下來時離另一位站著的 AI 不到 1.2 m（中心到中心，兩人從同一個方向走來、在 3.5 m 那一圈同一個地方停下）就各自往遠離對方的方向走開（`TeamAwareness.crowdingMate`）。
- **`ObjectiveHandsReflex`：AI 不完成關卡目標。** `PickupInteraction` 先問關卡目標的零件再問地上的槍，所以 AI 站在電梯旁邊按 E 撿槍會叫電梯。`SessionSeatView.objectiveOffered()` 用的是 server 上同一個 `offerFor`（和 HUD 的 E 提示同一個來源），為真時 reflex 把 `interact` 清掉。代價：放在電梯或燃料旁邊的槍 AI 拿不到。AI 也不破解、不背燃料、不拿卡、不搭電梯、不丟投擲物、不用腎上腺素。
- **人數規則**：AI 算進人數。`StreamSettings.maxAliveFor`、`AmbientHordeDirector`、`BossObjective.muster` 都數 `ctx.players`，所以加了 AI 殭屍和 Boss 血量也會多（實測見 SIM_PLAYTEST.md）。隊友傷害見 G113。引爆隊友附近的 Exploder 仍由 G71 的安全判定處理。
- **不在隊友旁邊引爆（G71，`BlastSafety`）。** 先看遊戲怎麼炸：`Exploder` 只有在引信點燃之後才會爆（貼身 `attack()` 點燃，0.7 秒後 `detonate`，爆炸傷害固定 40，半徑 `EXPLODER_SETTINGS.blastRadius` = 3，量到身體邊緣，`AreaDamage` 對站著的玩家生效，包括開槍的人）；**沒點燃就被打死不會爆**，點燃後被打死則當場引爆，位置和 0.7 秒後本來就會炸的地方一樣。所以規則是：沒點燃的永遠可以打（打死牠就是救人）；已點燃、而且爆炸會碰到任何隊友（真人或 AI、站著或倒地，死了不算）或自己的，就不開槍，因為子彈擋不住這次爆炸，只會拿掉隊友跑出去的那 0.7 秒。其他殭屍照打，`EngageBehaviour` 會挑下一隻最近的；只剩這一隻時 `engage` 不接手，往下走 `investigate`／`follow`。半徑讀敵人自己的 `blastRadius`（`Perception` 的 sighting 多帶 `type`、`fusing`、`blastRadius`；`SessionSeatView` 的隊友和自己多帶身體半徑），不複製數字。牆和高低差不算（保守，寧可不開槍）。掛法：`PlayerBrain.targetFilter`（預設 `null`，G50 的模擬玩家不變），`TeammateBrain` 設成 `BlastSafety`，`Awareness.target(time, range, accept)` 跳過被拒絕的。**燃料桶**：子彈打中真的會炸（`FuelBarrelTargets`／`FuelField.explode`，半徑 3、標稱傷害中心 40、邊緣 15，隊友倍率見 G113），但 `Perception` 只回報殭屍，AI 不會把桶當目標，第三章的目標也還是 `SurviveGoal`（AI 不扛桶）。
- **不打到燃料桶（G72，同一個 `BlastSafety`）。** 遊戲裡只有 `fuel` 標記的桶會炸（`FuelField.explode`，半徑 `FUEL_RULES.blastRadius` = 3，量到身體邊緣，平面距離）；第三章場景裡的「燒過的桶」只是模型加碰撞箱，不是 `ShotTargets`，不會炸，已經炸掉或送進電梯的桶（`spent`）也不算。背在人背上的桶會跟著那個人，子彈一樣打得到（高 0.62～1.4 m），命中優先順序依 G113 的距離判定。資料流：`ShotTargets.hazards()`（有 `hazards()` 的提供者，目前只有 `FuelBarrelTargets`，傳回 `BarrelHazard`：位置、`blastRadius`、`hit(origin, direction, range)` 就是真正開槍用的 `shotDistance`，不複製命中盒）→ `SessionSeatView.hazards()` → `TeammateBrain.perceive` 每次看周圍呼叫 `BlastSafety.refresh`，只留下爆炸會碰到自己或任何隊友（真人或 AI、站著或倒地）的桶，通常是空的，所以平常不花成本。規則有三條：（1）選目標時，從眼睛打向殭屍胸口（身高 0.6）那條線若在到殭屍之前先打中危險的桶，這隻不選（`targetFilter`），改打下一隻；（2）扣扳機前再用「現在的視角」（含瞄準誤差）檢查一次（`aimGuard`，`EngageBehaviour._canShoot`），打得到桶就不開槍；（3）看得到、在射程內的殭屍都被桶擋住時，`ClearLineBehaviour`（優先順序在 `engage` 之後）面向殭屍橫向走（垂直於它的方向，左右看 slot），1.5 秒還被擋就換邊，線一通 `engage` 就接手。不問牆（寧可多擋）；子彈散布不算（散彈每顆各自算，沒模擬）。注意：站在平地、平射胸口的線通常從矮的地面桶上面飛過去（桶高 0.95 m、眼睛 1.7 m、胸口 1.08 m），所以實際會被擋的是背在人背上的桶、或殭屍在斜坡／樓梯下方的情形。`PlayerBrain.targetFilter`／`aimGuard` 預設是 `null`，G50 的模擬玩家不讀桶。模擬器會數 `fuelBlasts`、`aiFuelBlasts`（`--out` 的 JSON 裡）。
- **測試**：`TeammateBehaviours.test.js`（純邏輯）、`BotSquad.test.js`、`TeammateRevive.test.js`（真的 `SessionRoomGame`）、`BotRoom.test.js`、`BotCommands.test.js`、`TeamRoomBots.test.js`。

### G70 單機 AI 隊友

單機（沒有 server）也能帶 0～2 個 AI 隊友，用 G51 同一個大腦、同一條訊息路徑。

- **座位。** AI 是單機 session 裡真的玩家（`p2`／`p3`，名字 `AI 1`／`AI 2`，手槍＋球棒開局），由 `LocalSquad.resize(count)` 放進去，**只有 lobby 能改**（主選單、開始畫面）；`players[0]` 一直是真人。數量存在 `Settings.aiTeammates`（預設 0，重新開始、換層、換章、下次開遊戲都記得）。0 個 AI 時不放座位、不建 `BotSquad`、不建隊友模型，跟以前一樣。
- **同一套規則。** `BotSquad`／`TeammateBrain`／`BotSeat` 照舊（`BotSquad` 搬到 `web/js/bots/`，`server/game/BotSquad.js` 留一行 re-export）；訊息經 `LocalSeatLink` 進 `RemoteController.accept`（速度、牆、腳下高度、體力）和 `ActionRegistry`（`FIRE_REQUESTED`、救人…）。這幾個類別搬到 `web/js/seat/`，server 和單機共用，`server/game/` 留 re-export；`web/js/` 不 import `server/`（`test/SeatModules.test.js` 鎖住）。AI 看的是現在的殭屍，所以開槍不倒回（`LocalSeatLink.PRESENT`）。
- **時間。** `LocalMode.frame` 沒鎖滑鼠就 return，AI 跟著停。`LocalSquad.step(dt)` 固定 30 Hz、每幀最多 2 步（卡頓時多的丟掉）；squad 自己的時鐘只在跑的步裡前進，暫停的時間不會變成移動額度。
- **`ctx.aim`。** 所有武器開火時讀共用的 `ctx.aim`。`squad.step` 在 `combat.update` **前面**，所以進入 `game.update` 時 `ctx.aim` 是真人的；AI 的槍在它自己的 `action` 裡同步打完。不要把順序換掉。
- **畫面。** `LocalTeammateViews` 把 `LocalSquad.poses()`（上一步和這一步之間內插）交給線上用的 `RemotePlayerViews`；沒選角色時 AI 照順序拿 B、C 兩位主角的外觀；選了角色（G73）就拿剩下的兩位。AI 一律給 `alive: true`，倒地就躺下。HUD 隊友列、救人提示、結算每人一欄讀 `ctx.players`，沒有改。
- **換層。** `TeamTravel.canLeave(players)`：有人倒地（包括 AI）就不能走出口、清路障或搭電梯（電梯的出發被丟掉），`SessionRoomGame.changeLevel` 用同一條。從出口走進新的一層時，`LocalMode.start()` 讓 AI 站到真人的位置（`LocalSquad.arriveAt`）。清掉路障時有 AI 的話 `invalidatePaths()`。
- **帶東西（G70b）。** 規則和線上一樣：換層時全隊都活著才能走，所以每個 AI 都帶（血量、每個欄位的武器和彈藥）；換章（贏了、`ChapterAdvance`）時全員都帶，倒地的人以 `REVIVE_HEALTH`（40）抵達、東西不變（G120；`TeamCarry.capture(players, { newChapter: true })`，`SessionRoomGame.changeLevel` 也用它）。換頁前 `travelTo` 把 `LocalMode.teammateCarry()`（`LocalSquad.carry`）存進 `TeammateCarryStore`（sessionStorage，只給那一關、讀一次就清掉）；贏了一章時 `PartyCarryStore` 把真人和 AI 的一起存。新的一局 `createGameplayRun` 在放好座位後 `LocalSquad.applyCarry`。壞掉的資料、沒有 storage、AI 數量不一樣都只是「那些 AI 是新的」。真人倒地時也走 `TeamCarry.chapterArrival`，以 `REVIVE_HEALTH` 抵達。`重新開始` 一律全新。
- 除錯：`__gameDebug.setTeammates(n)`（只在主選單有效）、`__gameDebug.squad()`（`ids`、`stats`、`poses`；`stats.maxMs` 是單一步最慢的毫秒數）。
- **測試**：`TeamCarry.test.js`、`TeammateCarryStore.test.js`（含 `PartyCarryStore`、`travelTo`、`ChapterAdvance`）、`LocalSquad.test.js`、`LocalSeatLink.test.js`、`TeamTravel.test.js`、`SeatPlayer.test.js`、`SoloSetup.test.js`、`SeatModules.test.js`。

### G73 單機選角

- **只是外觀。** 單人設定畫面多一排「你的角色」（三張縮小的 `HeroCard`，`SoloHeroPicker`），選的存在 `Settings.soloHero`（`'A'`／`'B'`／`'C'`，預設 `null` = 沒選）。角色不改開局武器、血量、速度，和線上一樣（`heroes.js` 的 weapon 只是介紹）。沒選的人和以前一個 bit 都不變：外觀照座位順序、HUD 沒有頭像、結算第一欄是「你」。卡片下面一顆「不選角色」（G81，和其他排一樣的切換按鈕，沒選時是被選的那顆）把 `soloHero` 設回 `null`，回到沒選的樣子。
- **誰拿誰。** `SoloHeroes.ai(chosen, index)`：AI 照 A→B→C 的順序拿真人沒選的兩位。`LocalSquad.setHero` 把 `hero` 寫在真人和每位 AI 的 `CombatPlayer` 上（和 `name` 一樣是給畫面讀的標籤，不影響規則；server 的玩家沒有這個欄位）；`PlayerStatus` 讀它（HUD 頭像、隊友列、結算「你 · B」）。
- **畫面。** `RemotePlayerViews.setRoster` 不會重建已經建好的模型，所以 `LocalTeammateViews` 看到 `LocalSquad.heroVersion` 變了就把 views 丟掉重建。只有 lobby 換（設定畫面只在 lobby 看得到；`installGameplay` 的 `onChange('soloHero')` 也只在 lobby 動作）；HUD 頭像要等開打後第一幀才畫。

### G74 單機 AI 隊友的控制

- **技術等級。** 單人設定畫面一排「AI 身手：新手／一般／高手」（`SkillPicker`，和「AI 隊友」那排共用 `SettingChoicePicker`），存在 `Settings.aiSkill`（預設 `normal`），`installGameplay` 當 `BotSquad` 的 `skill`；`LocalSquad.setSkill` 只在 lobby 重建大腦。線上的對應是 G80：房主在組隊畫面選，存在 server 的 `Room.botSkill`，不讀 `Settings.aiSkill`。改的是 `SkillProfile` 的全部數字，不改殭屍、不改 AI 的血量。
- **開始畫面。** `ContinueScreen` 的 summary 後面接 `SquadLine.suffix(status)`：有 AI 時「　·　帶 N 位 AI 隊友」，0 位時是空字串（和以前一字不差）。章節開頭不再有開始畫面（G108），所以章節名稱、目標那一行和「帶 N 位 AI 隊友」的字都拿掉了；人數在暫停選單看得到，G 鍵的說明在操作說明裡。「重新開始」而這一關沒有章節時仍用 `SoloLobbyScreen`（繼承 `LobbyScreen`，只在 summary／hint 後面加這兩段）。`LobbyScreen` 本身不改，因為那裡的隊友不一定是 AI。
- **遊戲中加減。** 暫停選單的「加入一位 AI 隊友」「請一位 AI 隊友離開」發 `SQUAD_JOIN_REQUESTED`／`SQUAD_LEAVE_REQUESTED`，`LocalMode` 擁有的 `SquadCommands` 照 `SquadChangeRule` 處理：只在 `playing`／`wave-break`、0～2 位、**沒有人倒地或被撲倒**時（所以不能靠「請走再叫新的」把倒地的 AI 治好），加上 `LocalMode` 自己的否決（換章過場、贏了正要離開）。成功就 `LocalSquad.join(near)`／`leave()`、把新的數量寫回 `Settings.aiTeammates`（下一層、重新開始、下次開遊戲照新的數量），並呼叫 `hud.updateGame(0, game)` 讀一次 HUD——單機暫停時 `LocalMode.frame` 不跑，不讀的話按鈕狀態會停在暫停前。新的 AI 滿血、手槍＋球棒，站在真人背後偏左／偏右／左／右 1.5 m 第一個走得通的地方（都不通就站在真人身上，開打後 `FollowGoal` 讓它走開）；請走的是最後一位，結算沒有它的欄；G81 起它身上別人拿得走的東西（手槍、球棒以外的每一格：槍、撿到的近戰、投擲物、治療物、腎上腺素）留在它站的地方變成地上的道具（`LeftBehind`，`game/`：`LoadoutHolder.release(slot)` 拿出來、`PickupField.place(weapon, position)` 放成新的 `WeaponPickup`，id `dropped-<n>`，兩樣以上排在 0.6 m 的小圈上、穿牆就放在原地；每樣發一次 `WEAPON_DROPPED { ownerId, pickupId, weaponId }`，`WeaponPickupViews` 收到就替沒見過的 pickup 建模型，和換武器留下的一樣按 E 撿，彈藥照舊），手槍和球棒跟著它走。線上隊友離開時照舊什麼都不留（server 不呼叫 `LeftBehind`）。G81 起兩種都不重建 `BotSquad`：加入用 `BotSquad.add(id)`（新座位拿沒人用的最小 slot，只替它建一顆腦），請走用 `BotSquad.remove(id)`，所以**留下來的那位 AI 保留原本的腦**（看過的殭屍、記得的物品），不用重新發現；沒有 AI 時第一位加入才建 `BotSquad`，最後一位離開就丟掉。線上不呼叫 `add`，`BotSquad` 的建構照舊（`test/BotSquadAdd.test.js` 鎖住）。有人倒地時兩顆按鈕停用，下面一行說明（`LocalPauseMenu.noteFor`）。
- **出口被倒地的 AI 擋住。** 單機有 AI 倒地時 `TeamTravel.canLeave` 為 false，出口和電梯都不動。`ReviveFirstPrompt`（`game/`）在「真人站在走得了的出口」或「剛被丟掉一次電梯出發（3 秒內）」，而且**唯一的原因是有 AI 倒地**（真人沒倒、手邊沒有可以救的人——那種情況有自己的「按住救人」提示）時，用 `PROMPT_CHANGED` 顯示「先救起倒地的隊友」。沒有 AI 時永遠不發事件。

- **指令：跟著我／守在這裡（G74b）。** 單機按 **G**（`SquadOrderKey`，滑鼠鎖住時；`SQUAD_ORDER_REQUESTED`）讓全部 AI 在「跟著我」和「守在這裡」之間切換，`SquadCommands` 呼叫 `LocalSquad.toggleOrder()`（沒有 AI、不在 `playing`／`wave-break` 時什麼都不做）。守點 = 按下那一刻每位 AI 自己站的地方（`SquadOrder.hold(spots)`）。守點時：站著不動、一前一後看（slot 0 看原本的方向、slot 1 反方向）；殭屍進射程照樣打，交戰中「往目標前進」也只會往守點靠（`OrderedGoal`）；不撿東西；離守點 `SquadOrder.LEASH` = 15 m 內的隊友倒地或被撲倒才會過去救，救完走回來，繩外的（包括真人）不管，也不會自動改回跟隨；加減 AI、換層、換章、重新開始都回到跟隨。指令不經過訊息：它是真人對自己 AI 的設定（`LocalSquad.order`，每個大腦的 `order`），AI 照樣只用 `input`／`action`。沒有 `order` 的大腦：`HoldPositionBehaviour.wants` 永遠 false、兩個 Leashed 子類別走 `super`；有 `order` 但在跟隨時也一樣，所以 `tools/sim` 的結果不變（改前改後 `--level ch1 --runs 5` 的輸出一字不差）。線上從 G79 起也有：任何真人按 G 送 `action {kind: "order"}`，server 的 `RoomSquadOrder` 切換房間的指令，快照的 AI 紀錄帶 `order`，HUD 一樣（見 NETWORK.md〈AI 隊友指令（G79）〉）。HUD：`PlayerStatus` 隊友紀錄多 `order`，`SquadOrderWidget`（`SquadOrderLine` 決定字）在畫面中下寫「AI 隊友：守在這裡（G 改回跟著我）」，改回跟隨時「AI 隊友：跟著我」顯示 2 秒；設定的「操作」頁多一列 G；有 AI 時開始畫面的按鍵說明多「／G AI 跟著我／守在這裡」。

### G81 單機 AI 指令：一位一位、去那裡、撿那個

- **按鍵（滑鼠鎖住時，只有單機）。** `SquadOrderKey.standard()` 建三個 `SquadOrderKey`，每個一個鍵、一個事件：**G** `SQUAD_ORDER_REQUESTED`（照舊）、**T** `SQUAD_ADDRESSEE_REQUESTED`（下一個指令給誰：全部 → AI 1 → AI 2 → 全部）、**V** `SQUAD_POINT_REQUESTED`（去準星指的地方／撿準星指的武器）。T、V 沒有別的地方用（`test/ControlsReference.test.js` 檢查），設定的「操作」頁多兩列。`SquadCommands` 收到後呼叫 `LocalSquad.cycleAddressee()`／`toggleOrder()`／`pointAt(aim)`；V 的 `aim` 由 `LocalMode` 給：先 `combat.updateAim()`（和開槍一樣從相機寫 `ctx.aim`）再讀 `ctx.aim`。
- **給誰（`LocalSquad.addressee`）。** `null` = 全部（每一局開始、加減 AI 後都回到全部），否則是一位 AI 的 slot。**選「全部」時 G 和以前一模一樣**：有任何 AI 在指令下就全部跟著我，否則每位守在自己站的地方；選了一位時 G 只切換那一位（跟著我 ↔ 守在它現在的位置）。
- **V。** `PointedTarget.find(aim, { collision, pickups, floorY })`（純邏輯）：視線在牆前經過地上武器 0.9 m 內 → 撿那個（最近的一把）；否則視線碰到地板的點（地板高度 = 真人腳下）→ 去那裡；看牆或平視就取牆前 0.6 m 的地面；看天空或超過 40 m 什麼都不做。撿：給選中的那位，選「全部」時給離武器最近、站著的 AI（`FetchOrder`）。去那裡：選中的那位站在那一點；選「全部」時兩位一左一右各 0.8 m（穿牆就站在那一點），面向真人看的方向（`GoToOrder`）。
- **指令物件（Strategy）。** `SquadOrder` 改成每個 slot 一個 `MateOrder`（`bots/orders/MateOrder.js`）：`FollowOrder`、`HoldOrder(spot)`、`GoToOrder(spot)`（繼承 `HoldOrder`，只是名字不同）、`FetchOrder(item)`。每個只回答三件事：`spot`（要守的點）、`anchor`（救人的 15 m 繩子量哪裡）、`item`（要撿的東西）。大腦只問 `SquadOrder.spotFor(slot)`／`itemFor(slot)`／`reaches(slot, point)`，不問種類。`hold(spots)`／`follow()` 照舊是全隊；`give(slot, order)`／`follow(slot)` 只對一位。`holding` = 有任何 AI 不是跟隨（給 G 用）。
- **大腦怎麼做。** 行為清單多一個 `FetchBehaviour`（名字 `fetch`），放在 `investigate` 和 `hold` 之間：只有被叫去撿東西的那位想做；走過去（8 m 外會衝刺），到了伸手範圍按一次 E（和 `LootBehaviour` 同一套，`ObjectiveHandsReflex` 照樣不讓它碰任務物件），然後自己把指令改回跟隨；20 秒還沒到就放棄、改回跟隨。去那裡 = 守那個點：`OrderedGoal` 走過去、`HoldPositionBehaviour`（現在只看「這位有沒有要守的點」）站著看，打殭屍、救 15 m 內的人照舊（`LeashedReviveBehaviour`／`LeashedRescueBehaviour` 也是看這一位有沒有點，所以另一位跟著我的 AI 不受繩子限制）。撿東西時不綁繩子。server 的大腦沒有 `order`，`FetchBehaviour` 永遠不想做；`tools/sim/run.mjs --level ch1 --runs 5`（也加 `--teammates 2`、ch3）改前改後輸出一字不差。
- **HUD。** `LocalSquad._tagOrders` 把每位 AI 的 `order`（`follow`／`hold`／`goto`／`fetch`）和 `addressed` 寫在 player 上（每一步都寫，因為撿完是大腦自己改的），`PlayerStatus` 隊友紀錄多 `addressed`。`SquadOrderLine`：全部守點 →「AI 隊友：守在這裡（G 改回跟著我）」、從有指令回到全部跟隨 →「AI 隊友：跟著我」2 秒（都和以前一樣）；指令不一樣、有人去某處或去撿、或 T 選了一位時，改成一位一位寫：「AI 隊友　AI 1：守在指定地點　▶AI 2：跟著我（T 換下令對象）」（▶ 是下一個指令的對象）。`SquadOrderWidget` 比整行字（`signature`）有沒有變才改 DOM。
- **做不到的。** 「撿那個」只認地上的武器／道具（`PickupField`）：彈藥箱（`AmmoCrateField`）和任務物件（油桶、鑰匙卡）不算，前者 AI 自己會在彈藥少時去拿，後者 G51 就規定 AI 不碰。按 E 是遊戲本來的 E：撿的是伸手範圍內**最近**的那一把，兩把疊在一起時不一定是指的那把。
- **測試**：`MateOrders.test.js`（指令、`PointedTarget`、`FetchBehaviour`）、`LocalSquad.test.js`（T、一位的 G、V 去那裡真的走到並守住、V 撿真的撿起來）、`SquadCommands.test.js`、`SquadOrderKey.test.js`、`SquadOrderLine.test.js`、`ControlsReference.test.js`。

## 新增 HUD 元件

1. 從 `ui/hud/HudWidget.js`、`ui/hud/HealthWidget.js`、`test/HudSurvivalHud.test.js` 開始，在 `ui/hud/` 新增自己的 `HudWidget` 子類，一個元件一個檔案。
2. constructor 呼叫 `super(doc, '名字')`，用 `this.part()` 建立節點。CSS class 會是 `hud-名字`，樣式加在 `web/css/hud.css` 自己的一段。
3. 「某一刻發生的事」（開槍、被打、波次開始）在 `bind(events, playerId)` 用 `this.listen()` 訂閱 `game/events.js` 的事件；「現在是多少」從 `sync(status)` 的 `PlayerStatus` 拿，數字有變才寫 DOM。需要新的數字就加在 `PlayerStatus`，不要在元件裡讀 Session 或實體。
4. 平常要淡下去的元件用 `this.attention.poke()`（有變化）和 `this.attention.pin(條件)`（有狀況時不淡）；短暫的 class 用 `this.flash(class, 秒數)`。判斷和計時寫成 `ui/hud/logic/` 裡不碰 DOM 的類別，並加測試。
5. 在 `SurvivalHud.standard()` 加一行 `.add(new 你的類別(doc))`。其他模組要顯示提示或字卡，不用匯入 HUD，發 `PROMPT_CHANGED`、`ANNOUNCED` 事件就好。
6. 顏色只用 `hud.css` 最上面那五個（琥珀色只給「選到的、有焦點的」），不加方框和面板；動畫只動 `transform` 和 `opacity`，並在 `prefers-reduced-motion` 那一段關掉。

G5 的 `LobbyScreen`、`GameOverScreen`、`VictoryScreen`（和 G38 的 `GameClearScreen`）都在 `SurvivalHud.standard()` 註冊。共用 `ScreenWidget` 處理節點／顯示和清理、`ResultScreen` 共用結果格式；各自的 `describe(status)` 與 `format(status)` 可在 Node 不建立 DOM 就測試。數字只經 `PlayerStatus`（含 kills／canRestart）傳入。全畫面遮罩仍使用同一組四種色彩、不畫結算面板；Lobby 的 onStartClick 注入鎖滑鼠 callback，結算按鈕只送重開命令，不讀寫 Session。

暫停畫面的額外按鈕與文字由注入 `PauseHud` 的 `PauseMenu` 決定：預設 `PauseMenu` 沒有額外按鈕，`LocalPauseMenu`（單人）有「加入一位 AI 隊友」「請一位 AI 隊友離開」（G74）「重新開始」「回到主畫面」，`OnlinePauseMenu`（線上）有「離開隊伍」，並把標題改成「選單（線上進行中）」、加一行「不會暫停」的說明。`PauseEntry.enabled(status)` 讓按鈕依 HUD 狀態停用（預設永遠可以按）、`PauseMenu.noteFor(status)` 讓說明那行跟著狀態變（預設就是固定的 `noteKey`），`PauseHud.sync` 每次都套用。每個按鈕是一個 `PauseEntry` 子類（`ui/hud/pause/`），只發事件：單人的兩顆發 `PAUSE_RESTART_REQUESTED`／`PAUSE_MENU_REQUESTED`，由 `LocalMode` 擁有的 `PauseExits`（`game/`，不依賴 DOM，沒有 `canRestart` 檢查）交給 `GameplayLifecycle.restart()`；線上的「離開隊伍」沿用 `MENU_REQUESTED`，由 `OnlineMode.leave()` 處理。設定的「操作」頁底下有 `ControlsSheet`（資料在 `ui/hud/logic/ControlsReference.js`）列出遊戲按鍵；`test/ControlsReference.test.js` 會讀 `PlayerController`／`PlayerCombat` 原始碼檢查列表有沒有跟著改。

## 效能與生命週期

- Enemy 是一隻一個 mesh、沒有新增動態燈／投影，沿用原有霧、遠平面與後製。灰盒使用既有 palette 顏色，不更動美術。
- 每個 Enemy 重用 position、hitVolume、路徑 Float64Array、移動結果及攻擊 ray；`CollisionWorld.move(..., result)` 支援 caller-owned 結果，PlayerController 也重用結果。
- `PathFinder.createRoute()` 在建立 pooled enemy 時配置 buffer，`findPathInto(...,route)` 在預配置 BFS queue／from 上運作，與展示用 `findPath()` 分開。BFS 不切障礙對角，針對固定 collider 網格；動態碰撞更新尚未支援。
- 玩法專用 finder 多留 0.002 m clearance，避免貼牆格點的浮點誤差讓敵人卡住；不改展示模式的網格結果。遠距路徑每 1.5 秒、近距每 0.75 秒才重算，移動仍按每幀 dt 更新。
- 這不是最終大量殭屍方案：24／40／64 隻、品質分級、自動降解析度、Worker flow field 還是 PERFORMANCE_PLAN 的後續工作，不在這次擴寫。
- DamageInfo、事件摘要、換波出怪等只在離散事件配置；不要新增每幀的 map/filter、new Vector3 或尋路陣列。HUD 每幀只比對數字，有變才寫 DOM，不重建節點。
- Session.dispose 取消訂閱並釋放 Factory；Factory.dispose 清理所有曾建立的 mesh／材質／幾何（包含已回池者）。頁內重開與離頁都經 GameplayLifecycle 清理完整每局資源，離頁才釋放共用 PlayerController。
- LevelData 以真正圓柱與 AABB 的最近點檢查出生點；移動仍沿用原本較保守的方柱碰撞。新驗證曾使 `mood.json` 的 `spawns.zombies[1]`（`woods_right`）警告與 `tree_56` 重疊，已把它往路邊移 0.5 m（B9）；現在所有關卡都沒有出生點警告。

## 驗證與除錯

```text
npm test
node tools/art/assets.mjs check
node tools/art/shots.mjs --level ch2 --format png --out <OS-temp>/ch2
node tools/art/shots.mjs --level test --format png --out <OS-temp>/test
node tools/art/compare.mjs <改前資料夾> <改後資料夾>
```

Windows 若 npm.ps1 被執行政策擋住，改用 `npm.cmd test`／`npm.cmd run serve`，不要改 PowerShell 政策。

加 `&debug=1` 才有 `window.__gameDebug`：`ready()` 等待本局武器載入，`start()` 在 debug 直接開始並推進零秒讓第一波出生；`snapshot()` 含 state／wave／kills／health／ammo／inventory／objective（剩餘秒數或 null）／enemies／sceneChildren／listeners；`aimAt(enemyId)`、`fire()`、`reload()`、`advance(seconds)` 沿用原功能。`kill()` 用 DamageInfo 對玩家送致死傷害並推進零秒進入 GameOver；`win()` 只呼叫 Session.win；`restart()` 可從任意狀態強制 dispose 並重建 Lobby，供壓力測試，正常 UI 仍只接受結算狀態。advance 每次至多 120 秒、內部切成最多 0.05 秒的模擬步；fire 仍走正常命中、遮擋、扣彈、冷卻及 Session 傷害流程。這不是公開遊戲 API，無 debug 參數不建立它。自動測試若用 advance，先停止一般 rAF，避免同時推進兩個時鐘。

G3 驗收：126 個 node:test 全過，包含每波數量／種類／間隔／上限、延伸波次、資料錯誤、Session 空場等待／逐波休息，以及重疊敵人分離、薄牆與命中盒同步。修改前後 ch2 共 8 組 shot PNG 的 SHA-256 全部相同（無 play=1）。以 npm run serve 啟動後，瀏覽器在 `?level=ch2&play=1&debug=1` 停止一般 rAF，再使用 start／advance／snapshot：模擬時間 0.05／1.24／1.25／2.45 秒，場上為 1／1／2／3 隻；再前進 10 秒仍為 3 隻、remaining 為 1，符合第一波 1.2 秒間隔與 3 隻上限。PNG 放 OS temp，不加入版本控制；驗收後關閉 server。


## G7 Downed and revive

- `CombatPlayer.downed` is set at zero HP by `DownedHealth` (a `Damageable` subclass). Players emit damage, not `ENTITY_DIED`, on incapacitation. Ordinary healing cannot revive. No bleed-out timer is enabled.
- `GameSession.revives` owns a DOM-free `ReviveInteraction`: defaults are 2 m range, 3 seconds held E, and 40 HP restored. Constructor options `radius`, `seconds`, and `health` tune these values. A `canReach(rescuer, downed)` option filters targets; `GameSession` passes `LineOfSight#clear` (a chest-height ray through `ctx.collision`), so a wall between the two blocks the prompt and cancels progress.
- `hold(playerId, holding)` supplies input; release, blur, pointer unlock, lost range, or a downed rescuer cancels progress. `targetFor`, `offerFor`, and `progressFor` expose the same priority to input, HUD, and level interactions. Rescue takes E before pickups/ammo and pauses obstacle clearing. Healing remains on mouse buttons.
- The existing `PlayerStatus.action/actionProgress` and `PromptWidget` draw rescue progress. Downed players cannot walk, shoot, reload, switch, or take items; enemy brains select the nearest standing player. Playing and WaveBreak enter GameOver only when no player has positive health.
- 被救的人也看得到進度（G93）：`ReviveInteraction.revivedBy(downed)` 回傳正在救他的人 `{ text, name, fraction }`（好幾個人同時救時取進度最多的），沒人救是 null。`PlayerStatus` 在自己不是救人者時用它填 `action`，`actionKey` 是 `action.revivedBy`（「（名字）正在救你」／`{name} IS REVIVING YOU`），`PromptWidget` 畫同一條進度條；救起或中斷就消失。線上 `SnapshotWriter` 本來就用 `PlayerStatus` 寫每位玩家的 `action`，`SnapshotStatus` 照抄，所以協定沒改。
- AI 隊友（G51）用同一個 `revive` action 救人（`ReviveBehaviour` 設 `BotCommand.revive`，`BotSeat` 只在值變了的時候送 `action {kind:'revive', holding}`），沒有另一套規則。真人全倒、AI 還站著時遊戲繼續（沒有人有正的血量才 GameOver，規則沒改）；AI 被打倒後就是全滅。
- With `?play=1&debug=1`, `__gameDebug.spawnTeammate()` creates a stationary fake teammate and returns its ID. `kill(id)` downs that player (omitting ID targets the local player); `holdRevive(holding, ownerId)` supplies rescue input; `moveTeammate(id, x, z)` changes position for cancellation checks. `snapshot().players` contains IDs, downed flags, and health. A fake teammate may rescue the local player through `holdRevive(true, mateId)`.

## G15 / G16b Team HUD

- `PlayerStatus.mates` reuses plain `{ id, name, health, maxHealth, down, healing }` records. `down` follows `player.downed`; `healing` means a carried item has the `healing` slot and positive stock, including unequipped items.
- DOM-free `TeamPresentation` owns badge text, the healing icon, and inventory capability checks. `TeamWidget` draws a CSS avatar, call sign, health bar, DOWN state and medical cross at bottom left. Rows are rebuilt only when roster IDs change.
- The existing `HealthWidget` / `HealthMeter` show local health at bottom right, red below 30%; ammo sits above it.
- Debug-only `__gameDebug.damagePlayer(id, amount)` and `giveBandage(id)` support teammate HUD checks, alongside `spawnTeammate()` and `kill(id)`.

## G66 結算畫面每人一欄

- 過關（`VictoryScreen`）、輸了（`GameOverScreen`）和全破（`GameClearScreen`）除了原本的標題和總擊殺，下面多一排欄位：每位玩家一欄，四列：**擊殺**（這個人打死的殭屍，和 `kills` 同一個算法，各欄加起來等於總數）、**救起隊友**（`PLAYER_REVIVED` 的 `ownerId` 次數）、**倒地**（`PLAYER_DOWNED` 次數）、**最常用武器**（`WEAPON_FIRED` 次數最多的武器：開槍、揮、丟都算一次，平手取先用的；一次都沒開過顯示「-」）。選「開火次數」而不是「擊殺數」，因為手榴彈、火焰的擊殺沒有武器，開火次數每次都有 `weaponId`。
- 純邏輯在 `game/stats/`：`PlayerStats`（一個人的計數器，`toJSON()` 是 `{id,kills,revives,downs,weapon,shots,hits,friendlyDamage,rescued}`，後四個是 G124 評級用的計數）和 `MatchStats`（事件匯流排的 Observer：聽 `KILL_RECORDED`、`PLAYER_REVIVED`、`PLAYER_DOWNED`、`WEAPON_FIRED`，`rows(ids)` 照座位順序回傳每人一筆，沒做事的人是 0）。`GameSession.stats` 是它，`GameSession.results` 是 `rows`，`dispose()` 時一起放掉。
- `PlayerStatus.results`：只在 `game-over`／`victory` 才有內容（其他時候是空陣列），每筆是 `{id,name,hero,you,kills,revives,downs,weapon,shots,hits,friendlyDamage,rescued}`，結算時（`game-over`／`victory`）再多 `grade, score`（G124）；單機 `name` 是空字串（畫面寫「你」），`hero` 是 `null`。`SnapshotStatus` 從快照的 `stats` 填 `id,kills,revives,downs,weapon,grade,score`（線上不送 `shots` 等計數），名字和英雄從房間名單來。
- 畫面：`ResultScreen` 在總擊殺和提示之間多一個 `hud-result-table`，文字由不碰 DOM 的 `ui/hud/logic/ResultColumns` 算（標題「名字 · 英雄」，多人時自己那欄加「（你）」；武器名稱查 `item.<id>`，查不到就顯示 id）；節點每人建一次、之後只改文字，人變少時多的欄隱藏。`describe()` 只在有 `results` 時才多一個 `players` 欄位，沒有就和以前一樣（舊 server 也一樣）。字串在 `result.col.*`（zh-TW 和 en）。樣式在 `hud.css` 的 `.hud-result-*`。
- 線上：server 的 `SnapshotWriter` 在 `state` 是 `game-over` 或 `victory` 時，每張快照多送 `stats: [{id,kills,revives,downs,weapon,grade,score}]`（`GameSession.results` 取這幾欄），其他時候沒有這個欄位；`protocol.js` 驗它的形狀。client 不自己算：房間裡每個人看到同一份。
- 換樓層、換章（G98）：數字算整場，從第一章一路累積到全破或中途輸掉。見下面「G98 結算統計整場累積」。

## G98 結算統計整場累積

- 每層、每章還是新的 `GameSession`，但換關時把到目前為止的數字交給下一關：`game/stats/RunTally`（純資料：全隊擊殺 `kills`，每人 `{id,kills,revives,downs,uses:[[武器id,次數]],shots,hits,friendlyDamage,rescued}`（G124 加後四個；舊紀錄沒有這幾欄，讀回來當 0，不會被丟掉）；`uses` 整份帶著，最常用武器才能跨關重算）。`MatchStats.carry(這關的 kills)` 做出它，下一關的 `MatchStats.seed(tally)` 接（只能 seed 一次），之後每個人從之前的數字繼續加。`GameSession.carryStats()`／`continueStats(tally)` 包這兩個，`GameSession.runKills` 是之前各關加這關的全隊擊殺。
- 畫面：`PlayerStatus.kills` 改讀 `runKills`（沒有就退回 `kills`），所以三個結算畫面的總擊殺和每人一欄（`GameSession.results`）都是整場的。`GameSession.kills` 本身還是只算這一關（波數和 `wave.cleared` 照舊）。
- 單機換樓層：`travelTo` 呼叫 `app.mode.runStats()`（`GameMode` 預設 `null`；`LocalMode` 回傳 `app.game.carryStats()`），用 `level/RunStatsStore` 寫進 sessionStorage（key `level-flow:run-stats`，和 `CarryOverStore` 一樣記下要去的關卡）。單機換章：`ChapterAdvance` 多一個 `runStats: {save(level)}`，`LocalMode` 給它存同一個 store；存失敗不會擋住換章。下一頁 `installGameplay` 用 `RunStatsStore.take(關卡名)` 取一次，只交給第一個 `LocalMode` 的第一次 run，`createGameplayRun` 在 AI 隊友就座後 `continueStats`。AI 隊友的 id（`p2`、`p3`…）每頁一樣，所以他們的數字也跟著帶。
- 線上：`SessionRoomGame.changeLevel`（換樓層、換章都走這裡）在新 session 建好後 `next.session.continueStats(this.session.carryStats())`；快照的 `kills` 送 `runKills`，`stats` 照舊送 `results`，所以已經是整場的。
- 重新開始：結算畫面的「重新開始」是新的一場，從第一章、從 0 算（G106，見 [MENU_FLOW.md](MENU_FLOW.md)「結算畫面的兩個選擇」）。單機重開時 `LocalMode` 不再把 tally 交給新的 run（和 `CarryOverState` 一樣只有第一次 run 拿得到），重新整理頁面時 store 已經取走了；線上重組（regroup）走 `SessionRoomGame.start`，新 session 不 seed。
- 測試：`RunTally.test.js`（跨兩關累積、沒 seed 從 0、JSON、`RunStatsStore`、`ChapterAdvance` 存檔），`SessionRoomGame.test.js`（線上換章後 `runKills`、`results` 和快照 `kills`）。
- 測試：`PlayerStats.test.js`、`MatchStats.test.js`、`StatEvents.test.js`（三個事件和 session 的 `results`）、`HudPlayerStatus.test.js`、`NetViewModel.test.js`（`SnapshotStatus`）、`SnapshotWriter.test.js`／`NetProtocol.test.js`（快照）、`ResultColumns.test.js`、`ResultTable.test.js`（三個畫面）。

## G124 結算評級

每位玩家在三個結算畫面（過關、輸了、全破）的欄位上方多一個 S／A／B／C／D 評級。`GameSession.results` 在 `state` 是 `game-over` 或 `victory` 時，用純函式 `game/stats/Grade.js` 的 `gradeTeam` 替每筆加上 `grade`、`score`（`victory` 算過關，包含 `GameClearScreen`；其他時候不加）。單機 `PlayerStatus.results` 原樣帶出；線上 `SnapshotWriter.stats` 只送 `id,kills,revives,downs,weapon,grade,score`，client 不自己算，`protocol.js` 的 `grade`、`score` 是選填（舊 server 一樣能解析）。畫面用 `ResultColumns` 的 `grade`／`gradeLabel`，`ResultScreen` 在名字下面放 `<span class="hud-grade hud-grade-s|a|b|c|d">`。總分 `score` = 五項加總四捨五入，夾在 0 到 100。

| 項目 | 滿分 | 算法 |
|---|---|---|
| 擊殺 | 30 | 30 × min(1, 擊殺 ÷ 公平份額)，公平份額 = max(1, 全隊擊殺 ÷ 隊伍人數)（含 AI） |
| 命中率 | 20 | 只算用子彈的槍；開槍不到 10 次給 12；否則 20 × clamp((命中 ÷ 開槍 − 0.15) ÷ 0.45, 0, 1) |
| 存活 | 25 | max(0, 25 − 8 × 倒地次數) |
| 團隊 | 15 | 隊友被救起 N 次（N>0）時 15 × min(1, 救人 ÷ ceil(N ÷ (人數−1)))，否則 15；每誤傷隊友 20 點扣 1 分，最多扣 15，不低於 0 |
| 結果 | 10 | 過關／全破 10，失敗 0 |

- 門檻：S ≥ 90、A ≥ 75、B ≥ 60、C ≥ 45、其他 D。
- 計數（`MatchStats`）：開槍（`shots`）只算 `WEAPON_FIRED` 的 `ammo` 是數字的武器，也就是用子彈的槍；近戰（刀、球棒、電鋸）和手持道具（手榴彈、燃燒瓶、繃帶、腎上腺素、油桶）的 `ammo` 是 `null`，只算使用次數。扣一次扳機算一槍，不管幾顆彈丸或穿透幾隻。命中（`hits`）是這一槍打到殭屍：`hit` 不是 `null`，且（`hit.hits ?? [hit]`）裡有一筆 `hitPart` 不是 `'object'`（油桶）、`targetId` 也不是玩家（隊友）。誤傷（`friendlyDamage`）來自 `ENTITY_DAMAGED`：受傷的是玩家、來源是另一位玩家，加上實際扣掉的血量（已含誤傷減半），自己傷自己和殭屍傷害不算。被救起（`rescued`）是 `PLAYER_REVIVED` 的 `targetId`。
- 常數都在 `game/stats/Grade.js` 的 `GRADE`。
- 測試：`Grade.test.js`、`PlayerStats.test.js`、`MatchStats.test.js`、`RunTally.test.js`、`StatEvents.test.js`、`SnapshotWriter.test.js`、`NetProtocol.test.js`、`NetViewModel.test.js`、`SessionRoomGame.test.js`、`ResultColumns.test.js`、`ResultTable.test.js`。

## G21 Adrenaline / timed stat effects

- `Adrenaline extends CarriedItem`: inventory slot 7 (`booster`), maximum one. Primary use consumes it instantly. `registerHealingItems(catalog)` registers bandage and adrenaline in the independent `healing` ItemDeck; healing markers deal both before repeating. Weapons and throwables never draw these items.
- Each `CombatPlayer` owns DOM-free `TimedEffects`. `refresh(key, seconds, modifiers, time)` replaces the same key, `multiplier(stat, time)` composes active multipliers, and `elapsed(stat, from, to)` integrates rates across start/expiry boundaries. Weapons and movement query generic stats, without item-type checks.
- Adrenaline lasts exactly 10 simulation seconds: `reloadRate: 2`, `movementSpeed: 1.3`. Reuse refreshes to ten seconds from the latest use; it never stacks or adds remaining time. Pause follows the session clock.
- Reload work is accelerated even if already underway, for all held guns including holstered reloads. Each update integrates elapsed reload work; crossing expiry spends only the covered portion at double rate. Refresh settles existing reload work before replacing the interval. The nominal weapon reload configuration remains unchanged.
- `CombatPlayer.syncStats(time)` supplies the controller multiplier for both walking and sprinting. Expired entries are pruned after weapon updates; downing clears effects immediately, and player disposal resets the shared controller on restart/level teardown. Reviving does not restore buffs. No timers or extra event listeners are installed.
- The existing inventory widget shows the injector icon and one-item count, and the ordinary item view shows an injector. No separate buff HUD is introduced.
- Debug-only `__gameDebug.giveAdrenaline()` equips one injector; `fire()` uses it. `snapshot()` exposes `speedMultiplier`, `reloadRate`, and the current weapon's `reloadEndsAt` for smoke checks.

## G65 撲擊者（Pouncer）

原創的特殊殭屍：瘦、駝背、手臂長到膝蓋，會和玩家保持距離，蹲下一下，然後直線撲過來把人壓在地上。被壓住的人（G123）視角和倒地一樣躺在地上臉朝天，手上的槍和近戰照用（開火、換彈、開鏡、換武器都可以，準心往畫面上看到的方向），但不能走、不能跳、不能撿東西、不能救人、不能互動，也不能用投擲物和治療物（`CarriedItem`）；可以對著撲擊者開槍把它打下來，或要隊友把它打死或打下來；一個人玩時自己也會在幾秒後掙脫，不會卡死。

- 類別：`enemies/Pouncer.js`（`extends Enemy`，生命 45、速度 4.6，比衝刺慢，所以甩得掉），腦是 `enemies/pouncer/PouncerBrain.js`（`extends Brain`，選最近的站著的玩家，已被別隻壓住的不選），攻擊是 `PouncerState` 的五個子類（`enemies/pouncer/`）。所有數字都在 `pouncerSettings.js`（凍結物件），不寫死在類別裡。
- 階段：`StalkState` 太遠就走近、太近（< 6 m）就退開、在 6～14 m 且視線無遮擋（`LineOfSight`）且冷卻完就蹲；被逼到牆角退不了時，距離 ≥ 2 m 也會撲。`CrouchState` 蹲 0.8 秒（預警；期間被打到會被打斷，回到 `stalk` 並多等 2 秒，玩家走出 15 m 或躲到牆後也取消）。蹲完朝**當下**玩家的位置鎖定直線，`LeapState` 以 13 m/s 飛過去（弧高 1.1 m 只是畫面，判定一直在地面），碰到第一個站著的玩家（身體半徑加 0.4 m 內、高低差在 `AttackReach` 內）就壓住；撞牆或飛到線的盡頭就是撲空，進 `RecoverState`（1.4 秒，打它的空檔），之後再等 4 秒才會蹲下一次。玩家側身一步就能閃開。
- 壓住：`PinState`。它落在玩家身後 0.6 m，每 0.5 秒抓一次（`DAMAGE_REQUESTED`，`kind: 'melee'`，傷害是 `attackDamage` 4，所以每秒 8，會被 `Difficulty.damage` 倍率影響）。三種方式放開：隊友把它打死（`PinnedState.over` 看到壞掉的 holder 就放人）；它在壓住期間累積受到 20 點傷害（`shakeOffDamage`，被打下來，不是死）；被壓住的人 4 秒後自己掙脫（`escapeSeconds`）。倒地時 `DownedHealth` 呼叫 `clearEffects()`，壓住也一併清掉。放開時撲擊者被甩到 1.5 m 外進 `recover`，玩家有 1.5 秒不會被再次壓住（`graceSeconds`）。
- 玩家這邊：`player/PinnedState.js` 掛在 `CombatPlayer.pin`，有 `holder`、`over(time)`、`progress(time)`；`pinBy(holder, time, seconds, grace)` 和 `releasePin(time)` 是進出口。`GameSession` 把「能不能動手」分三層：`canAct(player)`（碰世界：撿東西、救人、過關互動、指令；被壓住為假）⊂ `canUseWeapon(player, weapon)`（開火、換彈、副鍵／開鏡、近戰出手；被壓住時只有 `usableWhilePinned` 為真的武器可以，`Weapon` 預設真、`CarriedItem` 覆寫為假，不判斷 id）⊂ `canHandleWeapons(player)`（換武器、輪替；被壓住照樣可以）。`isRooted` 也包含 `pinned`，所以 server 的 `RemoteController` 不會移動被壓住的玩家，單機的 `MovementLock` 也一樣。`ReviveInteraction.targetFor` 不讓被壓住的人救人。`CombatPlayer.eyeHeight` 倒地或被壓住時是 `PLAYER_BODY.lyingEyeHeight`（0.3 m），否則 1.7 m，server 的 `AimedAction` 用它當開火起點。
- HUD：`PlayerStatus.pinned`（線上是 `SnapshotStatus.pinned`），`HealthWidget` 在血量上方多一行（`health.pinned`：「被撲倒了！隊友快救你」／`PINNED - TEAMMATES HELP`，倒地時換成倒地那行）。
- 網路：同一份 `Pouncer` 在 server 的 Session 跑。快照的玩家只在被壓住時多 `pinned: true`；殭屍只在非走路時多 `pose`（`crouch`、`leap`、`pin`、`recover`）和在空中時多 `lift`（公尺），`protocol.js` 各檢查型別。`NetworkedSession.canAct` 在 `pinned` 時為假，所以線上的 `ActionForwarder` 根本不送開火。`EntityStandIns.standard()` 登記了 `pouncer`，音效和血條照常抓得到。
- 畫面：身體在 `play/bodies/pouncerBody.js`（程序產生，沒有 GLB），外觀數字在 `zombieMotion.js` 的 `pouncer` 項；`zombieStance('crouch'|'leap'|'pin'|'recover')` 是姿勢表，`ZombieMeshes` 的 `ZombieView` 依記錄的 `pose` 以 `blendStance` 慢慢變過去，抓的時候的揮爪（`attackAt`）疊在上面。`EnemyViewSet` 讀 `record.pose` 和 `record.lift`，單機的 `localEnemyRecord` 也帶這兩欄。
- 出怪：`WaveTable.js` 的 `SPAWN_TYPES`（`ENEMY_TYPES` 加 `pouncer`）是加權出怪（`horde`、`stream`、`ambush` 的 `types`）可以寫的種類；波次表（第幾波各幾隻）仍用 `ENEMY_TYPES`，沒有撲擊者。第一章 `horde.types` 3（約 2.9%，`ramp` 最前面兩個點設 0，開頭一段路不會出現）和 `bend` 組 4（約 4%）；第二章 `stream.types` 4（約 3.8%）；第三章（兩層樓和頂樓 Boss 戰）沒有。
- 除錯：`?play=1&debug=1` 時 `__gameDebug.spawnEnemy(type, x, z)` 在指定位置放一隻（回傳 id），`snapshot().enemies` 多了 `type` 和 `pose`，`snapshot().pinned` 是本機玩家有沒有被壓住。
- 測試：`PinnedState.test.js`、`PinnedInput.test.js`、`PouncerStates.test.js`（預警時間、撲的時間、命中與撲空）、`PouncerPin.test.js`（持續傷害、被打死或打下來、4 秒自己掙脫、倒地放開）、`PouncerFactory.test.js`、`PinnedHud.test.js`（HUD、快照、client 不能開火）、`PouncerBody.test.js`、`PouncerLevels.test.js`、`PouncerSession.test.js`（用 `createSession` 的真 Session 跑一次）。
- AI 隊友（G51）會優先打壓住隊友的那一隻（`RescuePinnedBehaviour`，不管旁邊有沒有更近的殭屍），站穩打到它死或被打下來。
- 隊友被壓（G67）：其他人的畫面也要知道誰被撲倒了。`PlayerStatus.mates`／`SnapshotStatus.mates` 的每筆多一個 `pinned`（單機讀 `player.pinned`，線上讀快照玩家的 `pinned`），`status.pinnedMates` 是「被壓住且還沒倒地的隊友」的顯示名字（同一個 `mate.name`，和隊友面板一樣），由不碰 DOM 的 `ui/hud/logic/PinnedTeammates.names(mates, out)` 算，`out` 重用不配置新陣列；本機玩家不在 `mates` 裡，所以看不到自己的名字，自己那行 `health.pinned` 不變。`ui/hud/PinnedAlertWidget.js`（`HudWidget` 子類，`SurvivalHud.standard()` 在 `TeamWidget` 後面註冊）每個被壓的隊友畫一行：`health.pinnedMate`（zh-TW「{name}被撲倒了！快支援他」、en `{name} IS PINNED - HELP THEM`），好幾人就一人一行往下疊，脫困或倒地（改由隊友面板的 DOWN 接手）就消失；名單沒變就不寫 DOM。位置在畫面上中、事件字卡下面（`top: 31%`，置中，`hud.css` 的 `.hud-pinned-alert`）。單機沒有真隊友，`pinnedMates` 永遠是空陣列，widget 隱藏，但單機和線上走同一條路。測試：`PinnedTeammates.test.js`、`PinnedTeammateStatus.test.js`（單機和快照）、`PinnedAlertWidget.test.js`（兩種語言、疊行、整個 HUD）、`HudLayout.test.js`。

## 殭屍的打擊感（G31）

- **擊退在共用的模擬裡算**：`HitReactionSystem` 在 `GameSession` 裡，單機和 server 是同一份程式。打到還活著的殭屍時，依 `DamageInfo.weaponId` 查 `HitReactions`，叫殭屍的 `Stagger`（組合在 `Enemy` 上）記下「停多久、往攻擊者反方向推多遠」。`Enemy.update` 在 `stagger.active` 時不跑 Brain（不走路、不抓人），改成 `reel()` 用 `collision.move` 慢慢滑開，所以牆擋得住。位置照原本的快照送出去，**線上不用加任何欄位，單機和線上不會分歧**。
- `DamageInfo.weaponId`：`Weapon.fire` 把自己的 id 傳給 fire-mode，由它填進傷害；`EventRelay`／`NetEventTranslator` 的 `entity.damaged` 多帶這個欄位（`null` 代表不是武器，像殭屍爪、火、爆炸）。
- `Enemy` 的 `pushScale`、`stunScale`：Tank 是 0.1 和 0.35（幾乎不動），Runner 推得比較遠。新殭屍只要在自己的 stats 裡填。
- 數值（`HitReactions.standard()`）：katana 推約一步（1 m）、停 0.26 秒、身體後仰、0.05 秒停格、之後輕微晃鏡頭；bat（傷害 30）扇形內每隻都推約 1.8 m（上限 2.5 m）、停約 0.43 秒、停格 0.06 秒，推得比其他近戰更遠（至少 1.4 倍）；chainsaw 每刀推很少但停頓比刀距長，所以按住時殭屍一直被頂住、慢慢被推開；shotgun 每顆彈丸加一點，近距離九顆一起打會被推開（上限 2 m），遠了只是縮一下；爆炸推得很遠。爆頭停頓比身體久，頭往後甩。手槍每發停約 0.23 秒（爆頭 ×1.6）、退約 0.24 m、身體後仰約 15°：手槍每秒 2.5 發時 Walker（1.6 m/s）被一路頂住、打退，但每秒仍淨前進一點點（`test/PistolBalance.test.js` 鎖住 20／30／60 Hz 都大於 0）；步槍和衝鋒槍每發比手槍輕，靠連發累積。
- **只畫在畫面上（每個瀏覽器自己做）**：身體後仰和爆頭甩頭（`zombiePose` 的 hit 參數，`EnemyViews` 在受擊時設定）、殭屍被打中時畫面停 0.05 秒（`holdUntil`）、致命一擊時屍體順勢往後滑（模擬裡它已經死了，滑的是 view）、血（`BloodSpray`／`BloodOnHit`／`BloodSprayViews`）、鏡頭晃動（`HitShake`）、武器停格（`HitStop`）。血和晃動都是從 `entity.damaged` 來的，線上就是 server 轉送的那個。
- **停格不是凍結遊戲**：`HitStop` 只讓自己手上的第一人稱武器動畫停 `freeze` 秒，模擬、其他玩家、server 都照跑。
- 血：每次受擊噴幾滴血滴和霧，往子彈或刀的方向飛，落地時有機率留下地上的血跡，6 秒左右淡出；粒子池 160 個、血跡池 28 個，滿了重用最舊的。火燒不噴血。牆上沒有血跡（已知限制）。
- 新武器要有打擊感：在 `HitReactions.standard()` 加一行 `register('id', new HitReaction({...}))`。沒登記的武器就沒有反應。
