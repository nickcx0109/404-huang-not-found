# OOP 設計總覽

## 1. 單機與線上共用模擬

遊戲用原生 ES modules，把武器、敵人、傷害、波次與勝負規則集中在 `GameSession`，把輸入和呈現交給各自的宿主。`createSession(level, options)` 組裝 `GameContext`、碰撞／尋路、玩家、敵人工廠、拾取物和目標。單機的 `LocalMode` 透過 `createGameplayRun()` 傳入瀏覽器的 `PlayerController`、場景碰撞、事件匯流排和敵人外觀工廠，在瀏覽器更新 Session。線上的 `SessionRoomGame` 改傳每個隊員的 `RemoteController`，用同一個工廠在 Node 建立 Session，以固定步長執行權威模擬並送出快照及事件。瀏覽器的 `OnlineMode` 處理本地移動預測和遠端畫面插值，從 server 接收傷害與彈藥等權威結果。兩種模式共用規則，差異集中在控制器、更新時鐘和呈現介面。 [createSession](../../web/js/game/createSession.js) · [installGameplay](../../web/js/play/installGameplay.js) · [LocalMode](../../web/js/play/LocalMode.js) · [SessionRoomGame](../../server/game/SessionRoomGame.js) · [OnlineMode](../../web/js/play/OnlineMode.js)

## 2. 主要類別關係

圖中的 `<|--` 表示繼承，`*--` 表示組成，`-->` 表示持有或委派。

### 武器與道具

```mermaid
classDiagram
    Weapon <|-- Pistol
    Pistol <|-- StarterPistol
    Weapon <|-- Rifle
    Weapon <|-- Shotgun
    Weapon <|-- SubmachineGun
    Weapon <|-- Revolver
    Weapon <|-- Sniper
    Weapon <|-- MeleeWeapon
    MeleeWeapon <|-- Bat
    MeleeWeapon <|-- Katana
    MeleeWeapon <|-- Chainsaw
    Weapon <|-- CarriedItem
    CarriedItem <|-- Bandage
    CarriedItem <|-- Adrenaline
    CarriedItem <|-- Throwable
    Throwable <|-- Grenade
    Throwable <|-- Molotov
    WeaponHolder <|-- LoadoutHolder
    WeaponHolder --> Weapon : current
```

`Weapon` 提供開火、冷卻和換彈流程。以 `Rifle` 為例，`createShot()` 回傳凍結的規格物件，`SpreadFire` 負責散布。 [Weapon](../../web/js/weapons/Weapon.js) · [Rifle](../../web/js/weapons/Rifle.js) · [LoadoutHolder](../../web/js/weapons/LoadoutHolder.js) · [武器目錄](../../web/js/weapons/)

### 敵人與 behaviour tree

```mermaid
classDiagram
    Entity <|-- Enemy
    Enemy <|-- Walker
    Enemy <|-- Runner
    Enemy <|-- Tank
    Enemy <|-- Exploder
    Enemy <|-- Pouncer
    Brain <|-- PouncerBrain
    Pouncer --> StateMachine : machine
    StateMachine --> PouncerState : current
    PouncerState <|-- StalkState
    PouncerState <|-- CrouchState
    PouncerState <|-- LeapState
    PouncerState <|-- PinState
    PouncerState <|-- RecoverState
    Pouncer ..> PinnedState : pins a player with
    Enemy --> Brain : update
    Brain <|-- ChaseBrain
    ChaseBrain --> Node : root
    Node <|-- Sequence
    Node <|-- Selector
    Node <|-- Condition
    Node <|-- Action
    Sequence *-- Node : children
    Selector *-- Node : children
```

