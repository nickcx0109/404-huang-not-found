# 程式架構與擴充方式

期末發表用的類別圖、設計模式與多型範例見 [OOP 設計總覽](OOP_DESIGN.md)。

預設仍是場景展示；`?play=1` 才動態載入單人玩法骨架，提供武器、敵人、地上物品與彈藥箱，尚無連線。玩法資料與外觀保持分離，替換模型不能改變碰撞。契約、設計模式與組員擴充步驟見 [GAMEPLAY.md](GAMEPLAY.md)。

## 啟動與版本

- `node tools/serve.mjs` 啟動靜態伺服器，根目錄是 repo，不是 `web/`；`.js`、`.mjs` 都以 `text/javascript` 傳送。
- `web/index.html` 只有一個模組入口 `js/main.js`。瀏覽器依 `import` 解析相依關係，不再依賴多個 script tag 的載入順序。
- import map 的 `three` 指向 `https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.module.js`；`three/examples/jsm/` 指向 `https://cdn.jsdelivr.net/npm/three@0.128.0/examples/jsm/`。`ModelLibrary` 使用 jsm `GLTFLoader`。
- **Three.js 固定 0.128.0，不要升級**。新版的光照與色彩管理可能改變已調好的第二章。模組檔依然由 CDN 提供，首次載入需要網路；沒有打包或編譯步驟。
- `main.js` 依序將 `CommonProps`、`Ch1Props`、`Ch2Props`、`Ch3Props` 註冊給 `PropFactory`，再呼叫 `App.boot()`。這是組合入口，不在各個道具模組匯入時偷偷註冊。

## 模組地圖

| 模組 | 職責與主要相依 |
|---|---|
| `App`、`AppOptions` | 解析網址參數並組合場景、氣氛、控制器與 HUD；每個 App 擁有一個 `events` |
| `LevelData`、`LevelError` | 讀取、驗證、正規化關卡 JSON，提供 collider／bookmark／marker 查詢；不依賴 Three.js 或 DOM |
| `CollisionWorld`、`Aabb` | 只依關卡 colliders 建立碰撞，處理移動與滑牆；不讀外觀 |
| `PathFinder` | 展示用 findPath 維持既有行為；玩法另用預配置 buffer 的 createRoute／findPathInto，Brain 決定何時重算 |
| `SceneBuilder`、`BuiltLevel` | 將資料組成碰撞與場景，整合工廠、靜態合併、模型實例化與除錯標記 |
| `PropFactory` | 名稱到外觀：已載入模型 → 已註冊替身 → 灰色方塊；保留所有權重複警告 |
| `props/PropSet` | 以繼承統一道具 builders 與模型 extras 的註冊，不依賴 Three.js 執行期 |
| `props/CommonProps`、`props/ChNProps` | 共用與各章的外觀建置函式；既有章節不需改入口就能新增表內項目 |
| `ModelLibrary`、`ModelInstancer`、`StaticBatcher` | 載入清單核可的 GLB、合併重複模型、合併同材質靜態網格 |
| `Palette`、`Emitters` | palette 合併與顏色；自發光材質、燈與其動畫 |
| `Atmosphere`、`Flashlight`、`PostFX` | 霧、環境光、手電筒與後製；數值仍由 palette 決定 |
| `PlayerController`、`Hud` | 既有走動／滑鼠鎖定控制，以及 DOM 提示、錯誤與效能資訊 |
| `core/` | 不需 Three.js、DOM 或外部套件的 Observer、物件池與 State pattern |
| `game/`、`game/states/` | App 擁有 GameSession，GameContext 傳遞依賴；四種 State、WaveDirector、集中事件常數。情境由 `createSession.js` 組裝，不依賴瀏覽器 |
| `play/`、`views/` | `play/installGameplay.js` 接上瀏覽器輸入、模式切換與 HUD；`views/weapons/` 與 `views/pickups/` 提供 Three.js 外觀；`views/tags/` 是頭上名字這類標籤（`NameTag`，隊友名字和第三章貨梯共用） |
| `entities/` | 純邏輯 Entity、Damageable 組合、DamageInfo 值物件與 DamagePipeline 責任鏈 |
| `weapons/`、`player/` | Weapon 模板、HitscanFire 策略、Pistol 範例、WeaponHolder、玩家戰鬥與瀏覽器輸入；PlayerBody 是共用尺寸來源 |
| `enemies/`、`enemies/behaviour/` | Enemy 基底、Brain 策略、最小行為樹、Walker 範例、註冊 Factory 與 ObjectPool |
| `pickups/` | 地上武器、投擲物與治療物的拾取，以及可重用的彈藥箱；`InteractionList` 統一 E 鍵互動 |
| `ui/` | `ui/hud/` 的 SurvivalHud 繼承既有 Hud（不替換錯誤面板），由一組 HudWidget 組成 |
| `cutscenes/` | 劇情過場。遊戲裡呼叫 `playCutscene(id)`（頁內蓋一層），也有獨立頁面 `web/cutscene.html` 可單獨看。`logic/` 的 `Typewriter`、`CutsceneTimeline`、`SplitLine`、`CameraMove` 是純邏輯；`Shot` 子類（`ImageShot`、`SplitShot`、`TitleShot`、`VideoShot`、`NewsShot`、`TerminalShot`、`CardShot`）由 `ShotTypes` 註冊，`CutscenePlayer` 只呼叫 `Shot` 介面；`CutsceneOverlay` 管畫面外框（舞台、跳過鈕、點一下播放）。內容在 `web/assets/cutscenes/<名稱>.json` |
| `audio/` | 音效與遊戲音樂：`SoundBoard`、`SpatialMix`、`SoundRule` 和它的子類、`VolumeCurve`、`PausePolicy`、`music/logic/` 是純邏輯；`WebAudioOutput`、`Synth`、`Sound` 子類、`music/GameMusic` 用 WebAudio，只在 `play=1` 由 `installAudio` 組起來（見下方「音效與遊戲音樂」） |

