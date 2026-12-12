# 每章的檔案與共用檔案

沒有固定分工，誰都可以做任何一章（要做什麼看 [TODO.md](../../TODO.md)）。為了讓幾個人同時開工也不容易衝突，檔案分成兩種：

- **章節檔案**：只影響那一章，放心改。
- **共用檔案**：三章或整個遊戲都在用。改之前確認 [TODO.md](../../TODO.md) 沒有別人正在改同一個檔案；改動放在獨立的 commit，跑完下面「交回來之前自己檢查」的全部項目。

玩法程式（武器、敵人、撿取物、狀態）的介面和擴充步驟見 [GAMEPLAY.md](../tech/GAMEPLAY.md)。

## 章節檔案

把 `N` 換成章節編號（1、2、3）。

| 用途 | 檔案 | 說明 |
|---|---|---|
| 關卡 | `web/levels/chN.json`（以及 `chN_*.json`） | 碰撞、道具、出生點、出怪區、markers、機位。格式見 [web/levels/README.md](../../web/levels/README.md) |
| 灰盒替身 | `web/js/props/ChNProps.js` | 繼承 `PropSet`，在 `static builders` 列替身，在 `static extras`（或 getter）列模型上要加的燈。關卡檔的 `propSets` 列出這一關用到的組（例如 `["common", "ch2", "ch1"]`），`App` 透過 `props/PropSetCatalog.js` 只載入那幾組，其他章的模組不會下載；新增整組時在 `PropSetCatalog.standard()` 加一行，並寫進用到它的關卡。第二章停的逃生車（`escape_car`）的燈在第一章那組，所以第二章也列 `ch1`（不會下載 `ch3`、`ch3_access`）。不必改 HTML。第一章和第三章的替身依類別拆在 `web/js/props/ch1/`、`web/js/props/ch3/`，`Ch1Props.js` / `Ch3Props.js` 只留名字對照 |
| 氣氛 | `art/style/chapters/chN.json` | 這一章的 palette 區塊（霧、光、後製、重點色、灰盒顏色），以及這一章的資產顏色（`_assets.colors`） |
| 資產清單 | `art/manifest/chN.json` | 這一章的規格卡 |
| 資產腳本 | `art/blender/<id>.py` | `<id>` 是清單裡的資產 |
| 模型 | `web/assets/models/<id>.glb` | 由工具產生，不要手改 |
| 預覽圖 | `art/previews/<id>/` | 由工具產生 |
| 截圖 | `art/style/refs/chN*/` | 例如 `ch2-greybox/`、`ch2/` |

目前的狀況：

| | 第一章 | 第二章 | 第三章 |
|---|---|---|---|
| 關卡 | 還沒有（`mood.json` 是氣氛樣板，可以參考） | `ch2.json` 灰盒完成 | 還沒有 |
| 替身 | `tree`、`escape_car` | 大門、招牌、沙包、拒馬等 9 種 | 空的骨架 |
| 氣氛 | 等於 heavy | 已調整（見 STYLE_GUIDE） | heavy＋橘黃重點色，整體亮度調到和第一章差不多（S11；`ch3_2f.json`、`ch3_roof.json` 各自微調） |
| 清單 | 7 筆，全部 `planned` | 10 筆，7 筆 `ready` | 14 筆，全部 `planned` |

## 共用檔案

| 檔案 | 為什麼是共用的 |
|---|---|
| `web/index.html`、`web/js/main.js` | import map 固定 Three.js 0.128.0；唯一模組入口，只啟動 `App`（props 由 `App` 按關卡載入），平常不需要動 |
| `web/js/*.js`（`App`、`LevelData`、`SceneBuilder`、`PropFactory`、`ModelLibrary`、`ModelInstancer`、`StaticBatcher`、`Emitters`、`Palette`、`Atmosphere`、`PostFX`、`Flashlight`、`CollisionWorld`、`PathFinder`、`PlayerController`、`Hud`） | 引擎，三章都在用 |
| `web/js/entities/`、`web/js/game/`、`web/js/core/`、`web/js/player/PlayerBody.js` | 玩法的共用介面：事件、傷害、生命週期、組合入口 |
| `web/js/props/CommonProps.js` | 跨章共用的替身：車、卡車、路燈、圍欄、矮牆、大樓、路面 |
| `web/js/props/PropSet.js`、`test/` | 共用的道具契約，以及不需瀏覽器的單元測試 |
| `art/style/palette.json` | `default`、`mood`、`blockout` 三個共用區塊，還有共用的資產顏色與髒污設定（`_assets`） |
| `art/manifest/common.json` 和它列的資產 | 跨章共用的模型（廢車、卡車、路燈、圍欄、油桶、垃圾） |
| `art/manifest/test.json`、`test_crate` | 流程測試用 |
| `art/blender/_lib/` | 所有資產腳本共用的小工具 |
| `tools/`（`serve.mjs`、`art/assets.mjs`、`build_assets.py`、`preview.py`、`check_assets.mjs`、`shots.mjs`、`compare.mjs`、`imageDiff.mjs`、`_common.py`） | 工具 |
| `web/levels/test.json`、`web/levels/mood.json`、`web/levels/README.md` | 測試關卡、氣氛樣板、格式說明 |
| `art/style/STYLE_GUIDE.md`、`docs/` | 文件。`docs/story/` 不能改 |
| `package.json`、`package-lock.json`、`.gitignore` | 專案設定 |