`ChaseBrain` 選擇目標後更新根節點，能攻擊時呼叫敵人的 `attack()`，否則追向目標。`Exploder` 覆寫 `attack()`，同一棵樹就能驅動爆炸行為。`Pouncer` 換掉整個 `Brain`（`PouncerBrain`），攻擊流程是核心 `StateMachine` 驅動的五個 `PouncerState`（保持距離、蹲下預警、撲、壓住、硬直），被壓住的玩家身上是一個 `PinnedState`（狀態效果），遊戲規則只問 `player.pinned`，不認識撲擊者。 [Pouncer](../../web/js/enemies/Pouncer.js) · [pouncer/](../../web/js/enemies/pouncer/) · [PinnedState](../../web/js/player/PinnedState.js) [Enemy](../../web/js/enemies/Enemy.js) · [Brain](../../web/js/enemies/Brain.js) · [Nodes](../../web/js/enemies/behaviour/Nodes.js) · [Exploder](../../web/js/enemies/Exploder.js)

### 第一人稱武器 View 與動畫 State

```mermaid
classDiagram
    WeaponView <|-- PistolView
    WeaponView <|-- RifleView
    WeaponView <|-- ShotgunView
    WeaponView <|-- SniperView
    WeaponView <|-- SmgView
    WeaponView <|-- RevolverView
    WeaponView <|-- AdrenalineView
    WeaponView <|-- BandageView
    WeaponView <|-- MeleeView
    MeleeView <|-- BatView
    MeleeView <|-- KatanaView
    MeleeView <|-- ChainsawView
    WeaponView <|-- ThrowableView
    ThrowableView <|-- GrenadeView
    ThrowableView <|-- MolotovView
    WeaponView *-- StateMachine
    State <|-- WeaponState
    WeaponState <|-- IdleState
    WeaponState <|-- ClipState
    ClipState <|-- FireState
    ClipState <|-- SwingClipState
    StateMachine --> State : current
    KatanaView --> SwingClipState : fire
```

`WeaponView` 建立 idle、equip、fire、reload 所需的狀態。`KatanaView.createStates()` 換上 `SwingClipState`，用兩段 Clip 的 `swing`／`cut` marker 對齊刀身與刀光。 [WeaponView](../../web/js/views/weapons/WeaponView.js) · [KatanaView](../../web/js/views/weapons/views/KatanaView.js) · [SwingClipState](../../web/js/views/weapons/views/SwingClipState.js) · [View 清單](../../web/js/views/weapons/views/standardViewModels.js)

### HUD

```mermaid
classDiagram
    Hud <|-- SurvivalHud
    SurvivalHud *-- HudWidget : widgets
    HudWidget <|-- HealthWidget
    HudWidget <|-- AmmoWidget
    HudWidget <|-- CrosshairWidget
    CrosshairWidget <|-- OnlineCrosshair
    HudWidget <|-- TeamWidget
    HudWidget <|-- InventoryWidget
    HudWidget <|-- ObjectiveWidget
    HudWidget <|-- PromptWidget
    HudWidget <|-- EventCard
    HudWidget <|-- DamageOverlay
    HudWidget <|-- SlashWidget
    HudWidget <|-- StatusLine
    HudWidget <|-- ScreenWidget
    ScreenWidget <|-- LobbyScreen
    LobbyScreen <|-- OnlineLobbyScreen
    LobbyScreen <|-- ContinueScreen
    ScreenWidget <|-- TeamRoomScreen
    ScreenWidget <|-- ConnectionScreen
    ScreenWidget <|-- ResultScreen
    ResultScreen <|-- GameOverScreen
    ResultScreen <|-- VictoryScreen
    PlayerStatus <|-- SnapshotStatus
    SurvivalHud --> PlayerStatus : read
```

`SurvivalHud.compose()` 組裝元件。每幀先讀取狀態，再以同一套 `sync()`、`tick()` 更新所有元件。線上透過 `SnapshotStatus` 將快照轉成 HUD 讀取的狀態。 [SurvivalHud](../../web/js/ui/hud/SurvivalHud.js) · [HudWidget](../../web/js/ui/hud/HudWidget.js) · [SnapshotStatus](../../web/js/ui/hud/SnapshotStatus.js) · [HUD 類別](../../web/js/ui/hud/)