原有檔名及類別名保留；同檔原本公開的輔助類別（例如 `Aabb`、`LevelError`、`AppOptions`、`BuiltLevel`）也用具名 export 匯出。

## 新增一般模組

1. 在適合的目錄新增 `.js`，使用 `export class 類別名稱`。純邏輯放 `core/`，不要讓它相依 DOM 或渲染器。
2. 在使用者檔案明確匯入，例如 `import { EventBus } from './core/EventBus.js';`；相對路徑要寫 `.js`。
3. 需要渲染時使用 `import * as THREE from 'three';`，不要建立全域命名空間，也不要新增 classic script tag。
4. 一般類別只宣告行為，不在匯入時啟動 App。由真正的使用者建立實例，只有啟動組合才放 `main.js`。
5. 純邏輯的案例加到 `test/*.test.js`，執行 `npm test`。不需新增 npm 套件或 build 步驟。

## 新增道具

既有 `ChNProps` 已繼承 `PropSet`。新增一筆 `static builders`，對應到同類別的 static 建置方法；模型額外的燈放 `static extras` 或 `static get extras()` 回傳的表。基底提供 `registerAll(factory)`，不用每章重寫註冊迴圈。

建置函式接收 `{ prop, size, factory }`，其中 `size` 是 `{ w, h, d }`，回傳以底部中心為原點的 `Object3D`（公尺、+Y 朝上、正面朝 -Z）。extras 接收同樣內容與 `object`，只在使用真實模型時補上子物件。顏色依然由工廠讀 palette，不能寫死色碼。

只有新增「整組」道具模組時，才需要在 `main.js` 匯入新類別並加入 `registerWith(PropFactory)` 的清單。詳細流程見 [ADDING_AN_ASSET.md](../art/ADDING_AN_ASSET.md) 與 [CHAPTER_FILES.md](../art/CHAPTER_FILES.md)。

## 共用核心類別

### EventBus：Observer

`on(event, listener)` 與 `once(event, listener)` 回傳取消訂閱函式；`off(event, listener)` 移除該事件中符合回呼的所有訂閱，回傳是否有移除。相同回呼可各自訂閱，單筆取消不影響其他筆。

`emit(event, ...args)` 同步依註冊順序傳送，回傳呼叫筆數。傳送中新增的訂閱留到下次；已取消的訂閱不再呼叫。`once` 在呼叫前移除，所以遞迴 emit 不會重複觸發。回呼錯誤直接往外拋，後續回呼不繼續執行。

App 建立並公開 `app.events`；只有 play 模式會由玩法模組發送／訂閱 `game/events.js` 的事件。一般事件使用方式：

