# 連線設計（G8）

2026-11-24 定案。G8 的每一項都先讀這份。

## 架構：server 跑遊戲（authoritative server）

```
 瀏覽器（最多 3 個）                    雲端 Node server（server/）
 ┌───────────────────────┐   WebSocket   ┌───────────────────────────────┐
 │ PlayerController      │ ── input ───▶ │ RoomServer                    │
 │  自己的移動在本地算    │ ── action ──▶ │  rooms: Map<code, Room>       │
 │ NetClient             │ ◀─ snapshot ─ │ Room                          │
 │ SnapshotBuffer（補間） │ ◀─ event ──── │  GameSession（和單機同一個類別）│
 │ 畫面、HUD、音效        │               │  每秒 30 步模擬、20 次快照     │
 └───────────────────────┘               └───────────────────────────────┘
```

- **Session 是唯一的裁判。** 傷害、擊殺、波次、撿東西、救人都由 server 上的 `GameSession` 決定，瀏覽器不自己判定。
- **單機不變。** 沒連線時照舊在瀏覽器裡跑 `GameSession`。兩邊共用同一個建構函式 `createSession()`（G8b），不准複製一份遊戲邏輯到 server。
- **server 端不能 import three.js 或碰 DOM。** 遊戲邏輯（`web/js/game`、`entities`、`enemies`、`player/CombatPlayer`、武器的邏輯類別、`CollisionWorld`、`PathFinder`、`LevelData`）已經可以在 Node 跑（見 `test/GameSession.test.js`）。用到 three.js 的類別（`PlayerController`、各種 `*View`、`WeaponModel`）只在瀏覽器用。
- **為什麼不是「玩家的瀏覽器當 Host」：** 多一趟轉送，延遲大約兩倍；Host 分頁切到背景時瀏覽器會暫停動畫迴圈、把計時器壓到約每秒一次，全隊會卡住。

## 隊伍編號

- 建房間的人拿到 4 碼編號，字元只用 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（去掉容易看錯的 0 O 1 I L）。
- 最多 3 人；遊戲開始後新的人不能加入，只有斷線的人能用 rejoin token 回到自己的位置（見「斷線重連」）。
- 房間裡最後一個人離開（或最後一個保留的位置過期），房間就刪掉。建房的人離開不會解散房間（server 跑遊戲，誰走都一樣）。
- **房主**：建房的人是房主，只有房主能按開始。房主離開時，房主換成還在房間裡最早加入的人（`Room.host` 照加入順序取第一個；編號會被重用，所以不一定是 p1）。
- 一個連線同時只在一個房間。
- **共用的座位類別（G70）。** `RemoteController`、`MoveBudget`、`FeetCheck`、`ActionRegistry` 和各 `ActionHandler` 在 `web/js/seat/`，`BotSquad` 在 `web/js/bots/`；`server/game/` 同名檔案只剩一行 re-export（server 的 import 不用改）。這樣瀏覽器的單機 AI 隊友（`LocalSquad`、`LocalSeatLink`）能用同一套檢查。正式部署的 server 只送 `web/` 和 `art/`，所以 `web/js/` 不可以 import `server/`，`test/SeatModules.test.js` 會掃。
- **AI 隊友（G51）。** 房主在 lobby 可以用 `add-bot`／`remove-bot` 把空位換成 AI 隊友。AI 是房間裡真的成員：`Room.addBot()` 放進 `BotMember`（`send()` 什麼都不做的成員），佔一個 `p1..p3`，有名字（`AI 1`、`AI 2`，不分語言）、出生點、角色、快照裡的玩家列和結算的一欄；沒有 token，不會斷線。`room.players` 裡 AI 那一筆多 `bot: true`。`Room.host` 和 `isEmpty` 只算真人：房主離開時換成下一個真人，剩 AI 時房間刪掉（`RoomServer` 照舊在 `isEmpty` 時刪，`Room.remove` 呼叫 `game.end`）。lobby 滿了而且有 AI 時，真人用邀請連結加入會頂掉最晚加入的 AI（`admitRefusal` 不回 `full`，`Room.add` 先把那個 AI 拿掉）；座位都是真人才回 `full`。開始後不能加或移除（`started`）。AI 的身手（G80）是整個房間一個：房主在 lobby 送 `bot-skill`，`Room.setBotSkill` 存進 `Room.botSkill`（預設 `normal`）並廣播；開始後回 `started`。選角：`HeroSelectGate` 只等真人（`Room.choosers`），真人都選好、時間到或房主按「不等了」時，剩下的角色依序發給 AI（`Room.beginWhenReady` 也呼叫 `gate.force`）。全滅重來：AI 一律是準備好（`players` 在 `regroup` 時給 AI `ready: true`），只等真人（`readiness.complete(humanIds)`），角色和座位保留。

## 隊伍起始關卡

- 隊伍 lobby 的「起始關卡」讓房主選擇本局從哪裡開始；選項由 `StartLevels` 讀取 `web/js/level/chapters.js`，目前包含第 1、2 章、第 3 章 1F、2F 與屋頂 Boss。隊友看到相同選項與「由房主選擇。」，選單停用。中英文同步更新。
- 房主送 `start-level {level}`。server 檢查房主、實際存在的關卡與章節起點清單，只能在 `lobby` 修改；錯誤為 `no-room`、`not-host`、`bad-level`、`started`。欄位型別或格式不正確為 `bad-message`。
- `Room.startLevel` 初始是建房時的 `level`；選關同時更新 `room.level` 與 `room.startLevel`，廣播給所有人。每則 `room` 多帶 `startLevel`，晚加入、重連與接任房主皆保留。瀏覽器相容舊 server，沒有此欄位時顯示 `room.level`。
- 換樓層、推進章節只改 `room.level`；`startLevel` 保持原選擇。全滅後 `SessionRoomGame.startOver` 清除舊局的障礙紀錄，回到選定起點。重來房間顯示相同選擇並鎖定，所有真人按「準備」後從該處重新開始；不再固定回第一章。開發用、故事以外的關卡仍在死亡位置重來。
- 選關與選角期間不因關卡不同而重載頁面，避免 lobby 斷線造成座位或整個房間消失。章節開場仍由 `ChapterProgramme`／`watching` 控制；`RoomLevelNavigation` 等 `playing` 才切換場景並用票回原座位，重來換關則在 `regroup` 載入。章節第一關有原本的開場，直接從 2F／屋頂起跑與全滅重來沿用既有不播開場的規則。
- 瀏覽器實測：`node tools/playtest/onlineLevelSelect.mjs --port 18461`，自建測試 server、Chrome 雙客戶端，從第一章隊伍改選第二章，驗證開場、權限、全滅與重來；結束自動關閉測試 server。全滅由工具內的 server 模擬傷害，正式 server 沒有測試後門。禁止使用 8787。

## 協定

JSON 文字訊息，每則都有 `t`（type）。數字座標四捨五入到小數點後 2 位，角度用弧度、小數點後 3 位。`input` 的水平座標 `x`、`z` 保留原始精度，避免把碰撞體旁的玩家四捨五入到碰撞範圍內。

### Client → Server

