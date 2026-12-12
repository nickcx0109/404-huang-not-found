# 關卡資料格式

一個關卡就是一個 `web/levels/<名稱>.json`。裡面只有玩法資料（碰撞、出生點、出怪點、機位）和「這裡要放什麼道具」的名稱，沒有任何顏色或模型檔路徑。外觀由 `PropFactory` 依道具名稱決定，顏色、霧、燈光由 `art/style/palette.json` 決定，所以換外觀不需要改這個檔。

## 執行

```
node tools/serve.mjs
```

打開 <http://localhost:8080/web/index.html?level=test>（氣氛樣板：<http://localhost:8080/web/index.html?level=mood&preset=medium>）。`level` 是檔名去掉 `.json`，只能用英數字、`-`、`_`。

## 座標

- 單位公尺，+Y 朝上，地面是 y = 0。
- 角度都是「度」。`yaw` 0 朝 -Z，正值往左轉（從上往下看是逆時針）：`yaw: 90` 朝 -X，`yaw: -90` 朝 +X。`pitch` 正值往上看。
- 道具模型的慣例和 SCENE_PIPELINE.md 一樣：正面朝 -Z、原點在底部中心。

## 欄位

```jsonc
{
  "version": 1,
  "name": "test",              // 選填，預設用檔名
  "title": "Skeleton test room", // 選填
  "palette": "default",        // 選填，氣氛區塊的名稱：palette.json 裡的，或 art/style/chapters/<名稱>.json；不寫就用 default
  "manifests": ["common", "ch2"], // 選填，這一關可以用哪幾份資產清單（art/manifest/<名稱>.json）裡的模型
  "propSets": ["common", "ch2", "ch1"], // 選填，這一關要載入哪幾組灰盒替身（common、ch1、ch2、ch3、ch3_access）；不寫就全部載入

  "bounds": { "x": 0, "z": 0, "w": 30, "d": 30 },

  "colliders": [
    { "id": "wall_n", "x": 0, "z": -14.75, "w": 30, "d": 0.5, "h": 3 },
    { "id": "beam", "x": 0, "z": -1, "w": 5.5, "d": 0.5, "h": 0.4, "y": 2.4 },
    { "id": "fence", "x": -10, "z": 8, "w": 4, "d": 0.3, "h": 2, "visible": false }
  ],

  "props": [
    { "name": "crate", "collider": "crate_a" },
    { "name": "generator", "collider": "generator" },
    { "name": "debris", "x": -9, "y": 0, "z": -9, "rotY": 30, "scale": 1 },
    { "name": "road", "x": 0, "y": 0, "z": 0, "size": [6, 0.04, 120] }
  ],

  "spawns": {
    "players": [ { "x": 0, "z": 10, "yaw": 0 } ],
    "zombies": [ { "id": "north", "x": 0, "z": -13, "r": 2 } ]
  },

  "bookmarks": [
    { "name": "spawn", "pos": [0, 1.7, 10], "yaw": 0, "pitch": 0 },
    { "name": "overview", "pos": [9, 6.5, 12], "lookAt": [-1, 0.5, -3] }
  ]
}
```

（上面的 `//` 註解只是說明，實際的檔案是純 JSON，不能有註解。）

### `colliders`（必填）

軸對齊的碰撞盒（AABB），不能旋轉。座標都是關卡座標（世界座標），被旋轉的道具，collider 照它轉好之後在地上占的範圍來寫。

| 欄位 | 必填 | 說明 |
|---|---|---|
| `x`, `z` | 是 | 盒子中心在地面上的位置 |
| `w`, `d`, `h` | 是 | X 方向寬度、Z 方向深度、高度，都要大於 0 |
| `y` | 否 | 盒子底部的高度，預設 0。底部在 1.8 m 以上的盒子（例如橫樑）玩家可以從下面走過 |
| `id` | 否 | 給 `props` 對應用，不能重複。不寫會自動叫 `c0`、`c1`… |
| `visible` | 否 | 設成 `false` 就是看不見的空氣牆，只有碰撞 |

