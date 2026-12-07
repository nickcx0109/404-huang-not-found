# 快轉模擬試玩（G50）

不開瀏覽器、不畫畫面，用 Node 直接跑一關很多次，讓「模擬玩家」照人的限制去玩，看這關難不難、玩家卡在哪、在哪裡死。一關幾十次只要幾秒，調數值前後各跑一次就能比較。

## 怎麼跑

```
node tools/sim/run.mjs --level ch1 --runs 10 --skill normal
```

| 選項 | 預設 | 意思 |
|---|---|---|
| `--level ch1\|ch2\|ch3` | `ch1` | 哪一關 |
| `--runs N` | `10` | 跑幾次；第 i 次用 seed `seed + i` |
| `--skill novice\|normal\|expert` | `normal` | 模擬玩家的程度（見下面〈技術設定檔〉） |
| `--players 1..3` | `1` | 幾個模擬玩家一起玩 |
| `--teammates 0..2` | `0` | 幾個 AI 隊友（G51）跟在模擬玩家後面；`--players` 加 `--teammates` 最多 3。模擬玩家在這裡扮演「真人」 |
| `--seed N` | `1` | 第一次的亂數種子；同一個 seed 一定重播出同一局 |
| `--max-seconds S` | `600` | 遊戲時間超過這麼久還沒結束就算 `timeout` |
| `--out file.json` | 無 | 另外把每一局的完整紀錄和總結寫成 JSON |
| `--quiet` | 關 | 不印每一局那一行，只印總結 |

選項錯了會印一行原因和用法，結束碼 2。

## 它怎麼跑（為什麼可信）

- **跟線上 server 同一套遊戲。** 用 `server/game/SessionRoomGame`（裡面是 `createSession()` 建出來的 `GameSession`），固定每步 1/30 秒，時鐘是假的，所以能用 CPU 最快的速度快轉。勝利後不接下一章（`progression.next` 回傳 null）。
- **模擬玩家只能按鍵。** 每一步 `PlayerBrain` 回傳一個 `BotCommand`（WASD、Shift、視角、左右鍵、R、E、數字鍵），`BotSeat` 把它變成跟瀏覽器一模一樣的 `input`／`action` 訊息送進 `SessionRoomGame.input()`／`action()`。所以速度、穿牆、體力都由 server 的 `RemoteController` 照常檢查，不能瞬移、不能直接改狀態。開槍的 `at` 比現在晚 100 ms，抵消 server 的開槍回溯（瀏覽器畫的殭屍是 100 ms 前的位置，模擬玩家看到的是現在的）。
- **只看得到畫面上看得到的東西（`Perception`）。** 前方視錐左右各 51°（垂直 fov 70° 換算的水平半角）、霧的距離用關卡的 `horde.fogDistance`（沒有就 30 m）、牆擋得住視線（從眼睛 1.7 m 打到目標身體 0.6 和 0.9 高度兩條線，有一條沒被擋就算看到，所以矮掩體後面的頭看得到）。背後只「聽得到」4 m 內的東西。地上的武器、彈藥箱也要看到才知道。
- **反應要時間（`Awareness`）。** 新出現的殭屍要過了反應時間才會被「注意到」；已經在打的時候反應快一點（`alertReaction`）。看不到之後記得 2 秒。
- **轉頭有速度上限（`AimMotor`）、瞄準有誤差（`SkillProfile.sampleAimError`）。** 誤差是常態分布（最多 3σ），距離越遠、邊走邊打越大；每開一槍重新抽一次。準心穩到 `aimTolerance` 以內才扣板機，半自動槍不會點得比 `clicksPerSecond` 快。
- **偶爾分心。** 分心時手還按著原本的方向鍵，但不開槍、不換槍、不撿東西。
- **體力用完只能走。** `BotSeat` 自己有一條跟瀏覽器同規格的體力條；server 也會檢查。
- **亂數全部有種子。** session 的 `rng`、每個模擬玩家的亂數都從 seed 衍生；遊戲裡少數直接用 `Math.random` 的地方（散彈擴散、血花），工具在跑的時候暫時換成有種子的版本，跑完換回來。

