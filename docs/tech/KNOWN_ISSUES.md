# 已知問題（之後再修）

來源：2026-11-16 對 PR #1（T1 場景骨架、T2 氣氛樣板）做的程式碼審查。都不會讓遊戲壞掉，排在框架完成之後修。修好一項就把它刪掉，或標上修好的 commit。

| # | 嚴重度 | 位置 | 問題 | 會發生什麼 | 修法方向 |
|---|---|---|---|---|---|
| 1 | ✅ 已修復 | `web/js/CollisionWorld.js` | 起始重疊先按最小穿透深度解開，再分軸移動 | 四個方向、原地重疊與滑牆皆有回歸測試 | `fix(collision): depenetrate overlapping bodies before movement` |
| 2 | ✅ 已修復 | `web/js/LevelData.js`、`player/PlayerBody.js` | 出生點以玩家圓柱檢查（含角落、上下高度） | `PlayerController` 與驗證器共用 `PLAYER_BODY` | `fix(level): validate spawns against shared player dimensions` |
| 3 | ✅ 已修復 | `web/js/level/ColliderFootprint.js`、`LevelData.collisionBoxes` | 綁了 collider 的道具，碰撞盒自動放大到包住道具轉 `rotY`、乘 `scale` 後的外框（只會變大，不會比寫的 collider 小）；繞底邊翻倒或不對稱的替身用 `footprint` 的 `{min, max}` 寫出實際範圍 | mood 的 `car_wreck`（28°）、ch2 的四台廢車、ch3 的斜桌和翻倒的桌子、ch1 倒下的拒馬都不能再走進去；畫面不變 | `fix(collision): grow collider boxes to cover rotated and scaled props` |
| 4 | ✅ 已修復 | `tools/serve.mjs` `isServable` | 除了檢查請求路徑，讀檔前再用 `realpath.native` 取得真實路徑（8.3 短檔名會還原成 `.git`，連結會跟到目的地），必須在 repo 裡且沒有隱藏的部分；路徑含 `:`（ADS、磁碟代號）也直接 403 | `test/Serve.test.js`：`/GIT~1/config`、`/git~1/HEAD`、`/%2egit/config`、`::$DATA` 都是 403，遊戲檔照常 200 | `fix(tools): stop the dev server from serving hidden files by short name` |
| 5 | ✅ 已修復 | `web/js/PostFX.js`、`core/bloomLevels.js` | 明確的 levels: 0 關閉 bloom，不建立 targets 或執行 bloom pass；缺省為 3，非零層數限制為 1～4 | 純函式測試涵蓋 0、缺省、邊界與無效值 | `fix(postfx): treat bloom.levels 0 as a valid value` |
| 6 | ✅ 已修復 | `tools/art/shots.mjs` `takeShot` | 每張各自 try/catch，逾時或頁面錯誤只算那一張失敗，其他照拍，最後仍以失敗數結束（exit 1）；`--timeout <秒>` 可調等待時間（預設 120） | 用 `--timeout 0.01` 驗證過：8 張都記為 FAIL、迴圈沒有中斷 | `fix(tools): keep taking screenshots after one shot times out`；`--gpu` 的 d3d11 參數只適用於 Windows 仍未處理 |
| 7 | ✅ 已修復 | `web/js/App.js` | dt 仍限制在 0～maxFrameTime；fps 統計用真實的幀時間，但超過 0.5 秒（第一幀、切回分頁）或時鐘倒退的間隔不算進統計 | 低於 20 fps 的機器也量得準，切分頁不會讓數字跳 | `fix(app): clamp elapsed time for fps statistics`、`fix(app): keep real frame times in fps stats` |
| 8 | ✅ 已修復 | `web/js/App.js` `_countLights` | `stats.lights` 改成 getter，只有被讀到時（資訊文字、`?perf`、`shots.mjs`）才走訪場景，不再每幀數燈 | 讀到的永遠是當下的燈數，動態加入的燈也算得到 | `fix(app): count lights only when stats are read` |
| 9 | ✅ 已修復 | `web/js/StaticBatcher.js` | 同材質的靜態 mesh 按世界座標的 XZ 格子合併，預設 20 m 一格 | 視角相機和手電筒陰影相機可依各批次的包圍球分別剔除。三章 25 張截圖皆為 `same` 或 `noise` | `perf(render): batch static meshes by spatial chunk`（PR #66） |
| 10 | ✅ 已修復 | `web/js/Flashlight.js` | 設定 shadow.camera.near = 0.2 後立即更新投影矩陣 | 陰影相機投影與 near 一致，避免近處陰影使用舊裁切面 | `fix(flashlight): update shadow camera projection after near changes` |