### `props`（必填，可以是空陣列）

看得到的東西。只影響外觀，**不會產生碰撞**；要擋人就另外寫一個 collider，再用 `collider` 指過去。

| 欄位 | 必填 | 說明 |
|---|---|---|
| `name` | 是 | 道具名稱，由 `PropFactory` 對應到 mesh |
| `collider` | 否 | 這個道具代表哪一個 collider 的 `id` |
| `x`, `z` | 有 `collider` 時可省略 | 位置；省略時放在 collider 的中心 |
| `y` | 否 | 底部高度，預設 0（有 collider 時預設是 collider 的 `y`） |
| `rotY` | 否 | 繞 Y 軸旋轉的角度，預設 0 |
| `scale` | 否 | 等比例縮放，預設 1 |
| `size` | 否 | `[寬, 高, 深]`，灰盒替身要畫多大。不寫就用 collider 的大小，也沒有 collider 就是 1 m。沒寫 `footprint` 時，`size` 也會決定碰撞範圍（見下面規則），所以 `size` 比 collider 大時碰撞也會跟著變大 |
| `footprint` | 否 | 道具還沒轉 `rotY`、還沒乘 `scale` 時實際畫出來占的盒子，座標以道具自己的原點（底部中心，也就是 `rotY` 轉的軸）為準。兩種寫法：`[寬, 高, 深]` 是以原點為中心、從地面往上；`{"min": [x, y, z], "max": [x, y, z]}` 可以偏一邊，給繞底邊翻倒、不對稱的道具用（例如 `ch3_desk_flipped`、`ch1_barrier_fallen`、`mood` 的 `car_wreck`）。只在和 `size` 不同時寫，只影響碰撞，見下面規則 |
| `collision` | 否 | 只能寫 `"oriented"`，而且要有 `collider`。碰撞盒不能旋轉，轉了斜角（不是 90 的倍數）的道具（例如 ch2 的廢車）用一個盒子包住會多出空氣牆；寫了這個，碰撞改成把道具的模型（`footprint`）切成最多 0.7 m 見方的格子、每格一個盒子（`ObliqueSlices`），貼著車身。要配上道具的 `footprint`（模型實際範圍）才準。`LevelData.collisionBoxes` 不變，實際碰撞用的是 `LevelData.solidBoxes`。檢查貼合程度用 `node tools/level/propfit.mjs --level ch2` |

規則：