### 模式、HTTP 路由與章節道具

```mermaid
classDiagram
    GameMode <|-- LocalMode
    GameMode <|-- OnlineMode
    ModeSwitch --> GameMode : current
    RoomGame <|-- SessionRoomGame
    Route <|-- HealthRoute
    Route <|-- RedirectRoute
    Route <|-- StaticRoute
    Route <|-- ServerTaggedPage
    HttpApp --> Route : routes
    PropSet <|-- CommonProps
    PropSet <|-- Ch1Props
    PropSet <|-- Ch2Props
    PropSet <|-- Ch3Props
```

`App` 呼叫目前模式的 `frame()`，`ModeSwitch` 在換模式時清理舊模式。`HttpApp` 依序選第一個符合 URL 的 `Route`。`PropSet` 用同一個 `registerAll()` 讀取各子類的 `builders`、`extras`。 [App](../../web/js/App.js) · [GameMode](../../web/js/game/modes/GameMode.js) · [ModeSwitch](../../web/js/game/modes/ModeSwitch.js) · [SessionRoomGame](../../server/game/SessionRoomGame.js) · [HttpApp](../../server/http/HttpApp.js) · [routes](../../server/http/routes.js) · [ServerTaggedPage](../../server/http/ServerTaggedPage.js) · [PropSet](../../web/js/props/PropSet.js)

## 3. 設計模式

| Pattern | 程式位置 | 帶來的效果 |
|---|---|---|
| Strategy | [Weapon.js](../../web/js/weapons/Weapon.js) → `Weapon.fireMode`、[SpreadFire.js](../../web/js/weapons/SpreadFire.js) → `SpreadFire`、[Brain.js](../../web/js/enemies/Brain.js) → `Brain`、[GameMode.js](../../web/js/game/modes/GameMode.js) → `GameMode`、[ShotDamage.js](../../web/js/weapons/ShotDamage.js) → `FlatShotDamage`／`LethalShotDamage` | 分別抽換射擊演算法、敵人決策、頁面更新方式和子彈傷害規則（狙擊槍一槍斃命時由 `Enemy.lethalHitDamage()` 多型決定，`Boss` 覆寫成扣最大血量 1%）。 |
| State | [StateMachine.js](../../web/js/core/StateMachine.js) → `StateMachine`、[GameSession.js](../../web/js/game/GameSession.js) → `GameSession`、[WeaponView.js](../../web/js/views/weapons/WeaponView.js) → `WeaponState` | 由目前 State 處理生命週期與更新。Session 切換 lobby、playing、waveBreak、gameOver、victory，武器 View 用同一個機制切換動畫狀態。 |
| Observer | [EventBus.js](../../web/js/core/EventBus.js) → `EventBus`、[events.js](../../web/js/game/events.js) → `EVENTS` | 發送端透過事件廣播，HUD、音效等各自訂閱與取消訂閱。 |
| Registry／Factory | [EnemyFactory.js](../../web/js/enemies/EnemyFactory.js) → `EnemyFactory`、[WeaponCatalog.js](../../web/js/pickups/WeaponCatalog.js) → `WeaponCatalog`、[ViewModelRegistry.js](../../web/js/views/weapons/views/ViewModelRegistry.js) → `ViewModelRegistry`、[PropFactory.js](../../web/js/PropFactory.js) → `PropFactory` | 註冊名稱對應的類別或建置函式，讓呼叫端依 id 取得敵人、武器、第一人稱外觀和場景道具。 |
| Registry | [SlashStyles.js](../../web/js/ui/hud/logic/SlashStyles.js) → `SlashStyles` | 依武器 id 取刀光設定，同一個 Widget 可讀取不同刀光樣式。 |
| Template Method | [Weapon.js](../../web/js/weapons/Weapon.js) → `Weapon.fire()` | 共用流程檢查冷卻與彈藥、執行射擊策略和發事件。子類透過 `createShot()`、`onFired()` 提供差異。 |
| Adapter | [NetEventTranslator.js](../../web/js/net/NetEventTranslator.js) → `NetEventTranslator`、[OnlineSwingHits.js](../../web/js/net/OnlineSwingHits.js) → `OnlineSwingHits` | 把網路 payload 轉成既有本地事件，並把本機玩家的權威命中確認轉到揮砍呈現使用的事件。 |
| Command | [RoomServer.js](../../server/RoomServer.js) → `RoomServer`、[GameCommands.js](../../server/commands/GameCommands.js) → `ActionCommand`、[ActionRegistry.js](../../server/game/actions/ActionRegistry.js) → `ActionRegistry` | 協定的 `t` 選擇可執行的 Command。遊戲 `action` 再依 `kind` 交給對應的 handler，例如 `FireAction`。 |
| Composite | [Nodes.js](../../web/js/enemies/behaviour/Nodes.js) → `Sequence`、`Selector`、`Condition`、`Action` | 分支和葉節點都提供 `tick()`。分支可遞迴組合子節點，依 `SUCCESS`、`FAILURE`、`RUNNING` 決定是否繼續。 |
| Object Pool | [ObjectPool.js](../../web/js/core/ObjectPool.js) → `ObjectPool`、[EnemyFactory.js](../../web/js/enemies/EnemyFactory.js) → `EnemyFactory` | 每種敵人使用自己的 pool。釋放時停用實例，下次生成可重新啟用同一實例。 |
| Chain of Responsibility | [DamagePipeline.js](../../web/js/entities/DamagePipeline.js) → `DamageRule`、`HeadshotRule` | 規則逐一修改並傳遞傷害資訊，Session 可注入自己的規則鏈。 |