| `t` | 欄位 | 說明 |
|---|---|---|
| `create` | `name`, `level` | 建房間；`level` 是 `web/levels/` 的檔名（不含 `.json`） |
| `join` | `name`, `code`, `token?` | 加入房間；帶上這個房間某個位置的 `token`（自己的 `room` 訊息給的）就拿回那個位置，遊戲開始後也可以（見「斷線重連」）。沒有或不對的 `token` 照一般加入處理（遊戲已開始就回 `started`） |
| `leave` | | 離開房間 |
| `start` | | 只有房主（`room.host`）可以按開始，其他人會收到 `not-host`。有選角的 server（`HeroSelectGate`）第一次 `start` 讓房間進入 `picking`；房主在 `picking` 時再送一次 `start` 是「不等了」：還沒選的人拿到剩下的角色，遊戲開始 |
| `start-level` | `level`（章節清單中的關卡 id） | 房主在 lobby 設定 `room.startLevel`／`room.level` 並廣播；開局之後鎖定，重來保留。見「隊伍起始關卡」 |
| `pick` | `hero`（`A`、`B`、`C`） | 選角：只有房間在 `picking` 時有效。成功時所有人收到新的 `room`；角色已被別人選走時，只有送的人收到 `hero-taken`；不在選角階段收到 `not-picking` |
| `hover` | `hero`（`A`、`B`、`C`） | 選角時「我正在看這位」：還沒選角的人才算，有變化時所有人收到新的 `room`（`players[].want`）；其他情況直接忽略，不回錯誤 |
| `unpick` | | 選角時把自己的角色還回去，所有人收到新的 `room`；不在選角階段收到 `not-picking` |
| `skip` | | 看開場過場時「我要跳過」：全部真人都送了 `skip` 或 `watched` 才開打。其他時候直接忽略，不回錯誤 |
| `watched` | | 這個頁面的過場播完了（或播不出來）。同上，不回錯誤 |
| `regroup` | | 結算畫面按「重新開始」：遊戲已經結束（全滅或過關）時，整隊回到房間（`regroup`），每個人收到新的 `room`；房間已經在 `regroup` 時只回送的人一則 `room`。遊戲還在進行收到 `not-over`（見「全滅後重來」） |
| `ready` | `ready`（布林） | 在 `regroup` 時說自己準備好了（`true`）或取消（`false`）；所有人收到新的 `room`，全員準備好遊戲就重新開始。不在 `regroup` 收到 `not-regrouping` |
| `add-bot` | | 房主在 lobby 加一個 AI 隊友；所有人收到新的 `room`。錯誤：`no-room`、`not-host`、`full`、`started` |
| `remove-bot` | `id`（`p1`～`p3`） | 房主在 lobby 移除那個 AI；所有人收到新的 `room`。錯誤：`no-room`、`not-host`、`not-bot`（那個座位是真人或沒有人）、`started` |
| `bot-skill` | `skill`（`novice`、`normal`、`expert`） | 房主在 lobby 選 AI 隊友的身手（G80）；存在 `Room.botSkill`，所有人收到帶新 `botSkill` 的 `room`。別的值是 `bad-message`。錯誤：`no-room`、`not-host`、`started`（按了開始之後就定了，選角、遊戲中、`regroup` 都不能改） |
| `ping` | `c`（client 時間 ms） | 對時用，server 回 `pong` |
| `input` | `seq`, `x`, `z`, `y`, `yaw`, `pitch`, `sprint?`（有按住衝刺且體力允許；沒帶就當走路） | 每秒 30 次，自己算好的位置和視角。server 收到時把 `yaw` 換成 −π～π 之間的同一個方向（`AngleField`），太大的數字不會在四捨五入時變成 Infinity、讓全隊的快照讀不了 |
| `action` | `seq`, `kind`, `at`, 其他 | `kind`：`fire`、`reload`、`secondary`、`switch`（`index`）、`cycle`（`step`）、`pickup`、`revive`（`holding`）、`help`（見〈倒地呼救（G114）〉）、`order`（沒有其他欄位，AI 隊友「跟著我／守在這裡」切換，見〈AI 隊友指令（G79）〉）。`at` 是 client 估計的 server 時間（ms），開槍倒回時間用 |

### Server → Client

| `t` | 欄位 | 說明 |
|---|---|---|
| `room` | `code`, `you`（玩家 id）, `host`（房主的玩家 id）, `players:[{id,name,displayId?,away?,hero?,want?,ready?,bot?,skipped?,watched?}]`, `level`, `startLevel`, `state`, `botSkill`, `token` | 進房間或名單變動時送（房主換人、有人斷線或回來也會送）；`token` 是收到的人自己那個位置的 rejoin token（每個人只收到自己的）；`away: true` 表示那個人斷線、位置保留中；`protocol.js` 把 `host`、`token` 當可有可無，沒有 `host` 的舊 server 照舊讓任何人開始。`state` 是 `lobby`、`picking`（房主按了開始，大家在選角）、`watching`（隊伍在看開場過場，另帶 `cutscene` 名稱；`players[].skipped`／`watched` 只在這時出現）、`playing` 或 `regroup`（全滅後回到房間、等大家按準備）；`ready: true` 只在 `regroup` 時出現，表示那個人準備好了；`hero` 是那位玩家選的角色，遊戲中也一直帶著；`bot: true` 表示那個座位是 AI 隊友（G51；快照和事件沒有變，AI 在快照裡就是一般玩家，舊瀏覽器會忽略 `bot`、把它畫成一般隊友）；`picking` 時另有 `pickSeconds`（選角最多等幾秒）；`botSkill` 是房主選的 AI 身手（G80，`novice`／`normal`／`expert`，沒選過是 `normal`），每則都帶，所以後來加入或重連的人也看得到；`protocol.js` 把它當可有可無，舊 server 沒帶時瀏覽器當 `normal` |
| `error` | `code`：`no-room`、`full`、`started`、`bad-message`、`bad-level`、`server-busy`、`not-host`、`hero-taken`、`not-picking`、`not-over`、`not-regrouping`、`regrouping`、`not-bot`、`start-failed`、`server-error` | 被拒絕的原因；`not-bot` 是 `remove-bot` 指到不是 AI 的座位；`regrouping` 是房主在 `regroup` 時按了開始（要大家按準備，不能替大家開始）；`not-host` 是不是房主的人按了開始（房間還在 lobby 才會回這個，已經開始就回 `started`），只回給按的人；`start-failed` 是遊戲沒能開始（例如關卡載入失敗），房間裡每個人都會收到，房間留在 `lobby`，可以再按一次開始；`server-busy` 是 `create` 時房間數已到 `RoomServer` 的 `maxRooms`（預設 100），不會開新房，人留在原本的房間；`bad-level` 是 `create` 的 `level` 不在 server 啟動時讀到的 `web/levels/*.json` 裡；`server-error` 是 server 處理這則訊息時出錯，狀態維持原樣（例如建房失敗時人還在原本的房間） |
| `pong` | `c`, `s`（server 時間 ms） | 對時 |
| `snapshot` | `tick`, `time`（server ms）, `ack`（這個玩家最後處理的 input `seq`）, `state`, `wave`, `kills`, `players:[…]`, `enemies:[…]`, `pickups?`, `crates?`, `effects?`, `fuel?`, `access?`, `huang?`, `focus?`，以及 HUD 用的 `goal`, `objective`, `line`, `tally`, `gauge`, `finale`, `breakSeconds` | 每秒 20 次 |
| `event` | `name`（`game/events.js` 的事件名）, `detail` | 需要立刻反應的事件：開槍、命中、死亡、倒地、波次開始、撿到東西。只送畫面和音效需要的欄位 |

快照裡的玩家：`{id, x, y, z, yaw, pitch, health, downed, alive, weapon, ammo, reserve}`；殭屍：`{id, type, x, z, yaw, health, state, fusing?, pose?, lift?, cast?}`。