## 模擬玩家的腦（類別）

全部在 `web/js/bots/`，不碰 DOM、不 import three.js，G51 已經放到 server 上用，單機的 AI 隊友（G70）也用同一套。`BotSquad` 在 `web/js/bots/`（`server/game/BotSquad.js` 只是一行 re-export，因為瀏覽器拿不到 `server/`）。

| 類別 | 做什麼 |
|---|---|
| `PlayerBrain` | 每一步：每 0.1 秒用 `Perception` 看一次 → 照優先順序問每個行為要不要接手 → 跑目前的行為 → 跑反射（換槍、換彈）→ 轉頭。回傳 `BotCommand`。 |
| `BotBehaviour`（繼承 core `State`）| 行為就是狀態機的狀態，各自實作 `wants(brain)` 和 `update(dt, brain)`，沒有大 switch。 |
| `BoardBehaviour` | 站在目標標記裡（ch1 的 `car`）就按 E。 |
| `HealBehaviour` | 血量 ≤ `healAt`、身上有繃帶、6 m 內沒殭屍：切到繃帶（6）、按左鍵、站著等它包完。 |
| `EngageBehaviour` | 有注意到、看得到、射程內的殭屍：轉過去、開槍；太近就後退（`keepDistance`），最近的殭屍還很遠（`pushDistance`）就邊打邊往目標走；拿近戰武器就走過去打。 |
| `InvestigateBehaviour` | 只聽到背後有東西：停下來轉頭看。 |
| `LootBehaviour` | 看過的武器、繃帶、腎上腺素、彈藥箱在 `lootRadius` 內、附近沒威脅、而且用得上（查表 `SLOT_WANTS`），就走過去按 E。 |
| `AdvanceBehaviour` | 沒別的事：沿著路線往目標走（體力夠就跑）。 |
| `WeaponChoiceReflex`／`ReloadReflex` | 主武器 → 手槍 → 特殊 → 近戰，拿還能用的；彈匣空了換彈，附近沒威脅且彈匣低於 `tacticalReloadAt` 也先換。 |
| `LevelGoals` | 目標種類 → 目標類別的註冊表：`board`／`reach` → `RouteGoal`（沿 `horde.route` 走到標記），`hold`／`hack` → `HoldGoal`（站到標記旁），其他 → `SurviveGoal`（原地活下去）。 |
| `Navigator` | 直線走得到就直走，不然用 `PathFinder.findPathInto` 繞，取直線可達的最遠點；卡住會側移一下再重算。 |
| `TeammateBrain`（G51） | 繼承 `PlayerBrain`，換掉 behaviours／reflexes 的清單：`rescue`、`revive`、`heal`、`engage`、`investigate`、`loot`（綁繩）、`follow`；沒有 `board`。 |
| `BlastSafety`（G71、G72） | 已點燃的 `Exploder` 的爆炸碰得到隊友或自己就不朝牠開槍（沒點燃的照打）；射線會先打中、而且爆炸碰得到隊友或自己的燃料桶也不開槍。`TeammateBrain` 用 `targetFilter`／`aimGuard` 掛上，`PlayerBrain` 沒有。 |
| `ClearLineBehaviour`（G72） | 唯一能打的殭屍被危險的桶擋住時，面向它橫向走，直到線通了。 |
| `TeamAwareness`（G51） | AI 對隊友的認知：跟哪個真人（黏性 5 m）、誰倒地、誰被壓、他在不在走。 |
| `FollowGoal`（G51） | 取代關卡目標：目標點在跟隨對象背後，`canFinish` 永遠是 false。 |
| `FollowBehaviour`／`ReviveBehaviour`／`RescuePinnedBehaviour`／`LeashedLootBehaviour`（G51） | 跟隨（擋路會讓開、站著時一個顧前面一個顧後面）、救倒地的人（按住 `revive`）、打壓住隊友的撲擊者（繼承 `EngageBehaviour`）、只撿離跟隨對象 8 m 內的東西（繼承 `LootBehaviour`）。 |
| `ObjectiveHandsReflex`（G51） | 關卡目標的零件會回應 E 的時候把 `interact` 清掉：AI 不能替人完成目標。 |
| `BotSquad`（`web/js/bots/`，G51；單機 G70 也用） | 一個房間的 AI 座位：每個一個 `TeammateBrain` 加 `BotSeat`，共用一個尋路預算，`update(dt)` 在 `SessionRoomGame.step` 的第一行。 |
| `BotSeat`／`SessionSeatView` | 送訊息的那一端／模擬玩家自己的「畫面」（自己的位置、血量、體力、武器，加上給 `Perception` 過濾的殭屍和物品）。 |