- 沒有被任何道具指到的 collider，會直接畫成 collider 大小的灰色方塊（灰盒）。
- 被道具指到的 collider 不再另外畫，由那個道具負責外觀。
- 被道具指到的 collider，實際碰撞會自動放大到也包住那個道具畫出來的範圍：用 `footprint`（沒有就用 `size`，再沒有就用 collider 的大小）乘上 `scale`、轉 `rotY` 之後的外框，放在道具的 `x`、`z`、`y`。碰撞只會比寫的 collider 大，不會變小，所以已經照轉好的範圍寫的 collider 不受影響。例如 1.8 × 4.2 的車轉 28°，碰撞會是約 3.56 × 4.55。`LevelData.colliders` 仍是檔案裡寫的樣子（外觀照它畫），放大後的盒子在 `LevelData.collisionBoxes`，`CollisionWorld` 和出生點檢查用的是後者。模型的實際大小 Node 端不知道（伺服器和瀏覽器都只讀關卡檔），所以模型比 `size`（或 collider）大的道具要把模型的 `footprint` 抄到道具上：數值記在 `art/manifest/*.json` 那個資產的 `footprint`（從 GLB 量的，往外取到毫米），`test/ModelFootprints.test.js` 會檢查 manifest 包住 GLB、每個用模型的道具轉好、縮放後都在碰撞盒裡。例如 ch2 的 `truck_wreck`、`van_wreck`、`car_parked`；`car_wreck` 的 `size` 本來就比模型大，不用抄。
- 每個道具照這個順序決定外觀：**模型**（`web/assets/models/<name>.glb`，要這一關的 `manifests` 裡有一份把它標成 `ready`，而且檔案載得到）→ **灰盒替身**（`web/js/props/` 裡註冊的）→ **灰色方塊**。模型壞掉或不見只會退回下一種，關卡照常能玩，console 會有一行警告。模型有自己的實際大小，`size` 和 collider 的大小只影響替身。
- `PropFactory` 不認得的名稱會退回成灰色方塊：有 `collider` 就畫成那個 collider 的碰撞盒（`LevelData.collisionBoxes` 裡那個，沒放大時就是寫的大小和位置；不套 `rotY`），看到的就是會撞到的，沒有就畫 1 m 的方塊。所以可以先把之後要用的名稱（`barricade`、`guard_booth`…）寫進去，等模型做好再換，碰撞不用動。
- 目前有灰盒替身的名稱，大小用 `size`，沒有就跟著 collider。新的替身加在**自己那一章**繼承 `PropSet` 的檔案裡（`static builders` 的 `name: builder`），由基底統一註冊；一個名稱只能由一個檔案擁有。
  - `web/js/props/CommonProps.js`（共用）：`crate`（方塊）、`pillar`（圓柱）、`road`（路面，要給 `size`）、`building`、`low_wall`、`fence`、`car_wreck`（廢車）、`car_parked`（停著的車）、`truck_wreck`、`van_wreck`、`street_lamp`。
  - `web/js/props/Ch1Props.js`：`tree`（枯樹）、`escape_car`（尾燈會亮的車，用 palette 的重點色）。
  - `web/js/props/Ch2Props.js`：`mvidia_gate`（大門）、`mvidia_sign`（發光招牌，不要 collider，`size` 是 `[板寬, 字高, 厚度]`）、`gate_panel`（門禁面板）、`guard_booth`、`shop_terminal`（場景裝飾終端機）、`sandbags`、`barricade`、`warning_light`（警示燈，給 `size` 就立在那麼高的桿子上，`rotY` 是光一開始照的方向）、`hq_wall`、`street_lamp_lit`（還亮著的路燈，用法同 `street_lamp`；`rotY` 不是 90 的倍數的那幾盞會閃）、`ch2_far_glow`（街尾遠處的火光，`size` 是 `[寬, 高, -]`，不要 collider）、`ch2_ground_mist`（地面低霧，`size` 是 `[寬, -, 深]`，一關放一個）。
  - `web/js/props/Ch3Props.js`：還沒有。
  - `test_crate` 沒有替身，只有模型（流程測試用，在 test 關卡）。
- `warning_light` 只有關卡裡**排在最前面的幾個**有真的燈（數量是 palette 的 `alarm.light.count`），其餘只有發光的燈罩。動態燈上限 4 盞（含手電筒），要調整就改 palette，不用改關卡。

### `spawns`（必填）

| 欄位 | 說明 |
|---|---|
| `players[]` | 至少一個。`x`、`z` 必填，`yaw` 選填（預設 0） |
| `zombies[]` | 可以是空陣列。`x`、`z` 必填；`r` 是出生區半徑（預設 1）；`id` 選填 |

出生點落在碰撞盒裡面時，載入會在 console 出現警告。

### `bookmarks`（必填，可以是空陣列）

具名機位，給截圖和檢查用。`name` 只能用英數字、`-`、`_`，不能重複。

| 欄位 | 必填 | 說明 |
|---|---|---|
| `pos` | 是 | `[x, y, z]`，相機位置（站著的視角 y 用 1.7） |
| `lookAt` | 二擇一 | `[x, y, z]`，相機看向的點 |
| `yaw`, `pitch` | 二擇一 | 直接給角度；`pitch` 可省略 |
| `fov` | 否 | 垂直視角（度），不寫就用預設的 70 |

在走動模式按 `B`，console 會印出目前位置的機位 JSON，可以直接貼進來。

### `markers`（選填）

具名的玩法位置：地上的武器和道具點、彈藥箱、目標、防守點，之後的檢查點、燃料桶放置點也放這裡。只是資料，不會畫出東西（`debug=1` 時畫成青色方框）。