- 快照：`tick` 是 server 的模擬步數，`time` 是那一步的 server 時間（和 `pong.s` 同一個時鐘）。`health` 也四捨五入到小數點後 2 位。
- 玩家的 `ammo`、`reserve`：`ammo` 是 `null` 表示這把武器沒有子彈（近戰、道具）；`ammo` 是數字而 `reserve` 是 `null` 表示備彈無限（開局手槍；JSON 沒有 Infinity）。`event` 裡武器事件的 `ammo`、`reserve` 也一樣。
- 殭屍的 `type` 是註冊名稱（`walker`、`runner`、`tank`、`exploder`，第三章頂樓的 `boss`）；`state` 是 `chase`（有追的對象）、`idle`、`dead`（這一步剛死，下一步就不在快照裡）；`yaw` 是面向它追的玩家，沒有對象時維持上一次的方向。`fusing: true` 只在 Exploder 的引信燒著時才送（其他時候沒有這個欄位），每個瀏覽器據此讓它閃紅；`protocol.js` 只接受布林值。`pose`（字串）和 `lift`（公尺，數字）只有撲擊者（`pouncer`）不是在走路時才送：`pose` 是 `crouch`（蹲下預警）、`leap`（在空中）、`pin`（壓著玩家）、`recover`（撲空或被打下來後的硬直），`lift` 是離地高度，瀏覽器據此擺姿勢和抬高身體；判定一直在地面。
- 殭屍的 `cast` 是 `{kind, x, z, radius, progress, toX?, toZ?}`：正在蓄力的攻擊警示（敵人的 `telegraph`，第三章 boss 的 `slam`／`charge`／`summon`／`spit`；`spit` 的 `toX`／`toZ` 是腐蝕液的落點），座標和半徑取到小數點後 2 位，`progress` 0→1 取 3 位，`toX`／`toZ` 只有會移動的攻擊才有（一起出現）。只在蓄力時才有這個鍵，普通殭屍永遠沒有。`protocol.js` 檢查：有的話形狀要對，不然整張快照丟掉。
- HUD 欄位（瀏覽器的 `SnapshotStatus` 讀，`protocol.js` 不檢查，舊 client 會忽略）：每個玩家多了 `maxHealth`、`magazine`（彈匣容量，沒有子彈的武器是 `null`）、`reloading`、`slots`（`[{id, count, charge}]`，空格 `id` 是 `null`，和單機 `PlayerStatus.slots` 同格式）、`slot`（手上那格的 index）、`healing`（身上有治療道具）、`offer`（腳下能撿的東西 `{name, nameKey, swap, full, verb, note}` 或 `null`；`nameKey` 是地上物品名稱的語系鍵，例如 `item.rifle`，彈藥箱、救人這類不是物品的提示是 `null`；`name` 照舊是英文顯示名，舊 client 直接顯示它，新 client 有 `nameKey` 而且查得到翻譯時改顯示翻譯）、`action`（正在治療／被治療／救人 `{text, fraction, key?, name?}` 或 `null`）、`carrying`（這個玩家為過關條件背著的東西的語系鍵，例如第三章背著燃料桶是 `carry.fuel`，沒有就 `null`，即 `PlayerStatus.carrying`）、`rooted`（server 不會移動這個玩家：倒地、死亡、被撲擊者壓住或正在包紮，即 `session.isRooted(id)`）、`pinned`（只在被壓住時多這個欄位，值是 `true`；`NetworkedSession.canAct` 因此為假，HUD 多一行「被撲倒了！隊友快救你」，client 不送撿東西、互動；開火、換彈、副鍵、換武器、輪替仍送，由 `canUseWeapon`／`canHandleWeapons` 判斷，手上是 `CarriedItem` 就不送，server 也依同一條規則擋。躺著（倒地或被壓住）時 `input.pitch`／`yaw` 送的是畫面上的仰角和方向，server 以 0.3 m 的躺姿眼高為起點算彈道）、`speed`（移動速度倍率，例如腎上腺素時是 1.3）、`order`（只有 AI 座位、而且房間裡有人下過指令後才有：`hold` 或 `follow`，見〈AI 隊友指令（G79）〉）；最上層多了 `goal`（開始畫面的目標文字）、`objective`（關卡倒數 `{label, seconds}`、破解進度 `{label, progress}`（0 到 1）或 `null`）、`line`（HUD 最上面的語系鍵，例如第一章的 `status.findCar`，沒有就 `null`，client 在戰鬥中顯示它，沒有就留白）、`breakSeconds`（波次間休息剩幾秒）。`action` 的 `key` 與 `name` 供瀏覽器依語系顯示，舊訊息或缺翻譯時使用 `text`。
- `pickups` 是 `[{id, item}]`：關卡上每個武器點和上面現在放的東西（`WeaponCatalog` 的 id），被拿走沒留東西時 `item` 是 `null`。
- `crates` 是 `[{id, ready}]`：關卡上每個彈藥箱（`ammo` marker 的 id）現在能不能用（`ready: false` 是冷卻中）。為了省流量不是每張都送：第一張、有任何一個箱子變了、或距離上次送滿 20 張（約 1 秒，中途錯過的 client 也會跟上）才有這個欄位；沒有這個欄位表示「和上次一樣」，關卡沒有彈藥箱就永遠不送。
- `tally` 是 `{label, count, target}` 或 `null`：過關條件要數的東西（第三章「燃料 3 / 10」），每張都送，HUD 的 `TallyWidget` 直接用。
- `gauge` 是 `{label, value, max, phase}` 或 `null`：boss 的血條（`label` 是語系鍵，`value`／`max` 取到小數點後 2 位，`phase` 是 1 或 2），每張都送，HUD 的 `BossBarWidget` 直接用；`protocol.js` 和 `tally` 一樣不檢查它。
- `finale` 是 `true`／`false`：贏了這一關就是全破（過關條件的 `Objective.finale`，只有第三章頂樓的 `BossObjective` 是 `true`），每張都送。瀏覽器的 `SnapshotStatus` 抄進 `PlayerStatus.finale`，`victory` 時由 `GameClearScreen`（全破）代替 `VictoryScreen`；舊 server 沒送就當 `false`。`protocol.js` 不檢查它。
- `fuel` 是 `[{id, state, by?, x?, z?}]`：這一層每個燃料桶的狀態（`ground`／`carried`／`delivered`／`destroyed`），`by` 是拿著它的玩家 id；`x`、`z` 只在桶子躺在地上、但不在關卡原本的位置時才有（拿著的人倒地，桶子放在那裡，G92；從別層帶來的桶也算），`FuelMirror` 把桶移過去，沒有就放回 marker 的位置。拿著桶的人手上的武器就是 `fuel_barrel`（玩家紀錄的 `weapon`／`slot`／`slots` 照舊，第 8 格），client 的 `WeaponSpecs` 認得它、第一人稱畫 `FuelCanView`；換武器、開槍都由 server 擋（`LoadoutHolder.handsLocked`）。和 `crates` 一樣只在第一張、有變化、或滿 20 張時才送；過關條件不是燃料就永遠不送。瀏覽器用 `net/FuelMirror` 接，交給 `FuelBarrelViews`。`protocol.js` 目前不檢查這兩個欄位的形狀。
- `access` 是 `{keycard, open}`：全隊有沒有拿到第三章的權限卡、電梯開了沒（燃料送滿而且有卡）。過關條件有 `accessStatus`（`fuel_keycard`，第三章一樓和二樓）時每張快照都送，否則不送；舊 client 會忽略。瀏覽器用 `net/AccessMirror` 接，交給 `AccessPropViews`；`AccessMirror.apply` 不是兩個 boolean 的資料就不理，`protocol.js` 不檢查。拿卡和搭電梯沒有新的 action：就是既有的 `pickup`，server 交給過關條件的 interactions；搭電梯時 server 用 `changeLevel` 換層，廣播 `level.changed`。
- 快照的 `kills` 是整場（從第一章起，換樓層、換章都累積，G98）的全隊擊殺；`SessionRoomGame.changeLevel` 把 `RunTally` 交給下一關，重組重來才從 0 算。`stats` 的數字也一樣是整場的。
- `stats` 是 `[{id, kills, revives, downs, weapon}]`：每位玩家這一局的擊殺、救起隊友、倒地次數和最常用武器（`weapon` 是武器 id 或 `null`，G66），只在 `state` 是 `game-over` 或 `victory` 時才送（每張快照都有，直到全隊離開結算），其他時候沒有這個欄位。`protocol.js` 檢查有的話每一筆的形狀；`SnapshotStatus.results` 接，結算畫面一人一欄。
- `focus` 是 marker id 或 `null`：全隊現在該去的地方（`Objective.focus`，每張快照都送，和 `line` 一樣）。`protocol.js` 檢查它是字串或 `null`（沒有這個欄位也可以，舊 server）。`SnapshotStatus` 在自己的關卡裡找這個 marker 當狀態列的距離提示，`net/FocusMirror` 接給 `FocusOutlineViews` 畫外框。
- `huang` 是 `{state, x, z, yaw, rise}`：第三章頂樓老黃的狀態（`state` 是 `hidden`／`rising`／`walking`／`waiting`，`x`／`z` 小數點後 2 位，`yaw`（弧度）和 `rise`（0..1）小數點後 3 位）。過關條件有 `huangStatus`（`boss_rescue`）時每張快照都送，否則不送；舊 client 會忽略。瀏覽器用 `net/HuangMirror` 接，交給 `HuangView`；`HuangMirror.apply` 不是這五個欄位就不理，`protocol.js` 不檢查。HUD 那一行和 E 的提示照舊來自 `line` 和每位玩家的 `offer`；發射就是既有的 `pickup` action，沒有新的 action；`HUANG_RESCUED`／`ROCKET_LAUNCHED` 不轉送。
- `effects` 是 `[{id, kind, x, y, z, radius?}]`：自己在世界裡活一段時間的東西（`ctx.effects`）。`kind` 是 `grenade`（飛行中的手榴彈）、`molotov`（飛行中的汽油彈）、`fire`（燃燒的地面）、`acid`（Boss 吐出、飛行中的腐蝕液）、`acidPool`（腐蝕液的池子，帶 `radius`）；`id` 是 server 給的數字，同一個效果每張都一樣、不會重用；座標照協定取到小數點後 2 位；`radius` 只有效果本身有半徑時才送（燃燒範圍、手榴彈的爆炸半徑）。沒有任何效果時不送這個欄位，表示清單是空的。
- `protocol.js` 檢查：`crates`、`effects` 可以沒有；有的話每一筆都要符合上面的形狀，不然整張快照丟掉。
- `event` 轉送的事件和 `detail`（都是純資料，不送 entity）：`weapon.fired` `{ownerId, weaponId, ammo, reserve, count?, hit: {targetId, hitPart}|null}`、`weapon.reload-started`（多 `duration`）、`weapon.reloaded`、`weapon.round-loaded`、`weapon.changed`、`entity.damaged` `{targetId, sourceId, amount, health, hitPart, kind, weaponId, downed}`（玩家被打到 0 血就是 `downed: true`，玩家沒有 `entity.died`）、`entity.died` `{targetId, sourceId, kind}`、`entity.healed` `{targetId, sourceId, amount, health}`（救起來也是這個）、`enemy.spawned` `{id, type, x, z, wave}`、`enemy.fuse-lit` `{x, z}`（Exploder 點燃引信，瀏覽器在那裡播嘶嘶聲）、`weapon.picked-up` `{ownerId, pickupId, weaponId, droppedId}`、`ammo.refilled` `{ownerId, crateId}`、`item.thrown` `{ownerId, itemId}`、`effect.exploded` `{kind, x, y, z, radius, ownerId}`（`kind` 是 `grenade`、`fuel` 或 `exploder`；Exploder 自爆時 `ownerId` 是那隻殭屍的 id）、`wave.started` `{wave, count}`、`wave.cleared` `{wave, kills}`、`game.state-changed` `{state, wave}`、`game.over`、`game.victory` `{wave, kills}`。`boss.phase-changed` 不轉送：瀏覽器沒有東西聽它，血條第二階段的顏色看快照 `gauge.phase`。