## 第三章道具的檔案分工

`Ch3Props.js` 只註冊名字，builder 都在 `web/js/props/ch3/`，一個檔案一組相關的道具，共用的小工具在 `Shared.js`：

| 檔案 | 放什麼 |
|---|---|
| `Shared.js` | 方塊／圓柱零件、發光和光斑材質、地面牆面貼花的擺法、閃爍曲線（`part`、`tube`、`stick`、`glowMaterial`、`lightOn`、`onFloor`…） |
| `Building.js` | 天花板、通風口、女兒牆、樓梯、樓梯口、窗、磁磚地、玻璃牆 |
| `OfficeFurniture.js` | 桌、椅、隔板、櫃子、沙發，以及翻倒的桌子、破掉的隔板 |
| `OfficeFixtures.js` | 影印機、販賣機、飲水機、白板、公司招牌、時鐘、滅火器 |
| `Wreckage.js` | 紙、紙箱、垃圾、碎石、玻璃、木板、電線、路障、壞門、掉下來的天花板 |
| `Stains.js` | 血跡、焦痕、彈孔 |
| `Lighting.js` | 天花板燈管、緊急燈、出口標示、工作燈、頂樓探照燈（光柱是畫的，不是真的燈） |
| `Camp.js` | 營火和頂樓的營地 |
| `TorchAir.js` | 手電筒光束裡的灰塵 |
| `SetPieces.js` | 伺服器機櫃、貨梯、火箭、發射台、籠子 |
| `Barrels.js` | 燃料桶的三種狀態：一般（`fuel_barrel`，可以搬）、冒煙（`fuel_barrel_smoking`）、炸掉（`fuel_barrel_wrecked`），後兩種只是佈景 |
| `OfficeKit.js` | 辦公室組件，貼著現有的牆或柱子擺、不需要碰撞箱：牆面飾條（`office_kit_wall`）、門（`office_kit_door`）、柱子護角（`office_kit_corner`）、走廊口（`office_kit_corridor`）；`office_kit_window`、`office_kit_stairs` 就是 `Building` 的窗和樓梯 |

貼花的圖和材質仍在 `web/js/props/Ch3Decals.js`。

## 常見需求，不用動共用檔案的做法

| 想做的事 | 做法 |
|---|---|
| 加一種灰盒替身 | 在那一章的 `ChNProps.js` 的 `static builders` 加 `名字: 類別.builder`（第二章是 `Ch2Props.builder`；第一、三章把 builder 寫進 `ch1/`、`ch3/` 裡意思相近的類別，找不到適合的再開新類別）；共用基底統一呼叫 `factory.register` |
| 替身要一個新顏色 | 在 `chapters/chN.json` 的 `greybox` 裡加一個鍵，替身用 `factory.material('鍵')` 取 |
| 模型要一個新顏色 | 在 `chapters/chN.json` 加 `"_assets": { "colors": { "名字": "#rrggbb" } }` |
| 調整這一章的霧、光、手電筒 | 改 `chapters/chN.json`。不要改 `mood` |
| 模型上要有燈 | 在 `ChNProps.js` 的 `static extras`（或 getter）加 `名字: callback`，基底統一呼叫 `factory.registerExtras`，見 [ADDING_AN_ASSET.md](ADDING_AN_ASSET.md) |
| 關卡要記一種新的位置（補給點、檢查點、燃料桶放置點） | 用關卡的 `markers`，自己取 `type` |
| 只建、只檢查一章的模型 | 工具都加 `--chapter chN` |

真的需要改共用檔案的情況（例如關卡格式要加新欄位、替身需要 `PropFactory` 沒有的形狀、發現引擎的 bug）：在 TODO.md 寫一行說明，改完盡快開 PR 合併，其他分支再更新。已知還沒修的問題列在 [docs/tech/KNOWN_ISSUES.md](../tech/KNOWN_ISSUES.md)。

## 名字不能撞

- **道具名稱**（`static builders` 的鍵）和**資產 id** 全專案唯一。兩個檔案註冊同一個名字時，瀏覽器 console 會警告；兩份清單有同一個 id 時，`check_assets` 會失敗。
- 通用的名字（`car_wreck`、`fence`、`street_lamp`…）留給共用的。章節專屬的東西用認得出來的名字（`mvidia_gate`、`fuel_barrel`、`guardrail`），有疑慮就加章節字首（`ch3_door`）。
- palette 的灰盒顏色鍵、資產顏色名字，章節專屬的建議也帶字首，避免之後和共用的撞名。

## 交回來之前自己檢查

```
npm test
node tools/art/assets.mjs check --chapter chN
node tools/art/shots.mjs --level chN --out art/style/refs/chN
```

再開 `http://localhost:8080/web/index.html?level=chN&debug=1`（先 `node tools/serve.mjs`），左上角不能有 `unreachable`、`warning`、`model failed`。