```js
const unsubscribe = app.events.on('preview-ready', (detail) => console.log(detail));
app.events.emit('preview-ready', { level: 'test' });
unsubscribe();
```

### ObjectPool：物件池

`new ObjectPool(factory, reset)` 延遲建立物件；`acquire()` 優先取最後釋放的物件，沒有才呼叫 factory。`release(object)` 先執行 reset 再歸還，可用 `activeCount`、`availableCount` 觀察數量；reset 可省略。

只能釋放自己從此池借出的物件，重複或外來物件會拋錯；factory 不能回傳仍借出的同一個物件。reset 失敗時物件仍屬於借出狀態，可修復後重試。play 模式的 EnemyFactory 每種類型持有一個池，死亡後隱藏並歸還。

### State 與 StateMachine：State pattern

繼承 `State`，只覆寫需要的 `enter(context, previous)`、`exit(context, next)`、`update(dt, context)`。`new StateMachine(context)` 起初沒有狀態，`change(state)` 先退出舊狀態再進入新狀態；同一實例不重進，`change(null)` 停止。`update(dt)` 只更新目前狀態，dt 單位為秒。

可在 update 要求轉換，不可在 enter／exit 遞迴 change。生命週期錯誤會往外拋；exit 失敗保留舊狀態，enter 失敗則保留已切換的新狀態，轉換鎖都會解除。play 模式由 App → GameSession → StateMachine 更新；未鎖定滑鼠時暫停玩法時鐘。 滑鼠鎖定用 `PointerLockRequest`：預設是一般的 `requestPointerLock()`，網址加 `?raw=1` 才先要未調整（raw）的滑鼠輸入（瀏覽器拒絕就退回一般鎖定）；被拒絕會短暫重試。`?debug=1` 時 `window.__lockLog`（`PointerLockLog`）記每次鎖定變化，包含 `lockVariant`（鎖是哪種請求拿到的）、`resumeLayer`（有沒有任何「點一下繼續」層）和失去鎖定前 300 ms 的按鍵與滑鼠按鈕（`recentKeys`、`recentButtons`）。

## 驗證與工具介面

- `npm test` 使用 `node --test`，測試 core、PropSet、LevelData、PathFinder、CollisionWorld；只用 Node 內建模組，不需要瀏覽器、CDN 或新增測試套件。
- `node tools/art/assets.mjs check` 不需 Blender；`all --all` 還會建置、預覽，需 Blender 4.2 LTS。失敗時先對照主分支，不能為重構順便改美術。
- 截圖維持 `node tools/art/shots.mjs --level ch2 --out <目錄>`；可用 `--format png` 拍改前、改後兩份，再用 `node tools/art/compare.mjs <改前> <改後>` 比較：`same` 完全相同，`noise` 只有軟體繪圖造成的少數像素差一兩階，`DIFF` 才是畫面改變（結束碼 1）。要拿目前改動對 `origin/main` 比，直接跑 `node tools/art/compare-branch.mjs --level ch2`（自動建暫存 worktree、拍兩邊、比對、清掉，見 [tools/art/README.md](../../tools/art/README.md)）。走動模式另外確認沒有 console error。
- `?level`、`?shot`、`?t`、`?debug`、`?perf`、`?models` 等既有參數不變。`window.__ready`、`window.__error`、`window.__stats`、`window.__app` 保留給工具；它們不是舊式的類別命名空間。
- 已知問題以 [KNOWN_ISSUES.md](KNOWN_ISSUES.md) 為準；#1 起始重疊瞬移與 #2 出生點尺寸檢查已各自修復及加測試。沒有改關卡、材質、palette 或既有燈光；mood 新增一個正確的出生點重疊警告。

PostFX composites exposure, ACES, saturation, vignette, sRGB and grain, then runs a separate `FXAAPass` on the display-encoded result without further colour conversion. FXAA uses drawing-buffer texel sizes, updated after resize/pixel-ratio changes. It defaults on; `?aa=0` disables it. The constructor option `{ antialias: false }` takes precedence over the URL, and `postfx.antialiasEnabled` can change at runtime for quality tiers. Disabling it sends the original composite directly to screen and skips the extra draw call.

## 音效與遊戲音樂

只在 `play=1` 時存在，由 `audio/installAudio.js` 組起來；沒有 `play=1` 的頁面不載入任何聲音。