| 欄位 | 必填 | 說明 |
|---|---|---|
| `type` | 是 | 種類，例如 `weapon`、`objective`、`post` |
| `x`, `z` | 是 | 位置 |
| `id` | 否 | 不能重複，不寫會自動叫 `m0`、`m1`… |
| `r` | 否 | 範圍半徑，預設 1 |
| `yaw` | 否 | 朝向（度），預設 0 |
| `item` | 否 | 這個點給的東西，英數字、`-`、`_`。`type: "weapon"` 用它指定地上的槍：`rifle`、`shotgun`、`smg`、`revolver`；不寫就每局隨機 |

程式用 `level.markersOfType('objective')` 取。

地上的槍：`{ "id": "gun_left_post", "type": "weapon", "x": -6.8, "z": 6.4, "r": 1.2 }`，位置固定、每局隨機一把；要固定哪一把就加 `"item": "rifle"`。`r` 是撿得到的距離（從玩家身體邊緣算）。只有 `play=1` 會畫出來（地上的槍加亮色邊框），寫了沒註冊的 `item` 會在開始玩的時候報錯。

### 出口與擋路的障礙物（`exit` marker）

一個 marker 的 `type` 是 `exit`、`id` 是 `to_<關卡名稱>` 時，玩家走進它的範圍（`r`）就會載入那一關，例如第三章一樓的 `to_ch3_2f`。到了另一關，玩家會站在指回來的那個出口（`to_<原本的關卡>`）上，面向它的 `yaw`；剛到的出口要先走出去再走回來才會再觸發。

只能來、不能回去的路（例如第三章二樓，上來之後不能再下一樓）用 `type` 是 `arrival`、`id` 是 `from_<來的那一關>` 的 marker：從那一關過來的玩家站在這裡、面向它的 `yaw`，但站在上面不會換關。

出口前面可以先擋住：放一個 `id` 是 `block_<出口的 id>` 的 collider（例如 `block_to_ch3_2f`），並讓一個道具綁在它上面。這個 collider 還在的時候出口不會動；玩家站在旁邊按住 `E` 約 2.5 秒，collider 會被移除、綁在上面的道具會隱藏。清掉的障礙物在同一個瀏覽器分頁裡會被記住，回到這一關時不會再出現。

程式在 `web/js/level/`：`LevelFlow` 是規則（不依賴 DOM，測試在 `test/LevelFlow.test.js`），`installLevelFlow` 接上按鍵、提示和換關。沒有出口的關卡不受影響。

### `objective`（選填）

這一關怎樣算過關，例如第二章：

```json
"objective": { "type": "hold", "seconds": 180, "label": "GATE OPENS IN", "goal": "HOLD THE GATE UNTIL THE LOCK OPENS" }
```

| 欄位 | 必填 | 說明 |
|---|---|---|
| `type` | 是 | 種類，在 `web/js/game/objectives/Objectives.js` 註冊：`hold` 撐過 `seconds` 秒就勝利（畫面顯示倒數）；`hack` 同樣撐過 `seconds` 秒就勝利，但畫面顯示破解進度條（第二章），`label` 寫語系鍵（如 `objective.hackGate`）；`reach` 有站著的玩家走進 `marker` 就勝利；`board` 站在 `marker` 裡按 E 才勝利（第一章上吉普車） |
| `seconds` | `hold` 要 | 要撐多久（秒），正數 |
| `label` | 否 | 畫面上倒數前面的字，預設 `HOLD OUT` |
| `goal` | 否 | 開始畫面的副標題 |
| `line` | 否 | `reach`、`board`：HUD 最上面那一行的字串表 key，取代殭屍數 |
| `marker` | `board` 要 | `reach`、`board`：`objective` 標記的 id，用它的位置和 `r` |
| `focusProps` | 否 | 指引外框（G60／G61）：`{ "<marker id>": { "prop": "<道具名>", "scale": 倍數, "strength": 0..1, "beacon": true } }`，意思是「目標 marker 是這個 id 時，描這個道具的藍色穿牆外框」。`scale`（外框放大倍數）、`strength`（不透明度倍率，預設 1）、`beacon`（道具上方加一根藍色細柱，遠看用）都可省略；同一個道具有幾筆時，以第一筆的 `scale`／`strength` 為準。只在 `play=1` 畫 |
| `outline` | 否 | `board`：要描藍色高光邊框的道具所綁的 collider id，例如第一章的 `escape_car_38` |