## 選角（M8）

房主按開始之後、遊戲開始之前，每位玩家選一位主角（A、B、C），三個人不能重複。

- **誰決定。** server。`Room` 把「按開始到遊戲開始之間要做什麼」交給一個 `StartGate`（Strategy，`server/rooms/StartGate.js`）：預設的 `StartGate` 什麼都不做，按開始就直接開打（測試和沒有選角的用法都是這個）；`server/main.mjs` 給每個房間一個 `HeroSelectGate`，它讓房間停在 `picking`，直到每個人都選了。
- **搶同一位。** `HeroPicks`（`web/js/game/heroes/HeroPicks.js`，純邏輯，server 和測試共用）一次只處理一則 `pick`：先到的拿到，後到的收到 `hero-taken`。兩個人同時點同一張卡，一定只有一個人拿到。
- **改主意。** 在 `picking` 期間可以再 `pick` 別的角色，原本那位會空出來；也可以 `unpick` 還回去。全員選好後等 3 秒（`HERO_CONFIRM_MS`，`server/main.mjs` 設定）才開始，讓最後一個選的人也來得及取消。
- **看得到隊友在想什麼。** 還沒選的人游標或焦點停在哪張卡就送 `hover`，每個人的名字標籤（`HeroCursors`，座位顏色：藍、黃、綠）跟著移到那張卡上方；選定後標籤填滿、卡片外框換成他的顏色。
- **全員選好。** 最後一個人選完，server 自己開始遊戲（`Room.beginWhenReady`），不用房主再按。
- **不等了。** 房主在 `picking` 時再送一次 `start`：還沒選的人依序拿到剩下的角色，遊戲開始。進入 `picking` 後 1.5 秒內的第二個 `start` 不算數（`FORCE_DELAY_MS`）：那是同一次按鍵（連點、按住 Enter），不然房主手滑一下，整隊就跳過選角了。
- **有上限。** 選角最多 60 秒（`HERO_SELECT_LIMIT_MS`），時間到 `RoomServer.tick` 會呼叫 `Room.settle(now)`，沒選的人拿到剩下的角色，遊戲開始。所以不會因為房主不選也不按、或有人用舊版頁面，整隊卡住。`picking` 期間的 `room` 訊息多一個 `pickSeconds`（上限秒數），選角畫面會把它寫出來。
- **有人離開。** 選角途中按「離開隊伍」會把他的角色空出來；剩下的人如果都選好了就開始。
- **有人斷線。** 房間進入 `picking` 之後，斷線會保留座位和已選角色（`Room.drop`，60 秒）。重新整理或關閉分頁時，`OnlineMode.unload` 只關閉 WebSocket。重新整理後，同一分頁會帶 token 回到原座位；房間還在選角時會回到選角畫面，已開打時會進入原本的遊戲。若玩家還沒選角，隊伍最多等到選角時限，房主也可按「不等了」提前開始。
- **開始失敗。** 關卡載入失敗時房間回到 `lobby`，選的角色清掉，所有人收到 `start-failed`。
- **進不來。** 房間一進入 `picking` 就不再收新成員（`started`）。
- **瀏覽器端。** `NetworkedSession.state` 多一個 `hero-select`；`HeroSelectScreen` 顯示三張只有人像的 `HeroCard`，只回報玩家的動作，不直接碰連線。隊友的模型用他選的角色（`assignHeroes` 讀 `players[].hero`），HUD 隊友那一列的圓形頭像換成那位角色的臉。
- **相容。** 沒有 `HeroSelectGate` 的 server 不會送 `picking`，瀏覽器端就照舊：按開始直接進遊戲，隊友模型照座位順序分配。
- **滑鼠。** 按開始不再鎖滑鼠（要留著點角色卡）。遊戲開始時關卡直接開始，沒有開始畫面；第一次按鍵或點擊（不含 Esc）鎖滑鼠（`OnlineEntry`，G121）。

## 開場過場（C3b）

選角結束到遊戲開始之間，全隊一起看該章的開場過場。

- **播哪一段。** `Room` 向 `Programme`（Strategy，`server/rooms/Screening.js`）問這一關要看什麼：預設的 `Programme` 沒有東西可看（測試和舊用法都是直接開打）；`server/main.mjs` 給 `ChapterProgramme`，章節第一關（`ch1`、`ch2`、`ch3`）播 `web/js/level/chapters.js` 的 `opening`。有東西可看時房間進 `watching`，`Screening` 記誰要跳過、誰看完了。
- **什麼時候開打。** 每個連著線的真人都「要跳過」或「看完」之後。所以一個人跳不掉別人的過場；AI 不用等。離開或斷線的人不等。最多 150 秒（`SCREENING_LIMIT_MS`），時間到 `Room.settle` 直接開打。`watching` 時房主再按 `start` 不算數。
- **瀏覽器端。** `OnlineScreening`（`web/js/play/`）照 `room` 訊息開關過場；`playCutscene` 的 `audience`（Strategy）決定長按空白鍵的意思：單人是直接跳過（`Audience`），多人是送 `skip`（`PartyAudience`），提示上方顯示「XXX 已跳過」。自己先播完就停在最後一格，顯示在等誰。
- **不播的情況。** 全滅後重來；章節內換樓層（`ch3` → `ch3_2f`，`Programme` 只認章節第一關）。
- **換章也播（C3c）。** 贏了一章，`SessionRoomGame.nextChapter` 照舊先把下一章的關卡建好，再呼叫 `Room.watchOpening(level)`：`Programme` 有那一關的過場就進 `watching`（`room` 訊息的 `level` 已是新關，帶 `cutscene`），沒有就照舊直接 `playing`。遊戲已建好但暫停（房間只在 `playing` 時推進它，也不送快照），看完（同上的條件與 150 秒上限）後 `Room.begin` 不重開遊戲，只是繼續（`resuming`）。第二章以後都走同一條路，只看 `chapters.js` 的 `opening`。
  - 瀏覽器：贏的那一頁還停在上一章，收到 `watching` 且 `level` 不同的 `room` 時（`OnlineScreening.holds`）不換頁，直接在這頁播過場（玩家剛按過鍵，聲音放得出來）；房間回到 `playing` 才換頁（reload 到新關並用 token 回座位）。過場中重新整理或斷線重連的人，會在新關那一頁看同一段（沒回報看完或跳過就繼續等），斷線中的人不用等。
  - 章名卡：過場最後一鏡就是章名（例如「第二章　堅守陣地」），換頁後的新關照舊直接開始。
- **部署。** 瀏覽器和 server 要一起更新：舊 server 不認得 `skip`／`watched`，舊瀏覽器不會回報，要等到時間上限。C3c 另外要求兩邊同時更新：舊瀏覽器收到「新關 + `watching`」會直接換頁，看不到過場；新瀏覽器配舊 server 則照舊（換章不播）。
- **影片怎麼載。** 過場的影片一次只抓 3 段（`LoadWindow`，`CutscenePlayer` 建立），照播放順序一段接一段，輪到的段落才拿到網址；排在後面的段落不拖住開場。每段由 `VideoPanel` 用 `retryLoad` 最多試 3 次，每次最多等 4 秒（`DEFAULT_RETRY`，次與次之間隔 0.3 秒；`CutscenePlayer` 的 `retry` 可改）：逾時、`error` 或載完沒有長度都算這次失敗，重試時重設網址並 `load()`；晚到但還在時限內的影片照常播。三次都失敗才放棄：畫面改顯示「無法播放」，console 有 `Cutscene video skipped after 3 tries: <網址>`，那一鏡照常計時。載完之後才發生的 `error` 也算播不出來。過場整個播不出來時 `OnlineScreening` 在 console 寫 `[cutscene] "<名稱>" was not shown (<原因>)`，隊伍照舊不用等。以前所有影片同時抓、4 秒沒到就永久放棄，連線慢（例如 1.5 Mbit/s）時整段開場只剩字幕。`test/VideoPanelLoad.test.js` 鎖住晚到首幀、重試成功與最終失敗。
- **用真的瀏覽器驗證。** Playwright 內建的 Chromium 解不了 H.264，所以 `npm test` 看不到影片。`node tools/playtest/onlineCutscene.mjs [--scenario menu|url|bots|ch2|rejoin|all] [--throttle <Mbit/s>[,<延遲 ms>]] [--trace] [--ws]` 用本機裝的 Chrome（`--channel msedge` 可換 Edge）走完整流程：主選單、多人、開隊、選角、開始，檢查 `watching`、`<video>` 的 `currentTime` 往前、沒有錯誤，再按住空白鍵跳過到 `playing`。它自己在 `--port`（預設 18460，不會碰 8787）開一個 server 並關掉；沒裝 Chrome 就印 `skipped` 後結束。不在 `npm test` 裡。