- 聲音的路：音效（`Synth`）和音樂各走一條匯流排 → `master` → 限幅器（`DynamicsCompressorNode`，threshold -4 dB、ratio 20、attack 2 ms）→ 喇叭。`WebAudioOutput` 在第一次點擊或按鍵時才建立 `AudioContext`（瀏覽器的自動播放限制）。瀏覽器沒有 `createDynamicsCompressor` 時直接接喇叭。
- 音量：`master = 1 ×` 主音量滑桿，音效／音樂匯流排各乘自己的滑桿。滑桿位置經 `VolumeCurve` 轉成增益（預設平方），所以 50% 聽起來大約是一半大聲，不是幾乎沒差。基準音量是 1（以前是 0.45），大聲時由限幅器壓住，不會破音。
- 音樂與音效的平衡（`audio/EffectsTrim.js`，`test/MixBalance.test.js` 釘住比例）：音效匯流排在滑桿曲線之後再乘 `EFFECTS_TRIM` = 0.53（約 -5.5 dB）。ffmpeg `ebur128` 量測：音樂四首都約 -20 LUFS、峰值 -3.0 到 -8.7 dBFS（選單曲因 `volume` 0.7 再低 3.1 dB）；槍聲取樣峰值手槍 -0.5、左輪 -0.5、步槍 -0.9、衝鋒槍 -1.0、霰彈槍 -2.8 dBFS，持續射擊（取樣依射速重複）步槍 -7.8、衝鋒槍 -8.1、手槍 -9.6 LUFS；殭屍叫聲 -15 到 -17 LUFS、峰值 -0.9。調整前音樂比槍聲峰值低 18 到 20 dB、比持續射擊低 10 到 12 dB，槍聲峰值還高過限幅器 -4 dB 的門檻，每槍都把音樂一起壓下去。調整後音樂比槍聲峰值低 11.7 到 14.0 dB、比步槍／衝鋒槍持續射擊低 6.4 到 6.7 dB（手槍連射 4.9 dB，是唯一略近的），槍聲峰值落在 -6.0 到 -8.3 dBFS，低於限幅器的膝點（-5 dB）。音樂 `volume` 上限就是 1，所以調整的是音效這一側；所有音效同比例降，彼此的平衡不變。**日後重新平衡**：改 `EFFECTS_TRIM`（越大音效越大聲）；只想調某首歌改 `tracks.json` 的 `volume`；某種情境改 `MUSIC_LEVELS`。我們無法實際聽，以上是量測加計算，最終請用耳朵確認。
- 暫停：`PausePolicy` 決定什麼時候整個 `AudioContext` 暫停：只有遊戲正在進行（`playing`、`wave-break`）而滑鼠沒有鎖定時（按了 Esc）。主選單、結算畫面、線上組隊房間都照常有聲音。線上遊戲按 Esc 並不會暫停，所以 `OnlineMode` 對 `installAudio` 傳入 `NeverPausePolicy`（同樣的 `paused(locked)` 介面，永遠回 `false`），Esc 時音樂與音效照常；音樂降音量也跟著同一個策略。
- 遊戲音樂：`music/GameMusic` 把音樂檔解碼成 `AudioBuffer`，用 `loop = true` 無縫重播，每首一個 gain node 接到 `music` 匯流排（音樂滑桿只控制匯流排，淡入淡出只動每首自己的 gain node）。`installAudio` 每 100 ms 呼叫一次 `update`（用計時器而不是遊戲迴圈，因為選單和暫停時遊戲迴圈不更新）。純邏輯在 `music/logic/`（有 `test/`）：
  - `MusicPlaylist`：讀 `web/assets/music/tracks.json`（主選單一首、每關一首、`fallback` 給沒列到的關卡、每首音量、淡入淡出秒數）。**換歌只要改這個檔的一行**；檔案來源與授權在 `web/assets/music/CREDITS.md`，轉檔用 `node tools/audio/make_music.mjs`。
  - `MusicDirector`：依遊戲狀態決定放哪首、多大聲。主選單放選單曲；開打後放關卡曲；暫停 0.35、倒地或死亡 0.45、Game Over 0.35、勝利 0.6（`MUSIC_LEVELS`）。過場蓋在遊戲上時（過關後的下一章過場、Boss、結局；單人由 `LocalMode.cutscenePlaying` 回答）淡出成無聲，讓過場自己的音樂和語音出來。
  - `MusicMixer`：換曲時等功率交叉淡化（預設 2 秒），音量變化在 0.6 秒內滑過去；新曲載入完成才開始淡入。