`SessionSeatView` 為 AI 多了 `mates()`（其他座位的位置、視角、倒地、被壓）和 `objectiveOffered()`（關卡目標會不會回應 E）。

工具本身在 `tools/sim/`：`SimRun.mjs`（跑一局）、`SimRecorder.mjs`（聽 session 的事件記錄）、`SimSummary.mjs`（彙整）、`run.mjs`（指令）。

## 技術設定檔（`SkillProfile`）

角度是弧度、時間是秒、距離是公尺。`normal` 是要拿真人試玩資料來校正的那一組。

| 數值 | novice | normal | expert | 意思 |
|---|---|---|---|---|
| `reactionSeconds` ± `reactionJitter` | 0.45 ± 0.12 | 0.25 ± 0.06 | 0.18 ± 0.04 | 看到新殭屍到開始處理 |
| `alertReaction` | 0.8 | 0.6 | 0.5 | 已經在打時，反應時間乘這個 |
| `aimBase` + `aimPerMeter` × 距離 | 0.05 + 0.0025 | 0.022 + 0.001 | 0.008 + 0.0004 | 瞄準誤差 1σ |
| `movingAimScale` | 1.8 | 1.5 | 1.3 | 邊走邊打誤差乘這個 |
| `turnRate` | 2.6 | 5 | 8 | 每秒最多轉幾弧度 |
| `aimTolerance` | 0.07 | 0.035 | 0.02 | 準心離目標多近才開槍 |
| `clicksPerSecond` | 2.5 | 4 | 6 | 半自動槍每秒最多點幾下 |
| `headshotShare` | 0 | 0.25 | 0.6 | 瞄頭的比例（其他瞄胸口） |
| `distractionPerSecond` / `distractionSeconds` | 0.08 / 1.2 | 0.03 / 0.8 | 0.01 / 0.5 | 每秒分心的機率／分心多久 |
| `engageRange` | 16 | 24 | 30 | 多近的殭屍會停下來打 |
| `keepDistance`（`backpedal`） | 0（不退） | 4 | 5 | 殭屍比這近就後退 |
| `pushDistance` | 18 | 9 | 7 | 最近的殭屍比這遠就邊打邊前進 |
| `sprintFrom` | 0 | 0.35 | 0.5 | 體力條剩多少才再開始跑 |
| `healAt` | 25 | 45 | 55 | 血量低於多少用繃帶 |
| `lootRadius` | 6 | 12 | 16 | 偏離路線多遠的東西值得去撿 |
| `tacticalReloadAt` | 0 | 0.3 | 0.5 | 沒威脅時彈匣低於多少先換 |

要試別的數字不用改檔案：`SkillProfile.get('normal').with({ reactionSeconds: 0.3 }, 'slow')` 再傳給 `runOnce({ skill })`。

## 輸出

### 終端機

每一局一行（`--quiet` 關掉），最後是總結：