## 開局安全期（G8r）

選角結束、遊戲開始時，關卡直接開始，玩家要按一下鍵或點擊才拿到滑鼠（`OnlineEntry`，G121）。以前 server 第一步就出怪（實測 0.03 秒），還沒點進去就被打。

- **server。** `server/main.mjs` 給每個 `SessionRoomGame` `startGraceSeconds: START_GRACE_SECONDS`（5 秒，`server/game/StartGrace.js`；測試預設 0）。每次 `start()`（第一次開打、全滅後重來）和每次 `changeLevel`（換樓層、換下一章，網頁會重新載入）都裝一個 `StartGrace`：它把 session 的 director 包成 `HeldDirector`（`web/js/game/HeldDirector.js`，Decorator），session 時間到第 5 秒前不推進 director、也不問它要怪，其餘照常（狀態是 `playing`，玩家能走、撿東西、開槍）。時間到了 director 從頭開始，跟剛開局一樣。
- **快照。** 安全期間每張快照多一個 `grace`（剩幾秒，整數 5…1），結束後就不送。`protocol.js` 不檢查，舊瀏覽器會忽略。
- **瀏覽器。** `SnapshotStatus.graceSeconds` 讀它，`StartCountdownWidget`（`OnlineMode` 加進 HUD）在畫面上方顯示「殭屍出現倒數　5」，還沒按鍵時也看得到。
- **沒擋的。** 關卡目標的計時照走（第二章 180 秒的破解，安全期算在裡面）；目標自己生的敵人（第三章頂樓 boss 的 `ownsSpawning`）不經過 director，不受影響，但它們要玩家走到定點才出現。不等「全員都點進去」：固定 5 秒，server 不知道誰鎖了滑鼠。

## AI 隊友指令（G79）

單機的「跟著我／守在這裡」（G74b，見 GAMEPLAY.md）搬到線上。組長決定：房間裡任何一個真人都可以下令，一次對全部 AI。

- **訊息。** 按 **G**（同一個 `SquadOrderKey`，滑鼠鎖住、不是按住重複的那一下）發 `SQUAD_ORDER_REQUESTED`，`ActionForwarder` 送 `action {kind: "order", seq, at}`（沒有其他欄位）。和其他動作一樣，`NetworkedSession.canAct` 為假（倒地、死亡、被壓住、不在遊戲中）時不送。沒有 AI 的房間也照送，server 不理。
- **server。** `OrderAction`（`web/js/seat/actions/`，在 `ActionRegistry.standard()` 裡）把座位交給 `seat.squadOrder.toggle(seat)`；單機的 AI 座位沒有 `squadOrder`，所以不理。`SessionRoomGame` 有一個 `RoomSquadOrder`（`server/game/RoomSquadOrder.js`），裡面是房間的 `SquadOrder`；`start()` 時用 `squadOrder.botOptions(...)` 把 `BotSquad.forRoom` 的 `createBrain` 包一層 `SquadOrder.equip`，所以每個 AI 大腦都聽同一個指令（和 `LocalSquad` 一樣）。`toggle` 在這些情況回 `null`、什麼都不做：房間沒有 AI、送的人是 AI 座位、遊戲不在 `playing`／`wave-break`、送的人死了／倒地／被壓住、距離上一次切換不到 `RoomSquadOrder.COOLDOWN_MS`（500 ms，整個房間共用：兩個人同時按、或亂送的 client，都不會一直來回切）。換頁中（`reloading`）的人送的本來就被 `SessionRoomGame.action` 擋掉。守點 = 那一刻每個 AI 的 `RemoteController` 位置，照大腦的 `slot` 排（`RoomSquadOrder.spots`）。
- **瀏覽器怎麼知道。** 切換後每個 AI 的 player 物件多一個 `order` 標籤（和 `LocalSquad._tagOrders` 一樣），`SnapshotWriter.hud` 有這個標籤才在那個玩家的紀錄寫 `order`（`hold`／`follow`）。每張快照都帶，所以晚加入、斷線重連、換頁回來的人下一張快照就看到對的狀態。從來沒人下令的房間快照一個位元都沒變。`SnapshotStatus` 把它抄進 `mates[].order`（和單機 `PlayerStatus` 一樣），`OnlineMode` 加的 `SquadOrderWidget` 照單機的方式顯示「AI 隊友：守在這裡」／「AI 隊友：跟著我」。`protocol.js` 不檢查這個欄位，舊瀏覽器忽略它。
- **換關、重來。** 和單機每一頁重新開始一樣，每次 `start()`（開局、全滅後重來）都是新的 `RoomSquadOrder`（跟隨）；`changeLevel` 接手新的一層的 `squadOrder`，所以換樓層、下一章都回到跟隨，新的 player 物件也沒有 `order` 標籤。
- **模擬器。** `tools/sim` 的大腦現在也包了 `SquadOrder`，但沒有人送 `order`，指令一直是跟隨，結果不變（`--level ch2 --runs 3 --teammates 2 --seed 7` 改前改後除了 `wallMs` 一字不差）。

## 全滅後重來

組長決定：多人的「重新開始」回到組隊畫面，等大家都按準備才開始。

- **房間狀態。** `playing` →（遊戲結束後有人送 `regroup`）→ `regroup` →（全員 `ready`）→ `playing`。進 `regroup` 時 server 呼叫 `RoomGame.end` 結束那一局（不再送快照），隊伍編號、成員、角色（`StartGate` 的選角）都保留；`end` 之後馬上問 `RoomGame.startOver(room)` 下一局在哪一關（預設是原本的 `room.level`；`SessionRoomGame` 回房主選定的起點 `room.startLevel`，不屬於故事的關卡留在原地，G106），寫進 `room.level` 再廣播 `room`。全員準備好後 `Room.begin()` 再呼叫同一個 `RoomGame` 的 `start`，從 `room.level` 重新開始，不播過場、不再選角。重新開始失敗時所有人收到 `start-failed`，房間留在 `regroup`、準備清空，可以再按一次準備。
- **誰決定能不能重來。** `RoomGame.finished`（預設 false）；`SessionRoomGame` 是 `session.canRestart`，也就是全滅或過關的結算畫面。還在打的時候送 `regroup` 收到 `not-over`。
- **誰準備好了。** server 的 `ReadyCheck`（`server/rooms/ReadyCheck.js`，純邏輯）。全員是指房間裡所有成員，斷線保留中的位置也算：他回來前不會開始。
- **離開和斷線。** `leave`、保留期過了、斷線（`Room.drop`）都會把那個人從準備名單拿掉。離開後如果剩下的人都準備好了，遊戲直接開始。斷線的人重連回來看到的是同一個房間，要再按一次準備。
- **房主。** `regroup` 時 `start` 回 `regrouping`，不能跳過準備。第一次開始還是房主按開始（→ 選角），沒有改。
- **新成員。** `regroup` 也不收新成員（`started`）。
- **一局的狀態。** `SessionRoomGame.end` 會換一個新的 `SnapshotWriter`、清掉 `levelFlow`；`start` 清掉還沒處理的換關（`pendingLevel`）和 `reloading`。`tickCount` 不歸零，瀏覽器的 input `seq` 也繼續往上數（同一條連線），新的 `RemoteController` 照收。已經清掉的路障（`cleared`）在 `startOver` 清空：從選定起點重來，路障都回來。
- **瀏覽器。** 結算畫面的「重新開始」送 `regroup`，收到 `state: 'regroup'` 的 `room` 後，`OnlineHost` 用同一條連線建新的 `OnlineMode`（和換編號時一樣）。`NetworkedSession.state` 多一個 `team-regroup`（沒有快照、房間是 `regroup`），這時顯示 `ReadyRoomScreen`：每個人都有「準備／取消準備」，座位標「準備好了」。全員準備好後和第一次開始一樣：`starting` → 第一張快照 → 點一下進入遊戲。`room.level` 和這一頁不一樣時（推進到其他章節或樓層後全滅），每一頁照換關的路走：`onLevel` 存票、載入選定的起始關卡、用票 `join` 回原座位（`regroup` 時座位也會保留到重連期限），在新的一頁看到準備畫面；還停在結算畫面的隊友也一起被帶過去。`room.level` 沒變時，還停在結算畫面的隊友收到 `regroup` 的 `room` 不會被拉走，要自己按重新開始。「回到主畫面」送 `leave`。

## 斷線重連（G8i）