- 換關：每一關是重新載入的新頁面，所以前一關的音樂無法和下一關交叉淡化；新頁面的關卡曲從 0 淡入。從上一關接過來的頁面（`carryOver`）一開始就放關卡曲，不回到選單曲。
- 過場：章節開頭的過場在另一個頁面（`cutscene.html`）播，遊戲音樂在那時本來就不存在，過場自己的音樂見下方 `MusicTrack`。以後若在遊戲頁面上用 `playCutscene`，要先讓遊戲音樂靜音。

## 劇情過場

- 遊戲裡播：`import { playCutscene } from './cutscenes/playCutscene.js'`，`const how = await playCutscene('opening')`。它在目前頁面上蓋一層全螢幕黑底，播完或長按空白鍵 2 秒（右下角的進度條集滿）就移除，**永遠 resolve、不會 reject**：`'ended'` 播完、`'skipped'` 跳過、`'missing'` 沒有這個過場（什麼都不顯示，直接繼續遊戲）、`'error'` 腳本或圖壞了（console 有錯誤）、`'busy'` 已經有過場在播。選項：`host`（蓋在哪個元素，預設 `document.body`）、`clickToStart`（先顯示「點一下播放」，頁面還沒被點過時用）、`from`（從第幾秒開始）、`shotTypes`（加鏡頭種類）。
- 獨立頁面：打開 `web/cutscene.html`（預設播 `opening`；`?name=` 換腳本）。`?at=c1_08` 從某個鏡頭開始，`?at=c1_08&freeze=2` 停在那個鏡頭第 2 秒，方便截圖。播完或長按空白鍵跳過後，前往腳本的 `next`。
- CSS 在 `web/css/cutscene.css`，所有 class 都加 `cs-` 前綴，由 `playCutscene` 第一次呼叫時自己載入，不會影響遊戲頁面的樣式。
- 腳本 `web/assets/cutscenes/<名稱>.json` 的 `shots` 依序播放。每鏡有 `id`、`type`，也可加 `captions`（打字機字幕）。圖片和影片路徑相對於腳本。圖片與標題鏡頭省略 `duration` 時，會在字幕打完後再停 0.8 秒。播放中可用 ←／→ 跳到上一句／下一句字幕。
- `image`：`{ image, move? }`。`title`：黑底標題卡，字從 `captions` 來，`captions.position` 設 `"center"` 放在正中間。`split`：`{ line: { top, bottom }, left: { image, move? }, right: { image, move? } }`，`top`、`bottom` 是斜線碰到上下邊的位置（0 到 1）。`move` 是 `{ from: { x, y, scale }, to: {...} }`，`x`、`y` 是百分比。
- `video` 可填 `{ "id": "c1_clip", "type": "video", "video": "c1_clip.webm" }`。支援 WebM 和 MP4（編碼須能由瀏覽器解碼）。`muted` 預設 `true`，`loop` 預設 `false`。要循環超過一輪，請設 `"loop": true` 並把 `duration` 設得比片長長。`"muted": false` 可能需要先與頁面互動，依瀏覽器的自動播放政策而定。
- 分割鏡頭的 `left`、`right` 都可改用 `{ "video": "clip.mp4", "loop": true }`，也可和圖片混搭。有填 `duration` 時，整個鏡頭以該秒數為準。省略時，單片以片長為準，分割鏡頭以可播影片中最長的一片為準。未循環的影片播完會停在末幀。載入失敗的影片區塊會顯示佔位，鏡頭照常計時。若省略 `duration` 且沒有可用片長，會使用字幕時長加 0.8 秒，無字幕則停 2 秒。
- 新增鏡頭種類時，繼承 `Shot` 並在 `cutscenes/createShotTypes.js` 的 `createShotTypes()` 註冊。由子類實作 `build`、`update`，列出 `pictures` 或覆寫 `preload`，需要依素材設定時長時覆寫 `resolveDuration`。播放器透過 `Shot` 介面呼叫各類鏡頭。

### 新聞、終端機、卡片鏡頭與聲音（opening v2 用）

範例腳本：`web/assets/cutscenes/demo-v2.json`，開 `web/cutscene.html?name=demo-v2` 看。所有新欄位都是選填，沒填的鏡頭和 `opening.json` 的行為不變。