## 4. 多型的實際呼叫點

**武器。** [GameSession.js](../../web/js/game/GameSession.js) 只呼叫手上武器的 `fire()`。將新武器以子類加入共用組裝入口後，同一段事件處理就能呼叫它。

```js
ctx.events.on(EVENTS.FIRE_REQUESTED, request => {
  const player = this.playerById(request.ownerId);
  if (this.canMove && player?.damageable.alive) player.weapons.current?.fire(ctx);
}),
```

**敵人生成。** [EnemyFactory.js](../../web/js/enemies/EnemyFactory.js) 依註冊名稱借用實例，再呼叫 `activate()`。新增敵人時，將 `Enemy` 子類註冊到 [createSession.js](../../web/js/game/createSession.js)，讓波次使用相同的 type。

```js
create(type, spawn) {
  const pool = this.registry.get(type);
  if (!pool) throw new Error('Unknown enemy type: ' + type);
  const enemy = pool.acquire();
  enemy.activate(ENEMY_ID_PREFIX + this.nextId++, spawn, this.ctx);
  this.active.set(enemy, pool);
  return enemy;
}
```

**敵人決策。** [Brain.js](../../web/js/enemies/Brain.js) 的 Action 呼叫 `attack()`，由當下的敵人實例決定如何攻擊。

```js
new Sequence(
  new Condition((enemy, ctx) => enemy.canAttack(enemy.chaseTarget, ctx)),
  new Action((enemy, dt, ctx) => { enemy.attack(enemy.chaseTarget, ctx); return STATUS.SUCCESS; })
),
```

**HUD。** 在 [SurvivalHud.compose()](../../web/js/ui/hud/SurvivalHud.js) 加入新的 `HudWidget` 子類。同一個迴圈就會依序更新新元件。

```js
updateGame(dt, session) {
  const status = this.status.read(session, this.playerId);
  for (const widget of this.widgets) {
    widget.sync(status);
    widget.tick(dt);
  }
}
```

## 5. 擴充實例：新增可拾取的主武器