```
ch1 · normal · 1 player(s) · 10 runs
  clear rate      10%  (victory 1, defeat 9, timeout 0)
  clear time      mean 101.13 s, median 101.13 s
  progress        mean 69% of the route
  deaths          mean 0.9 per run
  route tenths       0   10   20   30   40   50   60   70   80   90  (% from start)
  deaths at          0    0    0    0    1    2    3    1    2    0
  seconds in         6    8   11    7   15   13   12   25   22    6
  damage taken       0    0    2    3   19   22   24   12   11    0
  most damage     60-70% of the route
  kills           mean 80.8
  shots / rounds  mean 311.4 / 311.4, reloads 23.2
  heals / ammo    mean 0.1 heals, 0.3 ammo box refills, 3.4 pickups
```

- **clear rate**：勝利的比例；括號是勝利／失敗／超時的次數。
- **clear time**：只算勝利的局，遊戲時間（秒）。
- **progress**：隊伍走到路線的幾成（最遠的那個人；勝利算 100%）。
- **deaths at**：每一段（路線每 10%）死了幾次，加總所有局。
- **seconds in**：隊伍在這一段花了幾秒（平均；沒走完這一段的局不算，全沒走完印 `-`）。
- **damage taken**：在這一段平均挨了多少血。
- **most damage**：挨最多血的那一段。
- **shots / rounds**：開槍次數／用掉的子彈（近戰揮擊算開槍不算子彈）；reloads 是換彈次數。
- **heals / ammo**：用了幾次治療、彈藥箱補了幾次、撿了幾樣東西。

### `--out` 的 JSON

`{ options, summary, runs }`。`summary` 就是上面那些數字（欄位名稱：`clearRate`、`outcomes`、`meanClearSeconds`、`medianClearSeconds`、`meanProgress`、`meanDeaths`、`deathsBySegment`、`meanSegmentSeconds`、`meanDamageBySegment`、`worstSegment`、`meanDamageTaken`、`meanKills`、`meanShotsFired`、`meanRoundsUsed`、`meanReloads`、`meanHealsUsed`、`meanAmmoRefills`、`meanPickups`）。`runs` 每一局一筆：

| 欄位 | 意思 |
|---|---|
| `level`、`seed`、`skill`、`players` | 這局的設定 |
| `outcome` | `victory`、`defeat`（全隊倒下，遊戲結束）、`timeout` |
| `seconds` / `clearSeconds` | 遊戲時間；勝利才有 clearSeconds，否則 null |
| `progress` | 路線走到幾成（0–1） |
| `deaths` / `deathEvents` | 血量歸零的次數；每次 `{ player, time, progress }` |
| `damageTaken` | 總共挨的血 |
| `healthCurve` | `{ p1: [100, 100, 87, …] }`：每個玩家從 0 秒起每秒一次的血量 |
| `reachedAt` | 11 個數字：隊伍第一次走到 0%、10%…100% 的時間（沒到是 null） |
| `segmentSeconds` | 10 段各花幾秒（由 reachedAt 相減；沒走完是 null） |
| `damageBySegment` / `worstSegment` | 每段挨的血／挨最多的那段（0–9，沒挨血是 null） |
| `kills` | 殺了幾隻 |
| `shotsFired` / `roundsUsed` / `reloads` | 開槍、用掉子彈、換彈次數 |
| `healsUsed` / `healed` | 治療幾次／補了多少血 |
| `ammoRefills` / `pickups` | 彈藥箱補彈次數／撿到的武器 `{ player, weapon, time }` |
| `behaviourSeconds` | 每個行為各佔多少秒（`advance`、`engage`、`heal`…）：看模擬玩家把時間花在哪 |
| `stuck` | 導航判定卡住的次數（多的話是路線或碰撞有問題） |
| `wallMs` | 這局實際跑了幾毫秒 |

## 用真人試玩資料校正 `normal`