- **token。** 每個位置在加入時拿到一個 rejoin token（`RejoinTokens`：128 bit 亂數、base64url，22 個字元），只放在那個人自己的 `room` 訊息裡。換連線回來 token 不變。
- **保留位置。** 遊戲開始後連線斷了（socket close），`RoomServer.disconnect` 不再讓人離開，而是 `Room.drop` 把位置保留 60 秒（`REJOIN_GRACE_MS`）：同一個玩家 id 留在 `GameSession` 裡，血量、武器、位置都不動；沒有 input 進來所以站在原地（殭屍照樣打得到他，隊友照樣能救），手上的救援放開（`RoomGame.memberAway`）。名單裡那個人多 `away: true`，其他人照常玩。大廳裡斷線照舊等於離開。
- **拿回位置。** 新連線送 `join` 帶同一個 `code` 和 `token`，`Room.reclaim` 把位置還給他（`RoomGame.memberBack`：`RemoteController.resume` 把 `ack` 歸零到 −1，新連線的 `seq` 可以從 1 重新數），接著每個人收到新的 `room`，他馬上收到快照。舊連線 server 還沒發現斷掉時（TCP 半開）也一樣能拿回，舊連線被靜靜踢出房間；這時也算新連線（先 `memberAway` 放開舊連線按著的救援／E，再 `memberBack` 把 `ack` 歸零、解除換關後的 `reloading`），重新載入的網頁從 seq 1 數起也照樣能動。
- **過期。** `RoomServer.tick` 每步呼叫 `Room.expire(now)`：超過期限的位置當作離開（`memberLeft`，從 session 拿掉）；token 跟著失效，之後再帶它加入就是 `started`。全部位置都過期，房間刪掉。主動按離開（`leave`）是馬上離開，不保留。
- **瀏覽器。** `NetClient` 記下最後一則 `room` 的 `token`，斷線重連後自動送的 `join` 會帶上；`OnlineMode` 收到重連後的 `room` 時把 `PoseReconciler`、`InputSender` 重設，下一張快照把玩家放回 server 上的位置，編號沒變所以 HUD、音效、開火都不用重建。`OnlineHost` 用 `RejoinTickets` 把 `{code, token}` 存在 sessionStorage `net:rejoin`（限同一分頁，儲存被擋時無法記票）。按離隊或在結算畫面按「回到主畫面」會送出 `leave`、釋放座位並清票，網址的 `join` 也用 `history.replaceState` 拿掉（`TeamLinks.left`），之後重新整理或單機走樓梯換頁都不會再加入那一隊；加入失敗也會清票。

## input 頻率限制（G8n）

`SessionRoomGame` 在每個 `RemoteController` 前面放一個 `InputThrottle`：距離上一則套用的 input 不到 1/60 秒（`MIN_INPUT_INTERVAL_MS`）的 input 不馬上做 `CollisionWorld.move`，而是變成「待處理」那一則（新的蓋掉舊的，`seq` 比較小的不會蓋掉比較大的）；每次 tick 開始前、和這個玩家的 `action` 處理前（因為瀏覽器動作前會補送姿勢，要用它瞄準）把待處理的套用。所以最新的一則一定會套用、最多晚一步，而不管 client 送多快，一秒最多套用約 60 + 30 則。input 帶的是絕對位置，跳過中間的不會少走路，`ack` 直接跳到套用的那則。

## 手感

1. **自己的移動零延遲。** 瀏覽器照舊用 `PlayerController` 算移動，送 `input` 給 server。server 用 `RemoteController` 收下位置，檢查移動距離不超過一個跟著時間累積的額度（`MoveBudget`）：每過一秒多「速度 × 1.5」公尺（最多存 1 秒份），另有 0.5 m 寬限，用掉後約 1 秒補滿；額度只隨 server 時間增加，所以送再多則 input 也跑不快。也檢查碰撞和腳的高度（`FeetCheck`）；不合理就夾回去，並在快照裡給正確位置，client 看到差距超過 1 m 才拉回。
2. **別人和殭屍用補間。** `SnapshotBuffer` 存最近約 1 秒的快照，畫面時間 = 估計的 server 時間 − 100 ms，在前後兩張快照之間線性補間（角度走最短的方向）。缺快照時最多往前外插 250 ms，之後停在原地。
3. **開槍倒回時間。** server 每一步把殭屍位置存進歷史（約 1 秒）。收到 `fire` 時，把殭屍暫時放回 `at − 100 ms`（client 看到的時間）的位置做命中判定，再放回去。倒回最多 250 ms，超過就用 250 ms。
4. **本地先播回饋。** 槍聲、火光、後座、彈殼在本地按下去就播；傷害數字、殭屍死亡、子彈數以 server 為準。
5. **頻率。** 模擬每秒 30 步（`update(1/30)`），快照每秒 20 次，input 每秒 30 次。快照只送離任何玩家 60 m 內的殭屍。

G113 的隊友命中、AI 攻擊限制與傷害由伺服器上的 `GameSession` 和共用武器邏輯裁定。開火時隊友使用伺服器最近接受的位置，殭屍沿用上述倒回。隊友受擊、倒地和治療沿用現有的傷害事件與快照。

## server 實作（G8d）

`server/game/` 裡的類別，房間開始後才建立；server 不 import three.js。

- `SessionRoomGame extends RoomGame`：`server/main.mjs` 的 `createGame` 每個房間建一個。開始時讀 `web/levels/<level>.json`，`p1`～`p3` 站在關卡的 `spawns.players[0..2]`（不夠就用最後一個），呼叫 `createSession()` 再 `start()`；讀檔失敗或沒有出生點就丟錯，房間收到 `start-failed` 留在 lobby。`tick(dt)` 把真實經過的時間累積成固定的 1/30 秒步，快照每 50 ms 一張（每秒 20 張；一步是 33 ms，所以三步裡送兩張，落在第 2、3、5、6… 步）。計時器晚了最多一次補 5 步，其餘丟掉。
- `RemoteController`：每個玩家一個，`input` 收進來就處理，不等下一步。`seq` 不比上一個大就整則忽略；`ack` 是最後處理的 `seq`。允許的距離來自 `MoveBudget`（token bucket，單位公尺）：每則 input 抵達時，依和上一則抵達的間隔（最多算 1 秒）補進 `PLAYER_SPEED.sprint × speedMultiplier × 間隔 × 1.5`，這部分最多存 1 秒份（網路卡住後一次到的一串 input 不會被夾）；另外的 0.5 m 寬限池用掉後每秒補 0.5 m、最多 0.5 m。移動先扣累積的距離、再扣寬限，扣的是碰撞之後實際走的距離。所以任何一段時間 T 內最多走「速度 × 1.5 × T + 1 秒份 + 0.5 m + 0.5 m/s × T」，和送多少則 input 無關（以前每則都給 0.5 m，每秒 300 則就能多跑 150 m/s）。超過就沿原方向縮短，再用 `CollisionWorld.move` 走一次，所以穿不過牆。`session.canMove` 是 false 或 `session.isRooted(id)` 時只改視角不移動。`pitch` 夾在 ±65°。
  - **速度與體力。** server 替每個玩家跑一份 `Stamina`（和瀏覽器同樣的數字，多 0.5 秒寬限防網路延遲）。每則 input 依「步調」（`PACES`）判斷額度：`input.sprint` 為 true 且體力允許 → `sprint`（衝刺速度 × 1.5、存 1 秒份）；沒帶 `sprint` → `walk`（走路速度 × 1.2、存 1 秒份）；體力耗盡中 → `winded`（走路速度 × 1.0、只存 0.3 秒份，所以喊衝刺也只能走路）。衝刺的體力按走的距離 ÷ 衝刺速度扣（所以 input 到達的時間抖動騙不了），其他時間算休息。休息時間記成一筆流水帳：抖動讓這則多出一點休息、下一則衝刺的時間又比經過的時間長，多算的衝刺從之後的休息扣回，所以體力一放開就回的設定下，抖動不會變成免費的衝刺；一跳扣 `jumpCost`。站著按住衝刺不扣也不多給額度。一直宣稱衝刺的作弊者，一段時間內最多比「有體力就衝、沒體力就走」的誠實玩家多約一成。
  - **腳的高度。** `FeetCheck` 用和瀏覽器 `Footing` 同樣的 `FOOTING` 數字：回報的 `y` 先夾在 0～（站著的面 + 0.85 m）、離箱頂不到 0.02 m 就貼上去；身體用這個高度做碰撞，所以太高的箱子照樣擋、`visible:false` 的邊界牆永遠擋；離地時必須跟著跳躍拋物線（起跳面 + 4.6t − 6.5t² + 0.3 m），停在半空會被壓回地面。走出箱子邊緣（離開時沒有往上）算掉落，只跟著落下拋物線（離開的高度 − 6.5t² + 0.3 m），所以一直回報箱頂高度的身體不會在空中走；離開後 0.1 s 內回報往上升的，還是當成從邊緣起跳。站在箱子上是合法的，不會被拉回。起跳那一則扣體力。
  - 已知限制：落地一則再跳可以交替「貼地／半空」，最多比真的連跳多懸空一點；殭屍仍只在地面走（見 GAMEPLAY.md）。
