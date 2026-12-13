# 404-huang-not-found｜第 8 組發表資料查核

**快照**　2026-12-13 14:43:11（台北，UTC+8），[origin/main 的 5d71ecf5](https://github.com/nickcx0109/404-huang-not-found/commit/5d71ecf5a247ca079d1f8cc325c8e7801ac6bad4)，提交時間 14:04:38。本文的程式與文件行號均以這個版本為準。`proposal/` 和 `slides-openslide/` 位於專案根目錄，其他路徑相對於 `404-huang-not-found/`。

**適合放上投影片的數字**　前後端共 **748 個類別宣告**，其中 **293 個使用繼承**，**72 個基底類別有方法被覆寫**，最長繼承鏈 **5 層**。截至快照有 **2,502 筆提交**，12/5–12/7 三天占 1,017 筆。計算方式見第 3、6 節與附錄。

```powershell
# 在 404-huang-not-found/ 執行。後續重算使用固定 SHA，避免 main 前進改變結果。
git fetch origin main
git log -1 --format='%H %cI %s' origin/main
Get-Date -Format o
git ls-remote origin refs/heads/main
git rev-parse --is-shallow-repository  # false
$r = '5d71ecf5a247ca079d1f8cc325c8e7801ac6bad4'
```

## 1. 武器 OOP｜同一個開火流程，換掉攻擊方式

**講法**　遊戲收到開火請求，只向手上的物件呼叫 `fire`。步槍可依瞄準狀態切換散布，霰彈槍能中斷逐發裝填，近戰武器則跳過扣彈。共用流程留在 `Weapon`，差異由子類別與注入的策略決定。

### 繼承樹

```text
Weapon
├─ AimedWeapon
│  ├─ Rifle
│  ├─ SubmachineGun
│  └─ Pistol → StarterPistol
├─ RoundByRoundWeapon
│  ├─ Shotgun
│  └─ Revolver
├─ Sniper
├─ MeleeWeapon
│  ├─ WindupMeleeWeapon → Bat
│  ├─ Katana
│  └─ Chainsaw
└─ CarriedItem
   ├─ Throwable → Grenade、Molotov
   ├─ Adrenaline
   ├─ Bandage
   └─ FuelCan
```

樹中箭頭表示下一層，逗號並列同一父類的子類。`Weapon` 也承載可攜道具，所以樹上的每個節點不能都算成一把武器。查核用 `git grep -nE 'class .* extends ' $r -- web/js/weapons`，根類別見 `web/js/weapons/Weapon.js:3–21`。

### 基底與多型

- `Weapon` 用 `new.target` 阻止直接實例化。關鍵簽名為 `constructor({ id, magazine, reserve, reloadSeconds, cooldownSeconds, fireMode })`、`fire(ctx, { aiming = false } = {})`、`createShot(ctx)`、`onFired(ctx, hit)`、`reload(ctx)`、`update(dt, ctx)`。基底的 `createShot` 會拋錯，`onFired` 預設為空。見 `web/js/weapons/Weapon.js:3–21,52–63,75–86,98–107`。
- **呼叫點**　`GameSession` 取出 `player.weapons.current`，呼叫 `weapon.fire(ctx, { aiming })` 或 `player.weapons.current?.reload(ctx)`。見 `web/js/game/GameSession.js:61–71`。
- **Template Method**　`Weapon.fire` 排定檢查、建立攻擊資料、執行策略與通知的順序，`createShot` 和 `onFired` 是可覆寫的步驟。**Strategy**　`fireMode.fire` 接手命中處理，例如 `Rifle` 預設注入 `SpreadFire`，`Sniper` 注入 `PiercingHitscanFire`。見下方原碼、`web/js/weapons/Rifle.js:4–9`、`web/js/weapons/Sniper.js:9–20`、`docs/tech/GAMEPLAY.md:172`。

| 代表子類 | 實際覆寫與效果 | 來源（相對於 `web/js/weapons/`） |
|---|---|---|
| `AimedWeapon` | 覆寫 `createShot(ctx, aiming = false)` 與 `adsZoom` getter，切換兩份預先建立的攻擊資料。`Rifle` 繼承此方法，只在建構時提供參數。 | `AimedWeapon.js:4–16`、`Rifle.js:4–9` |
| `RoundByRoundWeapon` | 覆寫 `fire`、`reload`、`update`，逐發裝填，有彈且符合條件時可中斷裝填再呼叫 `super.fire`。`Shotgun` 另覆寫 `createShot`。 | `RoundByRoundWeapon.js:13–53`、`Shotgun.js:5–15` |
| `MeleeWeapon` | 覆寫 `slot`、`usesAmmo` getter、`createShot` 與 `teammateInPath`，沿用開火流程但不扣彈，另以扇形判斷隊友。 | `MeleeWeapon.js:11–37`、`Weapon.js:28–40,52–59,70–77` |

### 投影片原碼（12 行）

`web/js/weapons/Weapon.js:52–63`，可標亮第 55、59、60 行。

```js
  fire(ctx, { aiming = false } = {}) {
    this.update(0, ctx);
    if (this.reloading || (this.usesAmmo && this.ammo === 0) || ctx.time + 1e-9 < this.nextFireAt) return false;
    const shot = this.createShot(ctx, aiming);
    if (this.friendlyFireBlocked(ctx, shot)) return false;
    if (this.usesAmmo) this.ammo--;
    this.nextFireAt = ctx.time + this.cooldownSeconds;
    const hit = this.fireMode.fire(shot, ctx, this.ownerId, this.id);
    this.onFired(ctx, hit);
    ctx.events.emit(EVENTS.WEAPON_FIRED, { ownerId: this.ownerId, weaponId: this.id, ...this.ammoSnapshot(), hit });
    return true;
  }
```

### 新增一把可拾取的武器

1. **玩法核心**　在 `web/js/weapons/` 新增子類別，提供唯一 ID、設定與合適的 `fireMode`，沿用或覆寫 `createShot`。在 `web/js/game/createSession.js:22,45–63` 匯入並用 `createWeaponCatalog()` 的 `.register(id, { create, ... })` 註冊。現有步槍範例見 `web/js/weapons/Rifle.js:4–9` 和 `web/js/game/createSession.js:47`。
2. **為何不必改拾取分支**　`WeaponCatalog` 依 ID 取出建構函式，預設加入 `weapon` 池。連線端 `WeaponSpecs.standard()` 也會遍歷同一目錄。見 `web/js/pickups/WeaponCatalog.js:1–5,21–29,42–45`、`web/js/net/WeaponSpecs.js:7–23`、`docs/tech/GAMEPLAY.md:269`。
3. **範圍**　「一個新類別＋目錄註冊」只描述沿用既有機制的可拾取物。專屬模型、翻譯與測試另補，開局裝備則由 `seatPlayer` 加入。見 `web/js/views/weapons/models/standardModels.js:18`、`web/js/i18n/locales/zh-TW.js:331`、`docs/tech/GAMEPLAY.md:394–399`、`web/js/game/createSession.js:74–84`。文件第 398 行仍寫 `installGameplay.js`，這裡採用快照中實際的註冊位置。

## 2. 殭屍 OOP｜同一個 attack，有的近戰、有的點燃引信

```text
Entity
└─ Enemy
   ├─ Walker    一般殭屍
   ├─ Runner    快速殭屍
   ├─ Tank      坦克
   ├─ Exploder  自爆者
   ├─ Pouncer   撲擊者
   └─ Boss      頂樓最終頭目
```

來源為 `web/js/entities/Entity.js:1`、`web/js/enemies/Enemy.js:13–20`、`web/js/game/createSession.js:145–152`。可用 `git grep -n 'extends Enemy ' $r -- web/js/enemies` 核對六個直接子類。

### 基底與多型

- `Enemy` 禁止直接實例化。`constructor({ events, pathFinder, view = null }, { health, speed, brain, attackDamage = 6, pushScale = 1, stunScale = 1 })` 接收相依物件和行為設定。主要方法為 `activate(id, spawn, ctx)`、`update(dt, ctx)`、`canAttack(target, ctx)`、`attack(target, ctx)`、`moveToward(target, dt, ctx)`、`syncView()`、`deactivate()`。見 `web/js/enemies/Enemy.js:13–29,59–83,96–119,192–211`。
- **兩個多型點**　`GameSession` 逐隻呼叫存活敵人的 `enemy.update(dt, ctx)`，死亡後歸還工廠。共用的 `ChaseBrain` 在可攻擊時呼叫 `enemy.attack(enemy.chaseTarget, ctx)`，一般殭屍發近戰傷害事件，自爆者則點燃引信。見 `web/js/game/GameSession.js:238–246`、`web/js/enemies/Brain.js:7–19`、`web/js/enemies/Enemy.js:111–117`、`web/js/enemies/Exploder.js:35–43`。
- **Strategy 與 State**　`Enemy.update` 把行為交給 `this.brain.update(this, dt, ctx)`。`Walker`、`Runner`、`Tank` 各自只有建構子，沿用 `ChaseBrain`，差別是設定值；`Pouncer` 另有狀態機。見 `web/js/enemies/Enemy.js:77–83`、`Walker.js`、`Runner.js`、`Tank.js` 各第 4–8 行（均在 `web/js/enemies/`）、`web/js/enemies/Pouncer.js:19–30`。

| 代表子類 | 實際覆寫與效果 | 來源（相對於 `web/js/enemies/`） |
|---|---|---|
| `Exploder` | `attack` 點燃引信並監聽自己的死亡，`update` 在引信啟動後停止追逐、到時引爆，`deactivate` 清理狀態。 | `Exploder.js:21–48,59–64` |
| `Pouncer` | `activate` 重設目標與狀態，`update` 依當前狀態決定受擊能否打斷行為，`deactivate` 收尾。五個狀態為跟蹤、蹲伏、撲跳、壓制、恢復。 | `Pouncer.js:19–30,53–77,155–160` |
| `Boss` | `activate` 重設大腦，`update` 先檢查是否進入第二階段再呼叫 `super.update`，`syncView` 在基底同步後調整命中範圍。 | `boss/Boss.js:22–33,92–99,112–138` |

### 投影片原碼（9 行）

`web/js/enemies/Exploder.js:35–43`。這裡用事件監聽處理引信燃燒期間的死亡，查不到此例有覆寫 `onDeath`。

```js
  attack(target, ctx) {
    if (!this.active || !this.damageable.alive || !this.canAttack(target, ctx)) return;
    if (!this.fuse.ignite(ctx.time)) return;
    this._unwatchDeath = ctx.events.on(EVENTS.ENTITY_DIED, ({ entity }) => {
      if (entity === this) this.detonate(ctx);
    });
    const { x, z } = this.position;
    ctx.events.emit(EVENTS.ENEMY_FUSE_LIT, { x, z });
  }
```

### 新增一種殭屍

1. 新增 `Enemy` 子類，傳入設定與 Brain，自訂狀態在 `activate` 重設，回收時清理。`EnemyFactory.register` 為各型別建立獨立 `ObjectPool`，`create` 借出後呼叫 `activate`，`release` 歸還。這是 **Factory、Registry 與 Object Pool**，工廠本身不需要新 `switch`。見 `web/js/enemies/EnemyFactory.js:21–50`、`docs/tech/GAMEPLAY.md:129,451–456`。
2. 在 `web/js/game/createSession.js:145–152` 註冊唯一 type，讓出怪來源送出相同 type。使用關卡權重時要納入 `SPAWN_TYPES`；使用固定波次計數時也要更新 `ENEMY_TYPES` 與對應資料，否則驗證會拒絕。見 `web/js/game/WaveTable.js:1–19,29–42`、`docs/tech/GAMEPLAY.md:454`。
3. 連線端若要保留這個子類的原型，需核對 `web/js/net/EntityStandIns.js:27–39,64–70`，未登記時退回 `Enemy`。另測試物件池重用、重生狀態、通路和遮擋，見 `docs/tech/GAMEPLAY.md:455–456`。

## 3. OOP 數量｜前後端 748 個類別宣告

建議投影片標題用「類別與繼承」。下表是**靜態程式結構**，一局遊戲實際配置過或同時存活的物件個數查不到，物件池也會重用同一實例。

| 指標 | 數值 | 口徑 |
|---|---:|---|
| JS／MJS 檔案 | 744 | `git ls-tree` 列出快照中 `web/js/` 與 `server/` 所有 .js、.mjs，排除根目錄 `test/`、`tools/`、`reference/` 和 `web/vendor/`，兩個納入目錄內亦無測試檔。 |
| 類別宣告 | **748** | 前端與共用模組 686，伺服器 62。每個 AST `ClassDeclaration` 算一次，`ClassExpression` 為 0。兩個 `Atmosphere` 分別計入，見 `web/js/Atmosphere.js:13` 與 `web/js/props/ch2/Atmosphere.js:63`。 |
| 帶 `extends` 的類別 | **293** | 290 個繼承專案內類別，另 3 個繼承內建 `Error`，見 `web/js/LevelData.js:11`、`web/js/net/TeamConnector.js:4`、`web/js/props/PropSetCatalog.js:14`。 |
| 最長繼承鏈 | **5 層** | 根類別算第 1 層，等同 4 次 `extends`，共兩條並列，見下方。 |
| 至少有一個直接子類的專案類別 | **93** | 依被繼承的專案基底去重，不含 `Error`。 |
| 有實例方法被覆寫的基底 | **72** | 對每個子類的具名一般實例方法，沿繼承鏈往上找最近一個同名定義，計定義所在類別、每類一次。排除建構子、getter、setter、靜態與計算名稱方法。這是本報告對「介面式／抽象基底」採用的行為指標。 |
| 明確禁止直接建構的檢查 | **19** | 另以 `new.target.*abstract` 尋找顯式防護，共 19 處。這個條件與上列不同，兩者會重疊，不能加總。 |
| `new` 直接用到的專案類別名稱 | **605 種** | 取 `new X(...)` 中 X 為識別字且與專案類別同名者去重，未追蹤別名、同名遮蔽、動態工廠或成員存取。例見 `web/js/game/createSession.js:46–61,78–83`。`EnemyFactory.js:25` 的 `new EnemyType(...)` 不會分攤給六種敵人。 |

**兩條五層繼承鏈**

- `ActionHandler → RequestAction → PositionedAction → AimedAction → FireAction`，見 `web/js/seat/actions/ActionHandlers.js:11,23,42,55,64`。
- `State → BotBehaviour → EngageBehaviour → RescuePinnedBehaviour → LeashedRescueBehaviour`，見 `web/js/core/State.js:2` 與 `web/js/bots/behaviours/` 下同名檔，依序為第 10、15、10、4 行。

### 644 與 745 的對照

沿用 `slides-openslide/launch_research.md:3,115–136` 的七區定義，用附錄 A 對兩份 Git 快照重算。下表除 `server/` 外，目錄均相對於 `web/js/`。

| 範圍 | 12/12 `6b3f4aa6` | 12/13 `5d71ecf5` |
|---|---:|---:|
| 遊戲規則 `game entities core` | 114 | 114 |
| 介面 `ui` | 110 | 110 |
| 連線 `server/ net seat` | 109 | 110 |
| 畫面 `views effects props` | 106 | 108 |
| 戰鬥 `weapons enemies pickups` | 89 | 89 |
| 過場與音效 `cutscenes audio` | 62 | 62 |
| AI 玩家 `bots` | 54 | 54 |
| **七區小計** | **644** | **647** |
| 其他目錄與直屬檔案 | 101 | 101 |
| **前後端合計** | **745** | **748** |

兩版本的七區外均為 `web/js/` 直屬 25、`play` 30、`player` 24、`level` 17、`perf` 2、`playtest` 2、`i18n` 1。最新增加 `GzipCache`、`PropSetError`、`PropSetCatalog`，見 `server/http/ContentCoding.js:59`、`web/js/props/PropSetCatalog.js:14,30`。若圖表只畫七區，分母用 **647**。若標 **748**，圖表另加「其他 101」。

## 4. 劇情與開發動機

### 六句劇情摘要（故事設定，含結局）

1. MVIDIA 老闆老黃在發表會揭曉生醫未來晶片，觀眾後頸的晶片卻突然失控，整座城市陷入殭屍災難。〔`docs/story/cutscenes/outline.md:15,55–57`〕
2. 受困總部頂樓的老黃打給三位情婦 A、B、C，因為伊龍馬準備的四人逃生火箭只認老黃的指紋，三人必須先救他。〔`docs/story/README.md:9–14`、`docs/story/cutscenes/outline.md:9–18,58–59`〕
3. 第一章，三人從山上營地出發，穿過濃霧找到吉普裝甲車，衝出屍群趕往總部。〔`docs/story/README.md:20`、`docs/story/cutscenes/outline.md:58–60,68–71`〕
4. 第二章，總部大門已自動封鎖，一人破譯電子鎖，另兩人抵擋追來的殭屍。〔`docs/story/cutscenes/outline.md:18,71–74,80–81`〕
5. 第三章，三人把燃料送進貨梯，找到權限卡搭電梯上樓，卻眼看巨型殭屍把老黃吞下肚。〔`docs/story/cutscenes/outline.md:82–85,91–98`〕
6. 三人合力打倒巨型殭屍，救回還活著的老黃，用他的指紋啟動火箭，四人一起逃往火星基地。〔`docs/story/final-boss.md:8–11`、`docs/story/cutscenes/outline.md:104–110`〕

### 遊戲動機（提案書原文，共三句）

> 我們想做一款打開瀏覽器就能和朋友一起玩的遊戲：不用安裝、不用註冊，貼一個網址，三個人就能連線。殭屍射擊遊戲也很適合練習物件導向。場上同時有玩家、殭屍、Boss、武器、補給和任務目標，它們種類相近、行為不同，正好需要繼承、介面和多型來整理。

出處為專案根目錄 `proposal/src/proposal.js:87–88`，提案書「一、專題動機與目標」第一段。可用 `Get-Content -Encoding UTF8 proposal/src/proposal.js | Select-Object -Index 86,87` 核對。

## 5. 玩法 brief

| 項目 | 一句話版本 | 來源 |
|---|---|---|
| 鍵鼠 | WASD 移動、Shift 跑步、左鍵開火、右鍵依裝備執行次要動作、R 換彈、數字鍵或滾輪換裝、E 互動、F 開手電筒。 | `docs/tech/GAMEPLAY.md:14–15,266,412–413` |
| 手機 | **查不到**手機觸控操作說明，無法據此宣稱支援手機遊玩。 | `git grep -niE '手機\|觸控\|搖桿\|mobile\|touchstart\|touchmove' $r -- README.md docs/tech/GAMEPLAY.md`，另查 `web/js` 的 `touchstart`、`touchmove`、`pointerType` 亦無結果。 |
| 人數 | 可單人遊玩，線上每隊最多 3 人，AI 也占隊伍席位。 | `README.md:26–28,51–53`、`docs/tech/GAMEPLAY.md:622–624` |
| 組隊 | 房主選章建立隊伍，隊友用四碼編號或邀請連結加入，到齊後由房主開始，單人預設從第一章開始。 | `README.md:26–28,51–52` |
| AI 隊友 | 單機可帶 0–2 名 AI 並以 G 切換跟隨或守點，線上則由房主在組隊畫面加入 AI。 | `docs/tech/GAMEPLAY.md:624,646–648,673` |
| 章節名稱 | 繁中選單依序為「逃離森林」「堅守陣地」「總部救人」，故事總覽將第一章簡稱為「找車」。 | `web/js/ui/hud/menu/ChapterCard.js:43`、`web/js/i18n/locales/zh-TW.js:60–65`、`docs/story/README.md:18–22` |
| 一局流程 | 從第一章玩起，先找車撤離森林，再守住大門直到開鎖，接著交滿燃料、拿權限卡上頂樓，打倒 Boss 後等老黃到火箭旁，由站立的玩家在發射點按 E 通關。 | `web/js/i18n/locales/zh-TW.js:60–68`、`docs/tech/GAMEPLAY.md:535–536,551–552,570,580`、`web/js/game/objectives/RescueObjective.js:29–41,54–60,73–76` |

## 6. 提交趨勢｜12 月初集中衝刺，之後回落

**無法支持「長期逐步增加」。** 11 月兩個完整週從 481 降至 270，接著一週升到 967。12/5–12/7 三天有 289、358、370 筆，共 1,017 筆，約占全部 40.6%。7 日移動平均從 11/27 的 24.29 筆升至 12/7 的 190.00 筆高點，12/12 回落至 156.14 筆，期間 12/10 為 0、12/12 又反彈至 214。12/13 只統計到 14:43:11，當天與當週數值仍會改變。

**統計範圍**　沿用 `slides-openslide/launch_research.md:65–72` 的作者時間 `%at`，以台北日界統計 `5d71ecf5a247ca079d1f8cc325c8e7801ac6bad4` 可達的每個 SHA，包含合併進來的分支與 merge commit。11/15–12/13 共 29 個日曆日，含 4 個零提交日。`git rev-list --count $r` 為 2,502，`--no-merges` 為 2,169，`--merges` 為 333。作者日期可能早於合併日，這是開發提交的日期分布，不能換算成推送次數或工時。

### 每週提交數（週一至週日）

| 週一 | 本次涵蓋日期 | 提交數 | 圖示（每格約 50 筆） |
|---|---|---:|---|
| 11/09 | 11/15，僅週日 | 32 | █ |
| 11/16 | 11/16–11/22 | 481 | ██████████ |
| 11/23 | 11/23–11/29 | 270 | █████ |
| 11/30 | 11/30–12/06 | 967 | ███████████████████ |
| 12/07 | 12/07–12/13，末日未完 | 752 | ███████████████ |
| **合計** | **11/15–12/13** | **2,502** | |

### 每日 CSV 與 7 日移動平均

另存 [launch_research2_daily.csv](./launch_research2_daily.csv)。`ma7` 取當天及前六個日曆日的算術平均，含零提交日，保留兩位小數，前六天資料不足留空。`week_monday` 供週彙總使用，繪圖或加總時請排除 `TOTAL` 列。

```csv
date,commits,ma7,week_monday
2026-11-15,32,,2026-11-09
2026-11-16,139,,2026-11-16
2026-11-17,140,,2026-11-16
2026-11-18,2,,2026-11-16
2026-11-19,104,,2026-11-16
2026-11-20,65,,2026-11-16
2026-11-21,0,68.86,2026-11-16
2026-11-22,31,68.71,2026-11-16
2026-11-23,0,48.86,2026-11-23
2026-11-24,70,38.86,2026-11-23
2026-11-25,68,48.29,2026-11-23
2026-11-26,1,33.57,2026-11-23
2026-11-27,0,24.29,2026-11-23
2026-11-28,17,26.71,2026-11-23
2026-11-29,114,38.57,2026-11-23
2026-11-30,7,39.57,2026-11-30
2026-12-01,181,55.43,2026-11-30
2026-12-02,63,54.71,2026-11-30
2026-12-03,57,62.71,2026-11-30
2026-12-04,12,64.43,2026-11-30
2026-12-05,289,103.29,2026-11-30
2026-12-06,358,138.14,2026-11-30
2026-12-07,370,190.00,2026-12-07
2026-12-08,103,178.86,2026-12-07
2026-12-09,30,174.14,2026-12-07
2026-12-10,0,166.00,2026-12-07
2026-12-11,18,166.86,2026-12-07
2026-12-12,214,156.14,2026-12-07
2026-12-13,17,107.43,2026-12-07
TOTAL,2502,,
```

## 附錄 A｜重算類別指標

在 `404-huang-not-found/` 中以 PowerShell 交叉核對。前三條分別得到 748、293、19，最後一條沒有符合的檔案。

```powershell
$r = '5d71ecf5a247ca079d1f8cc325c8e7801ac6bad4'
git grep -nE '^[[:space:]]*(export[[:space:]]+(default[[:space:]]+)?)?class[[:space:]]+[a-zA-Z_$]' $r -- web/js server | Measure-Object
git grep -nE 'class .* extends ' $r -- web/js server | Measure-Object
git grep -nE 'new.target.*abstract' $r -- web/js server | Measure-Object
git ls-tree -r --name-only $r web/js server | Select-String '/test/|\.test\.|\.spec\.'
```

以下兩段都在 **`slides-openslide/`** 執行，使用既有 Node.js 和 `@babel/parser`，Git 直接讀快照。舊版重算時將 `rev` 改成 `6b3f4aa6dac68276567509527903660501828bcd`。本版所有父類都是簡單識別字，僅 `Atmosphere` 同名，沒有類別繼承它。`seven` 的順序同第 3 節對照表，`sum` 是七區小計，`overridden` 是覆寫基底數。

```powershell
@'
const {execFileSync}=require('node:child_process'), {parse}=require('@babel/parser')
const git=(args,input)=>execFileSync('git',['-C','../404-huang-not-found',...args],{input,maxBuffer:64*1024*1024})
const rev='5d71ecf5a247ca079d1f8cc325c8e7801ac6bad4'
const paths=git(['ls-tree','-r','--name-only',rev,'web/js','server']).toString().trim().split('\n').filter(f=>/\.m?js$/.test(f))
const data=git(['cat-file','--batch'],paths.map(f=>rev+':'+f+'\n').join(''))
let off=0, classes=[], news=[], expr=0
for(const f of paths){
  const end=data.indexOf(10,off), len=Number(data.toString('utf8',off,end).split(' ')[2])
  const src=data.toString('utf8',end+1,end+1+len)
  off=end+2+len
  function walk(n){
    if(!n || typeof n!=='object')return
    if(n.type==='ClassExpression')expr++
    if(n.type==='ClassDeclaration'){
      const methods=n.body.body.filter(m=>m.type==='ClassMethod'&&!m.static&&!m.computed&&m.kind==='method').map(m=>m.key.name)
      classes.push({f,id:n.id.name,base:n.superClass?.name,methods,line:n.loc.start.line})
      if(n.superClass&&!n.superClass.name)console.log('complex',f,src.slice(n.superClass.start,n.superClass.end))
    }
    if(n.type==='NewExpression'&&n.callee.type==='Identifier')news.push([f,n.callee.name])
    for(const v of Object.values(n))walk(v)
  }
  walk(parse(src,{sourceType:'module'}).program)
}
const index=new Map(classes.map(c=>[c.id,c]))
const overridden=new Set(), bases=new Set(), chains=[], counts={}
for (const c of classes){
  const chain=[c.id], found=new Set()
  for(let p=c.base;p;p=index.get(p)?.base){
    chain.unshift(p)
    const parent=index.get(p)
    if(!parent)break
    bases.add(p)
    for(const m of c.methods)if(!found.has(m)&&parent.methods.includes(m)){
      overridden.add(p)
      found.add(m)
    }
  }
  chains.push(chain)
  const group=c.f.startsWith('server/')?'server':c.f.split('/')[3]?c.f.split('/')[2]:'root'
  counts[group]=(counts[group]||0)+1
}
const groups=['game entities core','ui','server net seat','views effects props','weapons enemies pickups','cutscenes audio','bots']
const seven=groups.map(s=>s.split(' ').reduce((a,k)=>a+counts[k],0))
const depth=Math.max(...chains.map(c=>c.length))
console.log({files:paths.length,total:classes.length,expr,extends:classes.filter(c=>c.base).length,depth,bases:bases.size,overridden:overridden.size,seven,sum:seven.reduce((a,b)=>a+b),counts,newNames:new Set(news.map(([f,id])=>id).filter(id=>index.has(id))).size})
console.log(chains.filter(c=>c.length===depth))
console.log('no override',[...bases].filter(b=>!overridden.has(b)))
'@ | node
```

## 附錄 B｜重算逐日、週總數與移動平均

在 `slides-openslide/` 執行，輸出 CSV 及依週一分組的加總。`Date.parse` 使用 UTC 的日曆日期，作者時間加八小時後再取日期。末日固定為快照當天。

```powershell
@'
const {execFileSync}=require('node:child_process')
const rev='5d71ecf5a247ca079d1f8cc325c8e7801ac6bad4'
const git=args=>execFileSync('git',['-C','../404-huang-not-found',...args],{encoding:'utf8'}).trim()
const ts=git(['log','--format=%at',rev]).split('\n').map(Number)
const days=[], weeks=new Map(), csv=['date,commits,ma7,week_monday']
const day=86400000, iso=ms=>new Date(ms).toISOString().slice(0,10)
for(let d=Date.parse('2026-11-15');d<=Date.parse('2026-12-13');d+=day){
  const n=ts.filter(t=>iso(t*1000+8*3600000)===iso(d)).length
  days.push(n)
  const mon=iso(d-((new Date(d).getUTCDay()+6)%7)*day)
  weeks.set(mon,(weeks.get(mon)||0)+n)
  const avg=days.length<7?'':(days.slice(-7).reduce((a,b)=>a+b,0)/7).toFixed(2)
  csv.push([iso(d),n,avg,mon].join(','))
}
const total=days.reduce((a,b)=>a+b,0)
csv.push('TOTAL,'+total+',,')
console.log(csv.join('\n'))
console.log([...weeks],total,ts.length)
'@ | node
```