第一章：

```json
"objective": { "type": "board", "marker": "car", "outline": "escape_car_38", "goal": "chapter.ch1.goal", "line": "status.findCar" }
```

不寫就是無限波次，撐到全滅為止。

### `stream`（選填）

守點關卡（第二章）的持續生怪：殭屍一直從 `spawns.zombies` 的出生區出來，沒有波次、沒有波次之間的休息。由 `StreamDirector` 讀，數字檢查在 `StreamSettings`。沒有 `horde` 也沒有 `stream` 的關卡用波次表；兩個都有時 `horde` 優先。

| 欄位 | 說明 |
|---|---|
| `maxAlive` | 同時活著的上限（1～40），到了就先不生 |
| `perExtraPlayer` | 每多一位玩家加這麼多上限（選填，預設 0，總數最多 40） |
| `spawnInterval` | 每隻之間隔幾秒 |
| `types` | 各種殭屍的相對權重：`walker`、`runner`、`tank`、`exploder`、`pouncer`，至少一個大於 0 |

```json
"stream": { "maxAlive": 14, "perExtraPlayer": 3, "spawnInterval": 1.4,
            "types": { "walker": 60, "runner": 28, "tank": 4, "exploder": 8 } }
```

第三章一、二樓（`ch3`、`ch3_2f`）也用 `stream`，比第二章（14、3、0.14）輕：一樓 `maxAlive` 8、`perExtraPlayer` 2、`spawnInterval` 2.2（走位背桶比較慢，要有喘息的空間）；二樓（G94，只找權限卡）12、2、1.4。想再調輕或調重，只改這兩個關卡檔的這一行。頂樓（`ch3_roof`）是 Boss 戰，由 `BossObjective` 出怪，不放 `stream`。

### `ambush`（選填）

固定的殭屍群（第一章，G54）：幾群站在路上，玩家走近才放出來、站著不動，有人靠近才整群醒來追人，死光就不再補。要和 `horde` 一起寫（疊在隨機生怪上面，由 `LayeredDirector` 處理；沒有 `horde` 會被忽略並出警告）。數字由 `AmbushSettings` 檢查。

| 欄位 | 說明 |
|---|---|
| `spawnDistance` | 玩家離這群中心多近就放出來（m）；要大於 `horde.fogDistance`（放出來時在霧外）、小於 `horde.reclaimDistance` |
| `wakeDistance` | 群裡任何一隻離玩家這麼近，整群就醒（m）；要小於 `spawnDistance` |
| `patience` | 一群開始放之後，放不出去（被看到、人數滿了）超過幾秒就丟掉剩下的 |
| `perExtraPlayer` | 每多一位玩家，每群多這個比例的殭屍（0.25＝多 25%） |
| `groups[].id` | 群的名字，不能重複 |
| `groups[].marker` 或 `groups[].at` | 群的中心：關卡 `markers` 裡的 id，或 `[x, z]`，擇一 |
| `groups[].radius` | 殭屍站在中心這個半徑（m）內，最大 20 |
| `groups[].count` | 單人時幾隻，1～24 |
| `groups[].wakeDistance` | 選填，這群自己的醒來距離 |
| `groups[].types` | 選填，這群的種類權重；不寫用 `horde.types` |

```json
"ambush": { "spawnDistance": 46, "wakeDistance": 18, "patience": 12, "perExtraPlayer": 0.25,
            "groups": [ { "id": "camp", "at": [0, -46], "radius": 6, "count": 5, "types": { "walker": 85, "runner": 15 } } ] }
```

### `bounds`（選填）