- `fire` 是扣一次扳機：server 發一次 `FIRE_REQUESTED`，武器自己的冷卻決定有沒有射出去。自動武器按住時，client 每次本地扳機會發射就送一則 `fire`（最多和 input 一樣每秒 30 次）。
- 動作：`ActionRegistry` 依 `kind` 找處理類別。`fire`、`secondary` 先用這個玩家最後接受的姿勢填 `ctx.aim`；`fire` 在 `ShotRewind` 裡判定：殭屍暫時放到 `EnemyHistory` 在 `at − 100 ms` 的位置（最多倒回 250 ms，不會超過現在），判定完放回去。`pickup`、`secondary` 先把玩家位置同步成最後接受的座標。`revive` 呼叫 `session.revives.hold(id, holding)`。`order` 交給 `RoomSquadOrder`（見〈AI 隊友指令（G79）〉）。
- 有人離開（或斷線保留的位置過期）：那個玩家從 `ctx.players` 拿掉並 dispose，放開救援，其他人繼續玩；最後一個人離開時 Session dispose。斷線還在保留期間的玩家留在 session 裡（見「斷線重連」）。
- `input` 先經過 `InputThrottle`（見「input 頻率限制」），再交給 `RemoteController`。
- **AI 隊友（G51）。** `SessionRoomGame` 開始時用 `BotSquad.forRoom` 替每個 `bot: true` 的座位建一個 `TeammateBrain`（`web/js/bots/`，和 G50 的模擬玩家同一套，見 SIM_PLAYTEST.md），身手用 `room.botSkill`（G80，`SessionRoomGame.botOptionsFor(room)` 蓋過 `bots.skill`；`changeLevel` 把 `botSkill` 一起交給新的一層，所以換樓層、下一章都不變；沒有 `botSkill` 的假房間，例如模擬器，照舊用 `bots.skill`）。每一步 `step()` 先跑 `squad.update`：大腦決定按什麼，`BotSeat` 送出和瀏覽器一樣的 `input`／`action`，進 `SessionRoomGame.input()`／`action()`，所以 `InputThrottle`、`RemoteController`（速度、牆、體力）、`ActionRegistry`、`ShotRewind` 照常檢查，沒有另一套規則。`sendSnapshots` 不替 AI 組快照。`changeLevel`（換樓層、下一章）把新的一層的 squad 帶過來並重新接到真的 room，而且 AI 不放進 `reloading`（沒有網頁要重新載入）。`memberLeft` 把 AI 從 squad 拿掉，`end` 清掉 squad。AI 和真人一樣算進人數：殭屍數量、Boss 血量都數 `ctx.players`；真人全倒、AI 還站著時遊戲繼續（沒有人有正的血量才 GameOver）。
- 測試：`test/SessionRoomGame.test.js` 用真的 `RoomServer` 加假連線跑完整流程，並用 `web/js/net/protocol.js` 的 `parseServerMessage` 檢查每一則送出的訊息。

## 倒地呼救（G114）

- 倒地時按滑鼠左鍵送出 `action { kind: 'help', seq, at }`。`help` 只需要共用欄位。`HelpAction` 以連線座位的玩家 id 發出呼救請求，`DownedHelp` 確認遊戲仍在進行、玩家已倒地，並在伺服器依每位玩家各自計算 1 秒冷卻。AI 座位不發出呼救。
- 伺服器向房內玩家廣播 `event { name: 'player.shouted-help', detail: { ownerId, x, z } }`。`x` 和 `z` 是伺服器在接受請求時記下的呼救位置，取到小數點後 2 位。呼救者收到同一事件後聽到置中的聲音，其他玩家依自己的視角和呼救位置聽到左右聲道定位，音量隨距離衰減至 45 m 時為零。單機使用相同的判定、事件與音效。

## 瀏覽器端（G8e）