`normal` 要代表「第一次玩、會玩 FPS 的同學」。拿到真人試玩資料後：

1. **收資料。** 每個人玩 ch1 至少一次，記下：過關沒、過關時間、在路線哪裡死（或在哪裡差點死）、結束時的血量、撿了幾樣東西、有沒有用繃帶。5 個人以上比較有意義。
2. **跑模擬。** `node tools/sim/run.mjs --level ch1 --runs 50 --skill normal --out normal.json`。
3. **依序對齊（一次只動一組數字，動完重跑）：**
   1. **過關率**和**死在哪**：差最多的通常是火力。模擬太弱 → 降 `aimBase`／`aimPerMeter`、提高 `clicksPerSecond`；太強 → 反過來。死的位置太早，看 `damage taken` 那段是不是殭屍太快衝到臉上 → 調 `reactionSeconds`、`keepDistance`。
   2. **過關時間**和**每段秒數**：模擬太慢 → 降 `engageRange` 或 `pushDistance`（少停下來打）、降 `sprintFrom`（多跑步）；太快 → 反過來。
   3. **血量曲線**和**治療次數**：真人比較常包紮 → 提高 `healAt`。
   4. **撿東西次數**：調 `lootRadius`。
4. **記下來。** 把真人數字、改了哪個值、改前改後的總結寫進交接文件，`SkillProfile.js` 裡 `normal` 的數字改成新的。novice／expert 照比例跟著動，維持三級分得開（novice 過關率明顯低於 normal、expert 明顯高）。

`SkillProfile.with()` 可以在不改檔案的情況下先試：寫一個小 script 對同一批 seed 跑幾組候選數字，挑最接近真人的那組。

## 目前的結果（2026-12-05，ch1，單人）

| 程度 | 10 局過關率 | 平均進度 | 平均擊殺 | 主要死在 |
|---|---|---|---|---|
| novice | 0% | 41% | 約 14 | 20–60%，多半在 40–50% |
| normal | 10%（1 局，101 s） | 69% | 約 81 | 40–90%，挨最多血在 60–70% |
| expert | 80%（平均 121 s） | 96% | 約 72 | 只死 2 次（60–70%、80–90%），挨最多血在 60–70% |

三個人（`--players 3`，normal）2 局都過關，約 66 s。

## AI 隊友（G51）

`--teammates` 讓同一個 `SessionRoomGame` 多幾個 `bot: true` 的座位，由房間自己的 `BotSquad` 在 `game.step()` 裡驅動，跟線上一模一樣；模擬玩家（`PlayerBrain`）仍由 `SimRun` 驅動，在這裡扮演「真人」。跟模擬玩家的差別：AI 跟著人走、救倒地的人、打壓住隊友的撲擊者、不完成關卡目標（見 GAMEPLAY.md〈G51 AI 隊友〉）。

隊友大腦的行為清單在 G74b 多了 `hold`（只有單機給了指令物件 `SquadOrder` 的大腦才會想做），`revive`／`rescue` 換成 `LeashedReviveBehaviour`／`LeashedRescueBehaviour`（名字不變，沒有指令物件時就是原本的行為），所以 sim 的結果不變。G79 起 `SessionRoomGame` 的大腦也都包了房間的 `SquadOrder`（線上可以下令），但 sim 沒有人送 `order`，指令一直是跟隨，守點的行為不會發生，結果仍然不變。