- `news`：電視新聞框蓋在圖片或影片上。`{ image | video, channel, tag?, headline?, ticker?, tickerSpeed?, move? }`。`channel` 是左上台名（自訂，不仿真實電視台）；`tag` 紅色標籤，預設 `LIVE`，也可寫 `插播`；`headline` 是下三分之一的標題條；`ticker` 是字串陣列，依序由右往左跑馬燈，`tickerSpeed` 以「每秒走幾個畫面寬」計（預設 0.12）。字幕預設放在標題條上方（`captions.position: "raised"`）。
- `terminal`：黑底終端機，逐字打 `lines`。`{ lines: [string | { text, level?, color?, charSeconds?, pauseBefore? }], charSeconds?, lineGapSeconds?, startDelay?, holdSeconds?, scanlines?, glitch? }`。`level` 是 `info`／`ok`／`warn`／`error`／`dim`（`error` 紅色），`color` 可改填 `#rrggbb`；有游標閃爍；`scanlines: true` 加一條掃過的亮帶，`glitch: true` 在錯誤行出現時抖動約 0.4 秒。省略 `duration` 時，打完再停 `holdSeconds`（預設 1.2）。
- `card`：`layout` 選版面（版面是 `CardLayouts` 登記的類別，新增版面不用改 `CardShot`）。`mission`：`{ title, items: [...], kicker? }`，編號 ①②③ 一項一項出現；`character`：`{ image, name, weapon?, line?, tag?, move? }`，定格的漫畫框加名字、武器和一句話。共同選填：`startDelay`、`stagger`（每項間隔）、`fadeSeconds`、`holdSeconds`（最後一項出現後停多久，預設 1.6）。`CardShot` 沒有繼承 `TitleShot`：標題卡是只放字幕的空黑頁，沒有東西可重用，而卡片需要預載圖片和自己的動畫與時長。
- 每種鏡頭都可加聲音：`voice`（語音檔）、`voiceVolume`（0～1，預設 1）、`voiceDelay`（鏡頭開始後幾秒才出聲，預設 0.3）、`voiceTail`（語音結束後多停幾秒，預設 0.5）、`sfx: [{ src, at, volume? }]`（鏡頭開始後第 `at` 秒播放，每個只播一次）。**有 `voice` 又沒填 `duration` 時，鏡頭長度由語音決定**（語音長度加前後留白，若鏡頭本身的素材更長則取較長者）；填了 `duration` 就以 `duration` 為準。載入失敗的音檔不會卡住時間軸，鏡頭上會顯示「音檔無法播放」的小提示，長度改回用字幕時長。
- 字幕隨語音拉長：有 `voice` 時，字幕每行依字數分配語音時間，打字速度自動配合語音長度。要自己控制就填 `captions.charSeconds`，或 `captions.stretch: false` 關掉。
- 背景音樂：腳本最上層 `music: { src, volume?, fadeIn?, fadeOut?, duck?, duckFade?, loop? }`。`volume` 預設 0.8；`fadeIn` 1 秒、`fadeOut` 1.5 秒；有語音時音樂降到 `duck` 倍（預設 0.35），降／升各花 `duckFade` 秒（預設 0.3）；音樂比過場短時 `loop`（預設 `true`）重播。
- 自動播放限制：瀏覽器拒絕時，聲音先安靜，到玩家第一次點擊或按鍵才從目前時間點接著播；獨立頁面的「點一下播放」本身就是一次點擊。跳過時，所有語音、音效、音樂立刻停止。
- 過場頁面上的字（跳過鈕、「點一下播放」、影片無法播放）走 i18n 的 `cutscene.*`，跟著設定的語言；遊戲裡用 `I18n.default`，獨立頁面 `cutscenes/main.js` 自己讀 `Settings.browser()`。字幕和標題卡是劇本內容，只有中文。
- 程式分工：`logic/` 的 `Ticker`、`NewsSpec`、`TerminalScript`、`CardSpec`、`ShotAudioSpec`、`SfxSchedule`、`VoiceTiming`、`MusicMix` 是純邏輯（有 `test/`）；`AudioClip` 包 `<audio>`，`ShotAudio` 管一個鏡頭的語音與音效（每個 `Shot` 都有一個，組合而非繼承），`MusicTrack` 管背景音樂與壓低。