- **開關。** `?play=1&server=ws://host:port` 才有連線功能；`web/js/net/ServerConfig.js` 的 `DEFAULT_SERVER_URL` 是空字串，部署後可以填上預設 server（網址參數優先）；由 game server 自己送出的網頁不用參數（見「部署」）。只收 `ws:`／`wss:`。沒設定 server 時連線程式完全不載入，單機和以前一樣。
- **開始畫面。** 有 server 時單機的開始按鈕不變，下面多一區：名字（存在 localStorage `net:player-name`，讀不到就不記）、「建立隊伍」、4 碼編號和「輸入編號加入」（只收 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`，小寫自動轉大寫）。錯誤碼都有中文說明（`teamErrors.js`）。網址加 `&join=CODE` 會自動加入；隊伍玩的關卡和網頁不同時，先保留連線組隊，等開場結束開始遊戲後再載入那個關卡（遊戲中或重來房間的重連則直接載入）。建立隊伍前可選第 1／2／3 章（預設是目前網頁所屬的章；網頁不在任何一章時用網頁的關卡）；選的章和網頁不同時，網頁先換到那一章的第一關（`CreateIntent` 存在 sessionStorage），載好後才送 `create`，因為 lobby 裡的房主一斷線房間就會被刪掉。組隊房間顯示章節，「複製邀請連結」複製 `?play=1&level=<關卡>&join=<編號>`（`TeamLinks.invite`），剪貼簿不能用時改用 `execCommand('copy')`，再不行就把連結顯示在欄位裡選起來。
- **隊伍房間。** 大字顯示編號（可複製）、名單（p1～p3 的顏色和遠端玩家膠囊一樣，房主後面標「（房主）」）、開始和離開。開始按鈕只有房主看得到（`NetworkedSession.isHost`、`SnapshotStatus.isHost`），其他人的提示是「等房主開始」；房主離開後新房主收到 `room` 就會出現按鈕。`start-failed`、`not-host` 顯示在房間裡，可以再按。斷線時 `ConnectionScreen` 顯示「正在重新連線」；重連後帶 token 回到原本的位置（見「斷線重連」），server 拒絕（保留期已過、房間不見）就顯示原因，按鈕回開始畫面。重新加入後 `room.you` 可能換了編號（例如 p2 斷線、p1 離開，p2 回來變成 p1），這時 `OnlineHost` 用同一條連線重建 `OnlineMode`，HUD、音效和開火都換成新編號。
- **模式。** `installGameplay` 用 `ModeSwitch` 在 `LocalMode`（瀏覽器裡跑 `GameSession`）和 `OnlineMode` 之間切換（Strategy，`GameMode`）。`OnlineMode` 不建 `GameSession`：
  - `PlayerController` 照舊每格算移動，`InputSender` 每秒送 30 次姿勢；`PoseReconciler` 拿 snapshot 的位置和同一個 `ack` 送出的姿勢比，差超過 1 m 才直接拉回（第一張 snapshot 把玩家放到 server 的出生點）。動作送出前先補送一次姿勢，因為 server 用最後收到的姿勢瞄準。自己的 `rooted`（倒地、死亡、正在包紮）和 `speed`（腎上腺素等速度倍率）照 snapshot 套到 `PlayerController`，所以本機走法和 server 的檢查一致，包紮時不會一直被拉回。
  - `PlayerCombat` 照舊發 `*_REQUESTED`，`ActionForwarder` 轉成 `action`。開火用 `FireCadence` 控制：每按一下送一次，自動武器按住時每「冷卻 + 8 ms」（最多每秒 30 次）再送一次。裝彈中不送，只有一發一發裝的槍（左輪、霰彈槍，spec 的 `firesDuringReload`）已經裝進至少一發時照送，由 server 中斷裝彈再開槍（G133）。槍和近戰在本機立刻播槍聲、槍口火光、後座力和第一人稱動畫（本機 `weapon.fired`，`hit: null`）；server 回來的同一槍改成 `net.shot-confirmed`，只用來顯示命中標記，傷害數字、擊殺都等 server。投擲物和治療物不預測。
  - 畫別人用 `SnapshotBuffer` 在 `clock.now() − 100 ms` 取樣：殭屍用和單機一樣的 `createEnemyBox`，隊友是依編號上色的膠囊加名字。server 的 `event` 由 `NetEventTranslator` 用同樣的事件名稱發到網頁的 bus，需要 entity 的地方放 `EntityStandIns`（從各殭屍類別的 prototype 建，`instanceof` 和聲音的類別對照照常可用），所以單機的音效、HUD 元件、爆炸效果不用改。隊友的 `weapon.fired` 照常發成 `weapon.fired`，`TeammateWeaponSounds` 用 `ownerId` 從插值後的快照找隊友位置，在那裡播他那把武器的槍聲（左右聲道跟著自己的 yaw，60 m 外聽不到）；自己的槍已經在本機播過，server 回來的那一槍是 `net.shot-confirmed`，不會再播一次。`event` 的 `detail` 不用加欄位。
  - 隊友音效（G8o）：`TeammateWeaponSounds` 讀取插值後的武器和位置，用 `teammate:<id>` 分別播放電鋸循環聲。手持電鋸時播怠速聲，每次 `weapon.fired` 讓切割聲延長 0.2 秒。每格依位置調整音量與左右聲道，音源持續播放。切換武器、倒地、離開或斷線時停止對應循環聲，本機斷線或退出模式時停止所有循環聲，重連後依快照恢復。隊友的 `weapon.reloaded` 照位置播放換彈聲，本機換彈由 `WeaponSounds` 播放。沿用既有協定。
  - HUD 讀 `SnapshotStatus`（`PlayerStatus` 的子類別）：血量、彈藥（`reserve: null` 有彈匣時是無限備彈）、波次、擊殺、道具欄、隊友、倒地／救人、腳下的東西，自己的彈數會先扣掉還沒被 server 確認的子彈。
  - 地上的槍位置來自關卡 marker，上面放什麼只看 snapshot 的 `pickups`（`PickupMirror`）。
  - 彈藥箱位置來自關卡的 `ammo` marker，能不能用只看 snapshot 的 `crates`（`AmmoCrateMirror`，形狀和 `AmmoCrateField` 一樣，交給同一個 `AmmoCrateViews`）；第一張有 `crates` 的快照之前都當作可以用（舊 server 不送）。冷卻中的箱子外框變暗、不閃。
  - 手榴彈、汽油彈和燃燒的地面：`SnapshotBuffer` 也插值 `effects`（照 id 配對，沒有就是空的），`EffectMirror` 每格把插值後的清單變成 `EffectViews` 讀的 `ctx.effects`（同一個 id 同一個物件，有在動的才有 `velocity`，所以飛行中會轉、停下來不轉）。效果和別人一樣晚 100 ms 畫，爆炸閃光是 `effect.exploded` 事件，會比畫面上的手榴彈早一點點。
- **重開。** GameOver／Victory 的「重新開始」（或 Enter）讓同一隊回到房間，大家按準備後從房主選定的起始關卡重來（見「全滅後重來」）；「回到主畫面」離開隊伍。
- **燈光預算。** 能連線的網頁（`play=1` 且有 server）建場景前用 `LightBudget` 把 `alarm.light.count` 降到 1（第二章原本 3 盞），線上每格還要多畫遠端玩家和插值。
- **Online exits and obstacles** (`installLevelFlow`): server-owned interactions, transitions and snapshots; see G8k below.
- 除錯：`&debug=1` 時 `window.__netDebug` 有 `state()`、`start()`、`aimAt(x, z, y)`、`fire()`、`leave()`。

## 部署

- **一個 port 包辦。** `npm start`（`node server/main.mjs`）同一個 port 給網頁、`GET /health` 和 WebSocket，雲端只要分享一個 https 網址，網頁連同一個 origin 的 `wss://`。環境變數 `PORT`（預設 8787）、`HOST`（預設 `0.0.0.0`，雲端要聽所有介面）。
- **HTTP。** `server/http/`：`StaticFiles`（只讀、只服務 `web/` 和 `art/`，和 `tools/serve.mjs` 一樣的路徑，因為網頁讀 `../art/`；擋 `..`、隱藏檔、`:`、`\0`，連結和 8.3 短檔名會再用真實路徑檢查一次；`Content-Type` 照副檔名；`Cache-Control: no-cache`，每個檔案另有 `ETag`（大小＋修改時間的弱驗證碼）和 `Last-Modified`，瀏覽器帶 `If-None-Match`／`If-Modified-Since` 回來沒變就回 `304` 不送內容，部署新版後下一次載入就拿到新檔；文字類（html、js、css、json、svg、gltf、md、txt、wasm，1 KB～16 MB）依 `Accept-Encoding` 回 gzip 並加 `Vary: Accept-Encoding`，壓縮結果由 `ContentCoding.js` 的 `GzipCache` 記在記憶體（上限 64 MB，同檔同版本只壓一次），圖片、音訊、影片、`.glb` 不再壓；影片的 `Range`、`HEAD` 行為不變；`tools/serve.mjs` 的 `no-store` 開發伺服器完全不加這些）、`HttpApp`（只收 GET／HEAD，依序找第一個符合的 `Route`）、`Route` 的子類別 `HealthRoute`（`/health` → 200 `ok`）、`RedirectRoute`（`/` → `/web/index.html?play=1`，請求的參數接在後面，例如 `/?join=ABCD`）、`StaticRoute`、`ServerTaggedPage`。`createGameHttp()` 把它們組起來；`WsTransport.attach(httpServer)` 讓 `ws` 共用那個 http server（任何路徑的 upgrade 都收）。`WsTransport.listen(port)` 仍然可以單獨開一個 port（測試用）。`tools/serve.mjs` 用同一組 `StaticFiles`／`HttpApp`，但服務整個 repo、`no-store`、不加標記。
- **網頁怎麼知道 server 在哪。** game server 送出的 `web/index.html` 由 `ServerTaggedPage` 在 `</head>` 前加 `<meta name="coop-server" content="same-origin">`；`ServerConfig.pageServerUrl(document, location)` 看到這個標記就用網頁自己的 host：https 頁面用 `wss://host/`，http 用 `ws://host/`（雲端 TLS 在 proxy 結束，server 看到的是 http，所以由瀏覽器依 `location` 決定）。普通靜態主機沒有這個標記，`pageServerUrl` 回 `DEFAULT_SERVER_URL`，不發任何請求去探測。優先順序：`?server=` > 頁面標記 > `DEFAULT_SERVER_URL`。沒有 `play=1` 時這些都不看，畫面不變。
- **雲端。** `Dockerfile`（node:22-slim，`npm ci --omit=dev`，只複製 `server/`、`web/`、`art/` 和 package 檔）。`fly.toml`：東京 `nrt`，`auto_stop_machines = "off"`、`min_machines_running = 1`（房間在記憶體裡，機器停了隊伍就沒了），`/health` 檢查。`render.yaml`：新加坡，`healthCheckPath: /health`；免費方案閒置約 15 分鐘會休眠，示範前先開一次。步驟見 README「線上多人」。
- **量延遲。** `node tools/net-latency.mjs <ws-url> [count]` 用協定的 `ping`／`pong` 連續量 `count` 次（預設 20），印出 RTT 的 min、median、p95、max，和用最快那次估的時鐘差（server − 本機，算法同 `ServerClock`）。統計在 `tools/net/LatencyStats.js`。
- 本機開發也可以照舊：`npm run serve` 開靜態網頁、另外 `npm start`，網址加 `?play=1&server=ws://localhost:8787`。

## 拆分

見 `TODO.md` 的 G8a～G8m。相依：G8a、G8b、G8c 可以同時做；G8d 要等 G8a、G8b；G8e 要等 G8c、G8d；G8f 部署準備之後，G8m 實際部署和實測最後。

## Online level flow (G8k)

- `action {kind: "interact", seq, at, holding: boolean}` is a held-E heartbeat every 100 ms. No target or position is accepted in this action. The server uses the seat's accepted `RemoteController` pose and advances `RoomLevelFlow` at 30 Hz. Release, blur/pointer unlock, away seats, downing, rooted items, lost range and revive priority cancel clearing; a missing heartbeat expires after 350 ms.
- Exit markers use the existing `to_<level>` convention; only `block_<exit id>` colliders are clearable. Reach is 1.6 m from the block AABB and clearing takes 2.5 s continuously. Clearing removes collision for every seat and invalidates navigation walkability. The server broadcasts `event level.block-cleared {level, exitId}`. Cleared keys belong to the room, survive return visits and are never read from browser storage.
- An armed unblocked exit requires E inside its marker radius. One member moves the whole room; any downed teammate prevents departure. Arrival at the reciprocal marker uses its yaw and stays disarmed until the player steps out. Without a reciprocal exit, normal per-seat spawns are used. Destination preparation failure reports `level-failed` and retains the original session; step out and re-enter to retry.
- The server broadcasts `event level.changed {level, from}`, changes `room.level` and announces the room. The browser saves the existing rejoin ticket, reloads that level and reclaims its seat. Away seats move with the room and rejoin into its current level. Tokens and player IDs remain unchanged. Until a seat comes back on its new connection, the server ignores its `input` and `action` messages: the old page keeps sending previous-floor poses (and a held E) until it reloads, and they would overwrite the arrival pose or travel back.
- Snapshots include optional `level`, `cleared: string[]` (current-level `<level>:<exit id>` keys), and per-viewer `flow: {exitId?, kind?: "exit", progress} | null`. These full states restore collision, visuals and the interaction prompt after reconnect, independently of one-shot events. Frames for another level are ignored during navigation.
- Each player's `CarryOverState` preserves health, selected slot and weapon-specific rounds/reserve/stacks/battery. Destination waves, enemies, effects, pickup contents, ammo-crate cooldowns and temporary buffs start fresh. Single-player automatic exits, local persistence and carry-over remain unchanged; leaving online restores the browser's prior local block state.
- Validation: `npm.cmd test` (579 passing); all eight ch2 walk-only before/after PNGs compare `same`. Captures are outside the repository.