可活動範圍的矩形（中心 `x`、`z`，大小 `w`、`d`），玩家走不出去。不寫的話，用所有 collider 和出生點的範圍往外加 2 m。地板會比這個範圍多鋪 60 m，邊緣藏在霧後面。

### 其他欄位

不認得的欄位會被忽略。

## 驗證

`LevelData` 載入時會檢查整個檔案，一次列出所有問題（例如 `colliders[3].w: must be > 0`、`props[1].collider: unknown collider id "x"`），顯示在頁面上，並寫進 `window.__error`。

## 網址參數

| 參數 | 說明 |
|---|---|
| `level=<名稱>` | 讀 `web/levels/<名稱>.json`，預設 `test` |
| `shot=<機位名稱>` | 截圖模式：相機放到該機位，不顯示操作提示，畫完一幀後設 `window.__ready = true`。顆粒固定，每次畫面都一樣 |
| `palette=<區塊>` | 改用 palette.json 的另一個區塊（蓋過關卡的 `palette`） |
| `preset=<名稱>` | 選該區塊 `presets` 裡的一組。區塊有 `presets` 但還沒設 `defaultPreset` 時（例如還沒選定的 `mood`）一定要給 |
| `debug=1` | 顯示碰撞盒外框（含看不見的）、出生點、出怪區、markers、機位，左上角顯示位置和沒有模型的道具名稱。也會檢查每個出怪區、marker、其他玩家出生點是不是從第一個玩家出生點走得到，走不到會列出來 |
| `perf=1` | 左上角顯示 FPS、draw call、三角面、燈數、解析度倍率 |
| `scale=<數字>` | 解析度倍率，會被限制在 0.5～1.5。不給就用 `devicePixelRatio`，上限 1.5 |
| `flashlight=0` | 一開始關手電筒 |
| `spawn=<編號>` | 從第幾個玩家出生點開始（從 0 算） |
| `models=0` | 不載入模型，全部用灰盒替身（拿來和有模型的畫面比較） |
| `dummies=1` | 在每個出怪區走到玩家的路線上放 3 個殭屍大小的方塊，用來看這個氣氛下看不看得到敵人 |
| `t=<秒>` | 截圖模式用的動畫時間（招牌閃爍、警示燈擺動都是時間的函數），預設 0 |

走動模式：點一下畫面鎖定滑鼠，滑鼠看、`WASD` 走、`Shift` 跑、`F` 開關手電筒、`Esc` 放開滑鼠。

## 給截圖工具

現成的工具是 `tools/art/shots.mjs`（會自己開、關 server）：

```
npm install
npx playwright install chromium
node tools/art/shots.mjs --level mood --presets subtle,medium,heavy --out art/style/refs/candidates
```

第二章灰盒的三組截圖（氣氛、俯視配置圖、放了假殭屍的版本）：

```
node tools/art/shots.mjs --level ch2 --out art/style/refs/ch2-greybox --shots gate_view,left_post,right_post,front_post,gate,street_in,overview
node tools/art/shots.mjs --level ch2 --out art/style/refs/ch2-greybox --shots plan --palette blockout --query "debug=1&flashlight=0"
node tools/art/shots.mjs --level ch2 --out art/style/refs/ch2-greybox --shots gate_view,left_post,right_post,front_post --query "dummies=1" --suffix=-dummies
```

`plan` 是從正上方看的機位，要配 `blockout` 這個沒有霧的區塊才看得到東西。

自己寫工具的話，頁面提供這些：

```js
await page.goto('http://localhost:8080/web/index.html?level=test&shot=overview');
await page.waitForFunction(() => window.__ready || window.__error);
```

- `window.__ready`：畫完第一幀後變成 `true`。
- `window.__error`：載入失敗時是錯誤訊息（例如找不到機位），否則是 `null`。
- `window.__stats`：`{ calls, triangles, lights, fps, frameMs, pixelRatio }`，來自 `renderer.info`，包含陰影和後製的 draw call；`lights` 不含半球光。
- `window.__app`：目前的 `App` 實例；`window.__app.events` 是該實例自己的 `EventBus`，不是全域事件單例。

## 程式架構