- **效能預算（每一步、每個房間，最多 2 個 AI）。** 尋路：整隊共用一個 `PathBudget(1)`，`Navigator` 被拒絕就沿用舊路線，`FollowGoal` 的目標點每 0.5 秒或對象移動 2 m 才換；視線 raycast：每個 AI 每 0.1 秒看一次、兩個 AI 錯開一步、`Perception` 每次最多對最近的 12 隻打 raycast（`maxSightChecks`）；不替 AI 組快照。
- **量到的數字**（開發機，ch1，`--max-seconds 60`，`wallMs / (秒 × 30)`）：`--teammates 0` 每步 0.060 ms，`--teammates 2` 每步 0.115 ms（兩次重複 0.114／0.116），多約 0.055 ms，遠低於 1 ms 的目標（這個差包含 AI 讓場上殭屍變多的成本）。
- **`--out` 多的欄位**：`teammates`（AI 數）、`teammateBehaviourSeconds`（AI 各行為的秒數加總）、`teammateRevives`（AI 救起人的次數）、`teammateDistance`（每秒取樣 AI 離最近的模擬玩家的距離，平均）、`teammateDeaths`、`teammateStuck`。另外每一局都有 `fuelBlasts`（炸掉的燃料桶數，第三章）和 `aiFuelBlasts`（其中是 AI 的子彈打炸的；G72 實測：`--level ch3 --runs 5 --teammates 2` 每局炸 2～4 個、AI 打炸 0～4 個，守規則前後數字完全一樣，因為炸的時候旁邊沒有人）。隊伍數字（`deaths`、`damageTaken`、`progress`…）只算模擬玩家，不含 AI。
- **結果**（2026-12-07，normal，1 個模擬玩家 + 2 個 AI，同一批 seed）：

| 關 | AI | 局數 | 過關率 | 模擬玩家平均死亡 | 備註 |
|---|---|---|---|---|---|
| ch1 | 0 | 10 | 60% | 0.4 | 平均 138 s |
| ch1 | 2 | 10 | 100% | 0 | 平均 104 s；AI 離人平均 6.1 m；AI 時間：follow 101 s、engage 88 s、loot 18 s |
| ch2 | 0 | 5 | 0%（只會走到標記旁守著，全部死亡） | 1.0 | |
| ch2 | 2 | 5 | 100% | 0 | 平均 180 s（模擬玩家到標記旁守著，AI 幫忙守） |
| ch3 | 0 | 5 | 0% | 1.0 | |
| ch3 | 2 | 5 | 0%（5 局活到 600 s 逾時，沒有死亡結局） | 0.2 | AI 平均救起人 0.6 次、AI 自己倒下 0.4 次 |

  所以加了 AI 並沒有因為殭屍變多而變難：模擬玩家死得更少。ch3 沒有過關是因為模擬玩家不會玩燃料目標（`SurviveGoal`），AI 也刻意不完成目標。

## 限制

- **ch2／ch3 還不會玩目標。** ch2（`hack`）只會走到標記旁邊守著，不會操作駭入；ch3（`fuel_keycard`，繼承 `fuel`）沒有對應的目標類別，只會原地求生。兩關的 `progress` 都是 0，有意義的只有存活時間、擊殺、血量曲線。要加的話寫新的 `LevelGoal` 子類別、在 `LevelGoals.standard()` 註冊，不用改 `PlayerBrain`。AI 隊友不需要目標，每一關都跟著人走（`FollowGoal`）。
- **模擬玩家（`PlayerBrain`）還是不會救人；AI 隊友（`TeammateBrain`）會。** 兩者都不丟投擲物、不用腎上腺素、不用右鍵（`secondary`）。多人模擬時沒有 `--teammates`，隊友倒地沒有人會去救。
- **不會用 `interact`（樓梯那類按住 E 的關卡流程）。**
- **治療很少用。** 模擬玩家要 6 m 內沒殭屍才包紮，ch1 屍潮很密，常常找不到空檔。這比較像真人還是太保守，要拿試玩資料判斷。
- **`Math.random` 是工具端暫時換掉的。** 遊戲碼裡直接呼叫 `Math.random` 的地方（散彈、血花）因此可以重播；若之後遊戲碼改用 session 的 `rng`，工具端的替換就可以拿掉。
- **路線只量 `horde.route`。** 沒有 route 的關卡用出生點 → 目標標記的直線。