1. **玩法類別。** 在 `web/js/weapons/` 新增 `Weapon` 子類。參考 [Rifle.js](../../web/js/weapons/Rifle.js)，透過 `super()` 提供唯一 id、彈匣、備彈、冷卻、換彈時間與射擊策略，覆寫 `createShot()` 提供射擊規格。單束射線可沿用 [HitscanFire.js](../../web/js/weapons/HitscanFire.js)，有散布時可沿用 [SpreadFire.js](../../web/js/weapons/SpreadFire.js)。
2. **拾取與線上規格。** 在 [createSession.js](../../web/js/game/createSession.js) 的 `createWeaponCatalog()` 註冊相同 id、建構函式、顯示名稱與地上模型尺寸。預設加入 `weapon` pool，由既有 marker 和 `ItemDeck` 分配。若要指定一個固定拾取點，可在 `web/levels/` 的關卡 JSON 設定 marker 的 `item`。線上 [WeaponSpecs.js](../../web/js/net/WeaponSpecs.js) 直接從同一份 catalog 建立預測規格，既有 `fire`／`reload` action 即可沿用。 [PickupField](../../web/js/pickups/PickupField.js) · [ItemDeck](../../web/js/pickups/ItemDeck.js) · [協定](NETWORK.md)
3. **第一人稱外觀。** 在 `web/js/views/weapons/views/` 新增 View 子類，定義握姿和 Clip，參考 [RifleView.js](../../web/js/views/weapons/views/RifleView.js) 與 [ClipKit.js](../../web/js/views/weapons/views/ClipKit.js)。在 `web/js/views/weapons/models/` 加入模型建置函式，並用相同 id 更新 [standardViewModels.js](../../web/js/views/weapons/views/standardViewModels.js) 及 [standardModels.js](../../web/js/views/weapons/models/standardModels.js)。
4. **操作回饋。** 需要獨立槍聲或拾取聲時，在 [installAudio.js](../../web/js/audio/installAudio.js) 的 `WEAPON_CUES` 或 `PickupSounds` 登記。需要後座力時，更新 [RecoilKick.standard()](../../web/js/player/RecoilKick.js) 的設定。近戰需要螢幕刀光時，可在 [SlashStyles.standard()](../../web/js/ui/hud/logic/SlashStyles.js) 註冊樣式。
5. **驗證。** 參考 [Weapon.test.js](../../test/Weapon.test.js) 測冷卻、彈藥與換彈，並更新 `test/WeaponViewModels.test.js` 的武器案例及槍口火光預期。執行 `npm test`，再在單機與線上各驗證拾取、切換、開火、換彈與第一人稱動畫。

## 6. 測試與 DOM 邊界

- 本文件取材自 `7846ffc`（11/29）的程式，當時 `npm test` 共 610 項通過；到 2026-12-08 的 `f4cd256` 已增加到 **2,453 項，全部通過**。指令由 Node 內建 runner 執行 `test/**/*.test.js`。 [package.json](../../package.json)
- 純邏輯測試直接匯入 ES modules，透過模擬時間、可注入的亂數和 plain controller 驅動，不需瀏覽器。涵蓋事件訂閱、狀態切換、武器、敵人行為，以及同一個 Session 工廠以一名或三名玩家跑第二章。 [EventBus.test.js](../../test/EventBus.test.js) · [StateMachine.test.js](../../test/StateMachine.test.js) · [Weapon.test.js](../../test/Weapon.test.js) · [ChaseBrain.test.js](../../test/ChaseBrain.test.js) · [createSession.test.js](../../test/createSession.test.js)
- DOM 與 Three.js 留在 App、渲染外觀和 UI 等呈現端。HUD 把資料判讀與繪製所需的計算放到可單獨測的模組，第一人稱 View 註冊也接收模型工廠以便在 Node 驗證。房間測試使用真實 `RoomServer` 配合測試連線，驗證 server 行為和 protocol。 [HudAmmoMeter.test.js](../../test/HudAmmoMeter.test.js) · [standardViewModels.js](../../web/js/views/weapons/views/standardViewModels.js) · [SessionRoomGame.test.js](../../test/SessionRoomGame.test.js)