```
LevelData ──▶ SceneBuilder ──▶ CollisionWorld   碰撞（只看 colliders）
（讀取、驗證）      │
                   └──▶ PropFactory ──▶ mesh     外觀（道具名稱 → 模型 → 灰盒替身 → 灰色方塊）
                          ▲ ModelLibrary          讀資產清單，載入標成 ready 的 GLB；載不到就退回替身
                          ▲ props/*.js            灰盒替身，一章一個檔案：CommonProps、Ch1Props、Ch2Props、Ch3Props
                          ▲ Emitters              會發光的材質和小燈：重點色、紅色警示燈、螢幕，以及閃爍和擺動
                   └──▶ StaticBatcher            同材質的靜態 mesh 合併，減少 draw call
                   └──▶ ModelInstancer           同一個模型出現兩次以上，改成一個 InstancedMesh

Palette（art/style/palette.json ＋ chapters/<章>.json）──▶ Atmosphere ──▶ 霧、背景、半球光、月光（霧色是「畫面上看到的顏色」）
                                               ──▶ Flashlight（玩家的 SpotLight）
                                               ──▶ PostFX（tone mapping、暗角、顆粒、1/4 解析度 bloom） -> FXAA (disable: `?aa=0`)

PlayerController  pointer lock + WASD，眼睛高度 1.7 m，和 CollisionWorld 做 AABB 碰撞
PathFinder        在 CollisionWorld 上找走得通的路線；檢查灰盒用（不是遊戲裡殭屍的尋路）
App               把上面接起來；處理網址參數、走動模式與截圖模式
```

類別放在 `web/js/`，以具名 `export` 匯出，使用者明確 `import`。`index.html` 只載入一個 `type="module"` 入口 `js/main.js`，不再依賴 script tag 順序或全域命名空間。import map 將 `three` 與 `three/examples/jsm/` 固定到 CDN 的 **0.128.0**，GLB 使用 jsm `GLTFLoader`；不要升級版本，以免改變第二章打光與色彩。

`main.js` 只執行 `App.boot()`；道具組由 `App` 依關卡檔的 `propSets` 載入（`PropSetCatalog`）。`PropSet` 共用道具建置與模型 extras 的註冊契約；`core/` 提供尚未接入玩法的事件、物件池和狀態機。沒有打包步驟，仍用 `node tools/serve.mjs` 啟動；`npm test` 執行不需瀏覽器的單元測試。詳細模組地圖與擴充方式見 [ARCHITECTURE.md](../../docs/tech/ARCHITECTURE.md)。

章節檔案和共用檔案的區分，看 [docs/art/CHAPTER_FILES.md](../../docs/art/CHAPTER_FILES.md)；怎麼做一個模型，看 [docs/art/ADDING_AN_ASSET.md](../../docs/art/ADDING_AN_ASSET.md)。

## 第三章的燈管、門和燒過的燃料桶

- `ch3_ceiling_lamp` 亮不亮由它的位置決定（大約一成亮、少數會閃）。要指定就改名字：`ch3_ceiling_lamp_on` 一直亮（用在要引導玩家去的地方，例如樓梯口），`ch3_ceiling_lamp_flicker` 會閃。三種都是畫的，不佔動態燈的名額。
- `office_kit_door`、`office_kit_wall`、`office_kit_corner`、`office_kit_corridor` 是貼在現有牆面、柱子、牆缺口上的裝飾，不需要碰撞箱。門只放在外牆上，不要放在走得過去的地方。
- `fuel_barrel_smoking`、`fuel_barrel_wrecked` 是佈景，不能搬、不算進燃料桶數量。它們自己沒有碰撞，放的時候要另外加一個同位置的碰撞箱（`barrel_smoking_N`／`barrel_wrecked_N`，`"visible": false`），而且不能壓在任何 marker 上（`test/Ch3Lighting.test.js` 會檢查）。
- 機房的 `server_rack` 正面朝 -Z（`rotY: 0`）或 +Z（`rotY: 180`）。相鄰兩排要面對面，離樓梯口最近的那一排正面朝樓梯口。