另外在 T1～T3 回報中已知、還沒處理的：

- 沒有抗鋸齒（MSAA 關閉，也沒做 FXAA）。
- B11 已實作品質分級與遊戲中自動縮放解析度，設定方式見 [PERFORMANCE_PLAN.md 第 3.3 節](PERFORMANCE_PLAN.md#33-品質等級)。B11a 已記錄 SwiftShader 軟體繪圖基準，Intel 內顯基準機的幀時間仍待實測。測法及數據見 [PERFORMANCE_PLAN.md 第 4 節](PERFORMANCE_PLAN.md#4-量測先量再優化)。
- 尾燈超過約 45 m（相機遠平面）會消失，第一章 300 m 的山路要處理。
- 第二章的動態燈已經用滿 4 盞，沒有算其他玩家的手電筒；接多人連線時要把 `alarm.light.count` 降到 1 或 0。
- 第二章 20 m 外的殭屍只剩很淡的剪影。

## B46：進遊戲時閃一幀大頭（✅ 已修復）

跳過開場動畫、第一章載入時，畫面會閃一下一顆很大的方塊人頭（使用者 12/11 用手機錄到，60 fps 的影片裡約 8 幀）。那是 HUD 隊友欄的英雄頭像（`HeroPortrait` 畫的 SVG）。`HudAssets` 用程式把 `hud.css`、`menu.css` 加進頁面，這種樣式表不會擋住畫面，HUD 的節點在樣式到之前就先畫出來了，沒有樣式的 SVG 就撐滿整個畫面。修法：新類別 `ui/hud/StyleGate`，在這兩個樣式表載入（或載入失敗）之前先把 HUD 圖層設成 `visibility: hidden`。網路字型不等，免得被擋住時 HUD 一直不出來。

## B32：第二章場地「有點卡」（✅ 已修復）

玩家在第二章走動會卡住。查出來不是效能：ch2 預設畫質約 82～84 個 draw call、3.2 萬三角面（預算 300 個 draw call），殭屍也不會擋玩家（玩家只和 `CollisionWorld` 的盒子碰撞，`CrowdSeparation` 只推殭屍和殭屍）。卡的是**看不見的牆**，兩個原因：

1. **四個拒馬的碰撞和模型差 90°。** `barricade.glb` 長邊在 X（3.2 × 1.05 m），但 `barricade_w1`、`w2`、`e1`、`e2` 的 collider 是 0.9 × 3.2（長邊在 Z），道具沒有 `rotY`。畫面上橫著擺的拒馬可以直接穿過去（每個約 2.1 m² 的模型走得進去），旁邊卻有一道 N-S 的空氣牆（每個約 2.0 m² 的空氣，離模型最遠 1.1 m）。修法：四個道具加 `rotY`（西側 90、東側 -90，臉朝街口）和 `footprint`（模型的實際範圍，也記進 `art/manifest/ch2.json`），模型和碰撞方向一致，佈局不變。
2. **斜放的廢車碰撞盒太大。** 碰撞盒不能旋轉，`car_wreck_a`～`d` 轉了 65°、-20°、40°、-80° 後，包住車的軸對齊盒是 3.1～4.6 m 見方，四個角都是空氣（`car_wreck_c` 約 11 m² 空氣，離車身最遠 1.5 m 以上）。修法：新增 `ObliqueSlices`（`web/js/level/ObliqueSlices.js`），道具寫 `"collision": "oriented"` 時，把轉過的模型切成最多 0.7 m 見方的格子、每格一個盒子（包住的格子會被合併），`LevelData.solidBoxes` 給 `CollisionWorld` 用。`collisionBoxes`（每個 collider 一個盒子，給測試、灰盒替身、出生點檢查）不變。空氣降到每台 0.7～2.1 m²、離車身最遠 0.35 m。

另外：S5 寫「碰撞不要動」，這次是使用者明確要求修碰撞，所以改了 ch2 的碰撞（沒有改場地佈局）。

量測工具在 `tools/level/`：`walkability.mjs`（盒子被道具撐大多少、孤島、太窄的縫）、`propfit.mjs`（模型和盒子的空氣、穿模面積）、`hugwalk.mjs`（用真的玩家物理貼著每個模型繞一圈，繞不過去就是有空氣牆）。

## B18：第一章車輛替身碰撞（✅ 已修復）

承接 B17（PR #57）量到的凸出：`web/levels/ch1.json` 的十台車補上既有 `{min, max}` 格式的 `footprint`，由 `LevelData.collisionBoxes` 同時供單機與 server 使用。保留原始 collider、size、位置和所有可見幾何，不讓改碰撞反過來改替身大小。沒有改共用引擎或玩法程式。

- 車身、底盤、輪胎及掀起的引擎蓋／尾門納入量測。箱型貨車包含內部 -0.2 rad 的斜擺；翻車用各自位置產生的固定傾角分別量，沉入地面的部分保留負 Y。
- 車頂天線、後視鏡、打開的乘客門、撞車旁的彎柱標牌及車旁裝飾都排除於車身範圍。眼高 1.70 m 的水平射線可越過低於眼高的車頂；玩家可穿過伸出碰撞盒的開門、後視鏡與其他裝飾。
- 每台車沿用一個軸對齊碰撞盒。旋轉後的車身外框角落仍可能留有空隙，車內仍是實心。

驗證（2026-11-28）：

- `node tools/art/check-ch1-vehicles.mjs`：Playwright 載入實際第一章，逐頂點量替身（含 InstancedMesh 的各實例、內部旋轉與縮放），十台的實體範圍均由 footprint 包住，各方向向外誤差小於 1 mm。工具明確排除裝飾，車輛 builder 改過後可重新執行。
- `test/Ch1VehicleColliders.test.js`：檢查車身阻擋、眼高射線淨空、車側及散落物附近通行，並確認玩家與殭屍出生點間仍有路。
- `npm.cmd test`：576 個測試全過，包含 `CrowdStall.test.js` 五關各兩個種子、40 隻殭屍追逐 30 秒。

## B31：第二章 `gate` 截圖每次不一樣（✅ 已修復）

同一份程式拍兩次 `gate`，招牌和門附近會差約 100～300 個像素（最大差 14～24）。查法：同一個頁面重畫 4 次結果完全一樣，但每次重新載入頁面就不同，而且加 `?models=0`（不載 GLB）就完全穩定，所以不是時間或亂數。

原因：`ModelLibrary.load` 用 `Promise.all` 同時載入並解析所有 GLB，解析完成的先後順序跟網路速度有關。three.js 的材質編號（`material.id`）依建立順序遞增，繪製時又照材質編號排序、深度相同時先畫的會留下來，於是招牌的字和底板這種貼得很近的面，每次載入的結果都有一點不同。閃爍本身（`Emitters`）和 `?t=` 的固定時間本來就是確定的，不是原因。

修法：GLB 還是同時下載，但改成按 id 排序後一個一個解析（`core/inFixedOrder.js`），材質編號每次載入都一樣。遊戲裡的畫面不會有可見的變化（招牌只是不再偶爾換成另一種結果）。
