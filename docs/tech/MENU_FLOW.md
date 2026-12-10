# 開場與選單流程（規劃）

組長想要的流程，以及要拆成哪些 TODO 項目。目前（2026-12-03）的狀況寫在每一節的「現在」。項目代號 M1–M9 對應 [TODO.md](../../TODO.md)「介面與流程」。

## 想要的流程

```mermaid
flowchart TD
  Boot[開啟網頁] --> Intro[遊戲開場動畫<br>標題、可按任意鍵跳過]
  Intro --> Profile{第一次來？}
  Profile -- 是 --> Name[輸入名字<br>產生遊戲 ID]
  Profile -- 否 --> Menu
  Name --> Menu[主選單]
  Menu --> Solo[單人模式]
  Solo --> SoloSetup[單人設定<br>角色・AI 隊友 0～2・AI 身手]
  Menu --> Multi[多人模式]
  Menu --> Settings[設定<br>語言、滑鼠靈敏度、音量、畫質]
  Menu -. 隱藏：2 秒內按 5 次 C .-> Chapter[選章節<br>demo 用]
  Settings --> Menu
  SoloSetup --> Opening[第一章開場過場]
  Chapter --> Opening2[該章開場過場]
  Opening --> Play[開打]
  Opening2 --> Play
  Multi --> Room[建立或加入組隊房間<br>等隊友加入]
  Room --> Pick[三位主角各選一位]
  Pick --> Play
  Play --> Over{全滅／過關<br>結算畫面}
  Over -- 單人：重新開始（回第一章） --> Play
  Over -- 回到主畫面 --> Menu
  Over -- 多人：重新開始 --> Ready[同一隊的組隊房間<br>每人按「準備」]
  Ready -- 全員準備 --> Play
  Ready -- 離開隊伍 --> Menu
```

- 單人：主選單按「單人模式」就從第一章開始（有開場過場就先播）→ 開打。一般玩家不選章節；選章節畫面藏起來給 demo 用（見下面「單人從第一章開始」）。
- 多人：建立房間或輸入編號加入 → 房間裡看到隊友名單 → 房主按開始 → 三人各選一位主角（不能重複）→ 開打。
- 結算畫面（全滅或過關）有兩顆鈕：「重新開始」和「回到主畫面」。重新開始一律從第一章重來（G106）：單人直接回到第一章第一關；多人回到同一隊的組隊房間，大家都按「準備」才從第一章開始（見下面「結算畫面的兩個選擇」）。
- 設定隨時可以從主選單和遊戲中的暫停（Esc）打開，存在瀏覽器（localStorage）。

## 現在有什麼

| 部分 | 現在 | 檔案 |
|---|---|---|
| 單人開始畫面 | 章節和樓層開頭沒有開始畫面（G108），只有左上角的目標和一行小提示；只有不是章節的關卡才還有「CLICK TO START」 | `web/js/ui/hud/LobbyScreen.js` |
| 多人 | 已有：輸入名字、建立隊伍（4 碼編號）、輸入編號加入、等候房間、房主開始 | `OnlineLobbyScreen.js`、`TeamRoomScreen.js`、`web/js/net/` |
| 名字 | 已記在 localStorage | `web/js/net/PlayerName.js` |
| 遊戲 ID | 沒有 | — |
| 設定 | 沒有；滑鼠靈敏度寫死在 `PlayerController.js`（0.0022），畫質只能用網址 `quality=low` | — |
| 語言 | 介面字串寫死在各個 Screen（英文） | — |
| 開場動畫 | 沒有 | — |
| 章節過場 | Hsu 的播放器在 PR #65（要修），內容還在畫 | `docs/story/cutscenes/` |
| 選角 | 沒有；三位主角外觀都一樣（隊友是膠囊） | `web/js/play/RemotePlayerViews.js` |

## 設計（給實作的人）

照 repo 規則：新功能用新類別、不加 switch，純邏輯要有 `test/`，沒有 `play=1` 時畫面不變。

- **`MenuRouter`（State 模式）**：每個畫面是一個 `MenuScreen` 子類別（`IntroScreen`、`ProfileScreen`、`MainMenuScreen`、`SettingsScreen`、`ChapterSelectScreen`、`CharacterSelectScreen`…），用註冊表登記，`router.go('settings')` 換畫面。流程（下一步去哪）是資料，不是 if/else，方便測試。
- **`Settings`**：一個類別管所有設定（語言、靈敏度、音量分軌：主音量／音效／音樂、畫質、反轉 Y 軸），讀寫注入的 store（測試用假的），改值時發事件，`PlayerController`、音效、`RenderQuality` 各自訂閱。
- **`I18n`**：字串表放 `web/i18n/zh-TW.json`、`en.json`，`t('menu.solo')` 取字；先做繁中和英文。既有 Screen 的字串搬進字串表。
- **`PlayerProfile`**：名字＋遊戲 ID（例如 `NAME#1234`，第一次進來隨機產生，存 localStorage）。線上的 hello 訊息帶上它，隊友名單顯示 ID 避免同名。
- **選角**：`Character` 資料（id、名字、代表武器、外觀參數、頭像圖）放 JSON，用註冊表；server 負責「三人不能選同一位」並廣播選擇結果。選的角色決定隊友看到的模型和 HUD 頭像。代表武器要不要變成開局武器，先不做（會動到平衡）。
- **開場動畫**：先做「標題序列」（黑底→雜訊→MVIDIA 招牌閃爍→遊戲標題，10 秒內，任意鍵跳過），用 CSS／Canvas 或 Three.js 小場景，不依賴過場內容。之後過場畫好再接到單人開打前。

## 選單的長相（M9 第一批，已做）

主選單、多人入口、設定、組隊房間用同一套排版和元件，樣式在 `web/css/menu.css`（`HudAssets` 在 `hud.css` 之後載入，所以也只有 `play=1` 才有）。

- **排版**：字和按鈕排在左邊一欄，右邊留給主視覺。窄視窗（寬 760px 以下）改成上下排、主視覺壓暗當底。
- **主視覺**：`web/assets/ui/menu-gate.jpg`，第二章 MVIDIA 大門和琥珀招牌的遊戲實景（1600×900）。之後漫畫圖畫好，換掉這個檔案就好，程式和 CSS 不用動。
- **顏色**：暖白（`--bone`）是文字，琥珀（`--amber`）是「現在選到的、有鍵盤焦點的」，紅色只給出錯和危急狀態。新畫面照這個用，不要拿紅色當選取色。
- **鍵盤**：↑↓ 和 Tab 在同一個畫面的控制項之間循環（焦點不會跑到選單外），Enter 確認，Esc 回上一頁。滑鼠移到主選單某一行，焦點就跟過去，所以畫面上只會有一行亮著。

| 元件 | 檔案 | 做什麼 |
|---|---|---|
| `MenuEntry` | `web/js/ui/hud/menu/MenuEntry.js` | 主選單的一行：名稱加一句說明。說明的字串鍵是 `<labelKey>.note`，字串表沒有就不顯示 |
| `KeyHints` | `web/js/ui/hud/menu/KeyHints.js` | 選單左下角的按鍵提示；`show(id, visible)` 藏掉在這個畫面沒有用的鍵 |
| `TeamSeats` | `web/js/ui/hud/logic/TeamSeats.js` | 純邏輯：把 server 給的名單排成固定三個座位（`you`／`mate`／`empty`、是不是房主）。有遊戲 ID（`displayId`）就顯示 ID |
| `SeatCard` | `web/js/ui/hud/menu/SeatCard.js` | 畫一個座位：編號（顏色和遊戲裡那位玩家一樣）、名字、「房主」「你」標籤，或虛線框的「等待加入」 |

要在主選單加一個入口：在 `MenuHud` 的 `actions` 加一筆、註冊對應的 `MenuScreen`，再到兩個字串表加 `menu.xxx` 和 `menu.xxx.note`。

多人入口（`OnlineLobbyScreen`）上面是「你的名字」，下面並排兩種進房方式：「我要開隊」（建立隊伍）和「我有編號」（四碼＋加入隊伍），共用一條狀態列（連線中是琥珀燈閃爍、失敗是紅字）。組隊房間（`TeamRoomScreen`）由上到下是隊伍編號和複製鈕、怎麼把編號給隊友、三個座位、接下來會發生什麼；房主看到「開始遊戲」，其他人看到「等房主開始」。剪貼簿被瀏覽器擋住時，編號會被選取起來，按鈕改成提示按 Ctrl+C（Mac 是 ⌘C）。

## 開場標題動畫（M5，已做）

開啟遊戲時先播一段標題序列：黑底 → 雜訊 → MVIDIA 招牌閃爍 → `404 HUANG NOT FOUND`，共 8.5 秒，播完自動進下一個畫面，中途按任意鍵或點一下立刻跳過。第一次來的玩家接「建立玩家檔案」（M4），回訪玩家接主選單。

| 類別 | 檔案 | 做什麼 |
|---|---|---|
| `IntroTimeline` | `web/js/ui/hud/logic/IntroTimeline.js` | 純邏輯：每一段幾秒、第幾秒在哪一段。總長超過 10 秒會直接丟錯（任務的上限寫在程式裡，不是靠人記） |
| `SignFlicker` | `web/js/ui/hud/logic/SignFlicker.js` | 純邏輯：招牌點亮過程的亮度表（暗、閃幾下、亮） |
| `IntroGate` | `web/js/ui/hud/logic/IntroGate.js` | 純邏輯：這次開頁面要不要播。同一個分頁只播一次（sessionStorage）；`debug=1`、`autoplay=1`、帶 `join=` 的邀請連結、換關卡重新載入都不播。`?intro=1` 一定播、`?intro=0` 一定不播 |
| `IntroScreen` | `web/js/ui/hud/IntroScreen.js` | `MenuScreen` 子類別，註冊成 `intro`。自己跑時鐘（滑鼠沒鎖住時 HUD 不會每幀更新），雜訊畫在 96×54 的小 canvas 上放大 |

- 招牌是遊戲實景：`web/assets/ui/intro-sign.jpg`（第二章大門招牌的正面特寫，手電筒關掉）。
- `MenuScreen` 多了兩個可覆寫的方法：`onKey(event)`（回傳 true 表示這個畫面自己處理所有按鍵，`MenuHud` 就不管）和 `hidesHints`（這個畫面不顯示左下角按鍵提示）。之後有畫面要接管鍵盤，覆寫這兩個就好，不用在 `MenuHud` 加判斷。
- 系統設定「減少動態效果」時只顯示標題 2.5 秒，沒有雜訊和閃爍。
- 開場動畫不在返回路徑上：播完用 `MenuHud.replace()` 換畫面，Esc 回不去。
- 瀏覽器自己的快捷鍵（F5、F12、Ctrl／⌘ 加別的鍵）一樣會跳過動畫，但按鍵會照常交給瀏覽器，不會被吃掉。
- **邀請連結遇到第一次來的玩家**：網址帶 `join=` 但玩家還沒取名字時，不會直接用 PLAYER 入房；先出現「建立玩家檔案」，取完名字後直接到多人入口，隊伍編號已經填好，按「加入隊伍」就進去（`OnlineHost.invitation()`、`OnlineLobbyScreen.prefill()`）。已經有名字的玩家照舊直接加入。

## 單人選章節（M6，已做；現在是隱藏的 demo 功能）

選章節畫面：三張卡片，各有遊戲實景圖、「第 N 章」、章名和一句目標。選一張就開始；「返回」回主選單。一般玩家看不到這個畫面，怎麼叫出來見下一節。

| 類別 | 檔案 | 做什麼 |
|---|---|---|
| `CHAPTERS` | `web/js/level/chapters.js` | 章節資料：代號、第幾章、起始關卡、這一章包含哪些關卡（第三章有三層樓）、開場過場的劇本名稱。章名和目標在字串表 `chapter.<id>.title`、`chapter.<id>.goal` |
| `ChapterCatalog` | `web/js/level/ChapterCatalog.js` | 註冊表：列出章節、用關卡名稱找章節。加一章就是加一筆資料 |
| `ChapterLauncher` | `web/js/level/ChapterLauncher.js` | 純邏輯：選了一章之後怎麼開始（見下面三種情況） |
| `ChapterOpenings` | `web/js/level/ChapterOpenings.js` | 這一章的開場過場現在能不能播（過場頁面和劇本檔都在才算） |
| `ChapterTicket` | `web/js/level/ChapterTicket.js` | 換頁之後記得「玩家剛剛選了這一章」（sessionStorage，15 分鐘內有效、只能用一次） |
| `ChapterCard` | `web/js/ui/hud/menu/ChapterCard.js` | 一張章節卡片 |
| `ChapterSelectScreen` | `web/js/ui/hud/ChapterSelectScreen.js` | `MenuScreen` 子類別，註冊成 `chapters` |
| `QuietStart` | `web/js/ui/hud/QuietStart.js` | 換到那一章之後畫面上不顯示任何開始提示（G108 拿掉全螢幕的章節開始畫面，G111 再拿掉下方那行「點一下畫面開始」）；瀏覽器規定要有一次點擊或按鍵才能鎖滑鼠，`ChapterStart` 聽第一次按鍵或點擊 |
| `ObjectiveCornerWidget` | `web/js/ui/hud/ObjectiveCornerWidget.js` | 左上角一行「目標：…」，字串鍵來自關卡 JSON 的 `objective.cornerGoal`；頂端中央的 `StatusLine` 照舊顯示一步一步的提示 |

選了一章之後：

1. **這一章有可以播的開場過場** → 先去過場頁面（`cutscene.html?name=<劇本>`），播完或跳過後回到那一章的關卡，直接進到遊戲（左上角一行目標，點一下或按任意鍵開始）。
2. **沒有過場，而且那一章的起始關卡就是現在載入的關卡** → 直接開打，不換頁。
3. **沒有過場，是別的關卡** → 換到那個關卡（網址的 `server`、`quality` 等選項會保留），直接進到遊戲（左上角一行目標，點一下或按任意鍵開始）。

所以過場還沒做好的章節一樣可以直接玩。

選一章（包括「單人模式」）是新的一場：`ChapterLauncher.launch` 先清掉這個分頁記住的路障（`forgetClearedBlocks`，和 G106 的「重新開始」一樣）。以前在第三章搬開路障後按「回到主畫面」再開新遊戲，打到第三章時路障已經不見，不用送滿燃料就能上二樓（G105 的鎖被跳過）。贏了一章接下一章（`ChapterAdvance` → `ChapterLauncher.enter`）是同一場，不清。

- **接上過場播放器（C1，PR #65）要做的事**：PR #65 合併後，把 `chapters.js` 第一章的 `opening: null` 改成 `opening: 'opening'` 就會先播開場。現在先留 `null`，是因為檔案還不在 repo 裡，先填的話每次開頁面都會多一筆 404。這條路已經用 PR #65 的檔案在本機測過（選第一章 → 過場 → 跳過 → 第一章開始畫面 → 開打）。
- **過場播完要回到哪裡**：去過場頁面時網址會多帶 `&next=index.html?level=<關卡>&play=1&…`（保留 `server`、`quality` 等選項）。PR #65 現在是照劇本 JSON 裡寫死的 `next` 走，會掉這些選項；合併時建議讓過場頁面優先用網址上的 `next`（只接受同一個資料夾下的相對網址）。
- **瀏覽器不讓存 sessionStorage 時**：票存不起來，過場播完會回到主選單、選了又去播過場。所以這種情況下直接跳過過場開始遊戲（`ChapterLauncher.launch`）。
- 現在載入的關卡不是任何一章的起點時（`test`、`mood`、第三章的樓上），選章節畫面多一顆「直接玩目前載入的關卡」，開發時不用繞路。
- 圖片是 `web/assets/ui/chapter-<id>.jpg`（640×360，遊戲實景）。
- 鍵盤：卡片排成一排，所以 ← → 也能移動焦點（在文字輸入框裡 ← → 還是移動游標）。
- `ScreenWidget` 多了實例方法 `describe(status)`（預設呼叫原本的靜態 `describe`），讓需要知道 status 以外資訊的畫面（這裡是「哪一章」）可以覆寫。

## 單人從第一章開始，選章節藏起來

組長決定：單人模式不讓一般玩家選章節，一律從第一章開始；選章節留給 demo，藏起來。

- **單人模式**：主選單按「單人模式」先到設定畫面（見〈單機 AI 隊友（G70）〉），按「開始」之後才是下面的流程：等於選了第一章（`CHAPTERS` 的第一筆），走上面同一條 `ChapterLauncher` 路線：有開場過場先播，播完回到第一章的 `ChapterStartScreen`，點一下開打。按太快、過場頁面還在檢查時，會等檢查完才走，所以不會漏播（`MenuHud.#startStory`）。
- **叫出選章節**：在主選單 **2 秒內連按 5 次 C**。畫面上沒有入口，按鍵提示也不寫。偵測是純邏輯 `SecretKeySequence`（`web/js/ui/hud/logic/SecretKeySequence.js`）：只看實體按鍵（`KeyboardEvent.code`，所以中文輸入法、鍵盤配置都一樣），按住不放的重複、Ctrl／Alt／⌘＋C（複製）不算，中間按了別的鍵就重數，在文字輸入框裡打字也不算。只有主選單會偵測；`MainMenuScreen` 的 `shortcuts` 選項可以註冊更多組隱藏快捷鍵，不用改 `onKey`。
- **網址備案**：網址加 `&chapters=1`，「單人模式」就照舊先進選章節畫面（給不方便按鍵的 demo 情境，例如觸控板簡報）。
- **測試用捷徑**（G100）：網址加 `&start=1`（要和 `play=1` 一起），不播片頭、不進主選單，直接是網址上那一層所屬章節的「第 N 章　章名／點一下開始」，單人模式（AI 隊友照設定）。任何一層都行，例如 `?level=ch3_2f&play=1&start=1`、`?level=ch3_roof&play=1&start=1`；不屬於任何一章的關卡照原本流程。不帶參數時流程不變。判斷在 `StartShortcut`（`web/js/level/StartShortcut.js`，純邏輯），和 `ChapterTicket` 一樣交給 `installGameplay` 的 `chosen`。

## 結算畫面的兩個選擇

全滅（Game Over）和過關（Victory）的結算畫面都有兩顆鈕：「重新開始」（`RESTART_REQUESTED`）和「回到主畫面」（`MENU_REQUESTED`）。↑↓／Tab 換鈕、Enter 按下；焦點一開始在「重新開始」，所以以前「按 Enter 重來」的習慣照舊。

| 類別 | 檔案 | 做什麼 |
|---|---|---|
| `ResultScreen` | `web/js/ui/hud/ResultScreen.js` | 結算畫面的共同父類別，`GameOverScreen`、`VictoryScreen` 繼承。多了「回到主畫面」鈕 |
| `GameplayLifecycle` | `web/js/game/GameplayLifecycle.js` | 單人一局一局重建。`RESULT_ROUTES` 是註冊表：哪個事件 → 新的一局從哪個入口（`RunEntrance`：`first`／`retry`／`menu`）開始 |
| `RunStart`／`RetryStart`／`RunStarts` | `web/js/play/RunStarts.js` | 每個入口怎麼開始（Strategy＋註冊表）：用哪個開始畫面、建好之後要不要馬上要滑鼠 |
| `StoryRestart` | `web/js/level/StoryRestart.js` | 純邏輯：「重新開始」要不要離開這一頁回第一章第一關（G106）；`LocalMode.departures` 把它註冊在 `retry` 入口 |
| `ReadyCheck` | `server/rooms/ReadyCheck.js` | 純邏輯（server）：多人重來時誰按了準備、是不是全員都準備好了 |
| `ReadyRoomScreen` | `web/js/ui/hud/ReadyRoomScreen.js` | `TeamRoomScreen` 子類別，`team-regroup` 狀態時顯示：每個人都有「準備／取消準備」鈕，座位上標「準備好了」 |

**單人**

- **重新開始（G106）**：整個故事從第一章重來，不是在死掉的那一關滿血再打。這一關不是第一章第一關時，`GameplayLifecycle.enter` 先問 `LocalMode.departures`（`RunEntrance` → 會離開這一頁的走法；`retry` 是 `StoryRestart`）：`StoryRestart.leave()` 清掉記住的路障（`forgetClearedBlocks`）、用 `ChapterLauncher.enter` 發票並載入第一章第一關，新的一頁停在「第 1 章／點一下開始」，不播過場；身上的東西、AI 隊友的東西、整場統計都沒有存，所以全部重來。暫停選單的「重新開始」（`PauseExits`）走同一條路。已經在第一章第一關、或這一關不屬於任何一章（測試關卡）時照舊原地重開：不回主選單、不播過場，重建這一局後馬上要滑鼠（`RetryStart`），按鈕本身就是瀏覽器要的那一下點擊，所以通常直接開打；瀏覽器不給時，畫面是這一關所屬章節的「第 N 章　章名／點一下開始」（不屬於任何一章的關卡是原本的開始畫面），點一下就開打。角色、設定、網址選項（`server`、`quality`…）都不變。
- **回到主畫面**：重建這一局並回到主選單（和以前的重新開始一樣）。
- 從上一關帶過來的武器和彈藥（`CarryOverState`）只給第一局；重新開始是全新的一局，用關卡原本的配置。
- **贏了還有下一章**：不顯示勝利的結算畫面，直接播下一章的過場再進下一章（G84，`PlayerStatus.continues`，見 [GAMEPLAY.md](GAMEPLAY.md)「章節串接（G37）」）。只有最後一章的全破畫面和不屬於故事的關卡會停在結算畫面。

**多人**（協定見 [NETWORK.md](NETWORK.md)「全滅後重來」）

- **重新開始**：回到同一隊的組隊房間，隊伍編號、隊友和各自選的角色都保留。每個人按「準備」（可以再按一次取消），座位上看得到誰準備好了；全員都準備好，server 就從**第一章第一關**重新開始（G106），不播過場、不再選角。一進 `regroup` 房間的 `level` 就改成第一章，每個人的頁面（包括還停在結算畫面的隊友）收到後自己載入那一關、用重連票回到原座位，在那裡看到準備畫面。房主不能替大家按開始。
- 第一個按重新開始的人讓整隊回到房間。隊伍本來就在第一章第一關（或不屬於故事的關卡）時不用換頁，還停在結算畫面的隊友不受影響，等他也按重新開始才進房間。
- **回到主畫面**：離開隊伍，回單人主選單。留在房間的人看到名單少一個人；如果剩下的人都已經按了準備，遊戲就直接開始（不會為了離開的人一直等）。
- 準備中斷線的人不算準備好；重連回來要再按一次。座位會保留到重連期限，期限到了才算離開。
- 過關（全破）的結算畫面按重新開始，也是整隊從第一章重來。
- **第一次開始不變**：剛組好隊時還是房主按「開始遊戲」→ 選角 → 開打。只有全滅後重來才用「全員準備」，因為那時大家都在房間裡、角色也選好了；第一次開始要等隊友加入，交給房主決定人到齊了比較清楚。
- 重來時清掉的路障（`cleared`）全部回來，武器彈藥回到第一章原本的配置。

## 多人選角（M8，已做）

房主在組隊房間按「開始遊戲」後，三位玩家各自看到三張角色卡（`HeroSelectScreen`）：人像、代號（A、B、C）、外觀、代表武器，以及「可選」「你的角色」或「某某 選了」。全員選好自動開始；房主另有「不等了，直接開始」。連線協定和 server 的做法寫在 [NETWORK.md](NETWORK.md)「選角（M8）」。

| 類別 | 檔案 | 做什麼 |
|---|---|---|
| `HEROES` | `web/js/game/heroes/heroes.js` | 三位主角的資料（代號、代表武器），server 和瀏覽器共用。名字和外觀描述在字串表 `hero.<id>.name`、`hero.<id>.look` |
| `HeroPicks` | `web/js/game/heroes/HeroPicks.js` | 純邏輯：誰選了誰、先到先得、補滿沒選的人 |
| `StartGate`／`HeroSelectGate` | `server/rooms/StartGate.js` | server 端的 Strategy：按開始到遊戲開始之間要不要先選角 |
| `PickCommand` | `server/commands/RoomCommands.js` | 處理 `pick` 訊息 |
| `HeroLineup` | `web/js/ui/hud/logic/HeroLineup.js` | 純邏輯：從名單算出每張卡的狀態、還在等誰 |
| `HeroPortrait` | `web/js/ui/hud/menu/HeroPortrait.js` | 用 3D 模型的同一組零件（`web/js/play/heroParts.js`）畫正面人像；`crop: 'head'` 只取臉，給 HUD 用 |
| `HeroCard` | `web/js/ui/hud/menu/HeroCard.js` | 一張角色卡 |
| `HeroSelectScreen` | `web/js/ui/hud/HeroSelectScreen.js` | `ScreenWidget` 子類別，`hero-select` 狀態時顯示 |

- **人像是暫代的**：現在是程式依模型畫的色塊人形。正式的漫畫頭像（kyle，規格見 MODEL_WISHLIST.md「主角頭像」）畫好後，只要改 `HeroPortrait`（或讓它改讀圖片），卡片和 HUD 都會跟著換。
- **代表武器只用來介紹**，不影響開局拿什麼。
- **鍵盤**：選角畫面出現時，焦點在第一張還能選的角色卡上，不會在「不等了，直接開始」上（房主在組隊房間按 Enter 開始後手還在 Enter 上）。← → ↑ ↓ 和 Tab 在卡片和按鈕之間循環，不會跑到畫面外。這是 `ScreenWidget` 加上的（`FocusRing`，`web/js/ui/hud/menu/FocusRing.js`），所以組隊房間、結算畫面等全螢幕畫面都一樣；`MenuScreen` 的焦點循環也改用同一個類別。
- **時間**：選角最多 60 秒，畫面上方那句說明會寫出來。
- 選了之後，隊友看到的模型是你選的那位，HUD 左下隊友列的圓形頭像也換成那位的臉。

## 設定分頁和戰鬥 HUD 排版（M9 第二批，已做）

**設定**分成四頁，上面一排分頁鈕：一般（語言）、操作（滑鼠靈敏度、反轉 Y 軸）、音訊（主音量、音效、音樂）、畫面（畫質）。主選單和遊戲中的暫停畫面用的是同一個 `SettingsScreen`，所以兩邊都一樣。

| 類別 | 檔案 | 做什麼 |
|---|---|---|
| `TabStrip` | `web/js/ui/hud/menu/TabStrip.js` | 一排分頁鈕加對應的內容區，一次顯示一頁。鍵盤上整排是「一站」：Tab 和 ↑↓ 只會停在選中的那一顆，← →（Home、End）在這排裡移動並切換 |
| `SensitivityScale` | `web/js/ui/hud/logic/SensitivityScale.js` | 純邏輯：靈敏度顯示成預設值的倍率（`1.00×` 就是遊戲原本的手感）。存檔裡還是原本的數值，所以舊的設定照樣有效 |

要加一個設定：在 `SettingsScreen` 對應分頁那一段加一列；要加一頁：在檔案上面的 `TABS` 加一筆，字串表加 `settings.tab.<id>`。

**戰鬥 HUD** 各就各位（樣式都在 `web/css/hud.css`）：

| 位置 | 內容 | 元件 |
|---|---|---|
| 上方中央 | 任務倒數（小字標題加大字時間），下面一行狀態。最後 30 秒時間變紅。關卡沒有倒數時，狀態列自己在最上面 | `ObjectiveWidget`、`StatusLine` |
| 左下 | 自己的生命在角落，隊友排在上面 | `HealthWidget`、`TeamWidget` |
| 右下 | 手上武器的輪廓，下面是彈量。近戰武器沒有子彈，只留輪廓 | `AmmoWidget` |
| 右側中間 | 道具欄（沒動） | `InventoryWidget` |
| 中央 | 準星和一行短提示（沒動） | `CrosshairWidget`、`PromptWidget` |

- **倒地不只靠顏色**：自己倒地時，生命上面多一行「▼ 倒地　等隊友救援」；隊友倒地是「▼ 倒地」。那個紅色楔形是共用的 CSS class `hud-down`，新元件要標倒地就加這個 class。
- `PlayerStatus` 多了 `down`（自己是不是倒地），單機和連線都有。
- **自己選的角色**：連線時，自己生命數字旁邊多一個圓形頭像，是你選的那位主角的臉（和隊友列的頭像同一種畫法）；單機沒有選角，就沒有頭像。
- **暫停畫面的鍵盤**：↑↓ 和 Tab 在按鈕和設定之間循環（和主選單一樣用 `FocusRing`），Esc 返回。
- 測試 `test/HudLayout.test.js` 會讀 `hud.css` 檢查這幾個位置，之後有人不小心把生命移回右邊，測試會擋下來。

## 拆項（依順序）

| 代號 | 內容 | 相依 | 大小 |
|---|---|---|---|
| M1 | `MenuRouter`＋`MainMenuScreen`（單人、多人、設定三個按鈕），取代現在的 CLICK TO START；多人按鈕進現有的組隊畫面 | — | 中 |
| M2 | `Settings`＋`SettingsScreen`：靈敏度、音量、畫質、反轉 Y；遊戲中 Esc 也能打開 | M1 | 中 |
| M3 | `I18n`：繁中／英文，設定裡切換；既有畫面字串搬進字串表 | M2 | 中 |
| M4 | `PlayerProfile`：第一次進來輸入名字、產生遊戲 ID；線上名單顯示 ID | M1 | 小 |
| M5 | 開場標題動畫（可跳過） | M1 | 小 |
| M6 | 單人選章節＋開打前播該章開場過場（過場還沒好時直接開打） | M1、C1（PR #65） | 小 |
| M7 | 主角模型三位（低多邊形，見 [docs/art/MODEL_WISHLIST.md](../art/MODEL_WISHLIST.md)），隊友不再是膠囊 | — | 中 |
| M8 | 多人選角畫面＋server 防重複＋隊友模型與 HUD 依角色 | M1、M7 | 中 |
| M9 | 介面美術：選單背景、按鈕、頭像（kyle 畫頭像） | M1 | 美術 |

## 主角建模會不會品質很差

做得到，前提是不要追求寫實：

- 遊戲本身是 PSX 低多邊形風格，殭屍（PR #77）每隻 460 面，主角用同一套做法（程式產生的分段人形＋骨架），風格會一致，不會突兀。
- 三位主角靠**剪影和配色**區分就夠：A 短鮑伯頭＋長風衣、B 高馬尾＋軍綠外套、C 側剃辮子＋黑皮衣（設定在 `docs/story/cutscenes/characters.md`）。
- 第一人稱只看得到自己的手和武器；主角模型主要是隊友在看、而且多半在遠處和暗處，細節不重要。
- 「角色好不好看」交給**選角畫面的 2D 頭像**：用漫畫同一個風格畫（kyle），比 3D 模型更能撐住品質。
- 想要更好的 3D 模型時，再請 kyle 依 [MODEL_WISHLIST.md](../art/MODEL_WISHLIST.md) 用 Blender 做，替換程式產生的版本，介面不用改。

## 多人開房選章節與邀請連結（G8q）

建立隊伍前，「我要開隊」下面有三顆章節按鈕（預設是目前網頁所屬的章）。選的章和網頁不同時，網頁先換到那一章（`CreateIntent` 記在這個分頁的 sessionStorage），載好後才送 `create`；組隊房間顯示章節，並有「複製邀請連結」，只在 `team-lobby` 狀態出現。

| 類別 | 檔案 | 做什麼 |
|---|---|---|
| `ChapterChoice` | `web/js/ui/hud/logic/ChapterChoice.js` | 純邏輯：房主選了哪一章、建房的關卡，以及章節和房間章節行的文字 |
| `ChapterPicker` | `web/js/ui/hud/menu/ChapterPicker.js` | 三顆章節切換按鈕，點了寫回 `ChapterChoice` |
| `TeamLinks` | `web/js/net/TeamLinks.js` | 純邏輯：邀請連結（只留 `play`、`server`，加上 `level`、`join`）和換章節頁面的網址 |
| `CreateIntent` | `web/js/net/CreateIntent.js` | 這個分頁「載好那一關就建房」的記號（sessionStorage，讀一次就清掉） |
| `ClipboardWriter` | `web/js/ui/hud/logic/ClipboardWriter.js` | 寫剪貼簿：先用 Clipboard API，再用 `execCommand('copy')`，都不行回報失敗 |
| `InviteButton` | `web/js/ui/hud/menu/InviteButton.js` | 「複製邀請連結」按鈕；複製失敗時顯示可選取的連結欄位 |

## AI 隊友（G51）

組隊畫面（`TeamRoomScreen`，只有房主、只有 lobby）可以把空位換成 AI 隊友。一個人玩的流程：建立隊伍 → 按「新增 AI 隊友」一到兩次 → 開始。單機（不開 server）沒有這個按鈕，單機的 AI 是 G70。

- 按鈕區：「開始」、「新增 AI 隊友」、「離開」。名單還有空位才出現；`starting` 時停用；不是房主、不是 lobby（選角、重來的準備畫面）都看不到。名單下面有一行說明（`team.botNote`：AI 會跟著你、打殭屍、救人，不會替你完成任務），也只有房主在 lobby 看得到。
- 名單上的 AI 座位：名字 `AI 1`／`AI 2`（server 給的，不分語言）、一個 `AI` 小標，房主看得到「移除」。螢幕閱讀器念「AI 1（AI 隊友）」。
- 邀請的人用連結加入一個有 AI 的滿房時，會頂掉最晚加入的 AI，不需要房主先移除。
- 選角時 AI 不選：選角畫面不會寫「等 AI 選角」，真人都選好就開始，AI 拿剩下的角色。全滅重來時準備畫面把 AI 算成準備好（`1/2`），只等真人。
- 瀏覽器只送 `add-bot`／`remove-bot`（`OnlineMode.addBot`／`removeBot`，只有房主才送），名單來自 `room.players[].bot`；`?play=1&debug=1` 時 `__netDebug.addBot()`、`removeBot(id)` 可以用。
- **AI 身手（G80）。** 房間有 AI 座位時，說明那行下面多一排「AI 身手：新手／一般／高手」，就是單人設定畫面那個 `SkillPicker`（同樣的 `solo.skill.*` 字串）。選中的是房間的 `room.botSkill`（沒選過是「一般」）。每個人都看得到；房主在 lobby 可以按，按了送 `bot-skill`（`OnlineMode.setBotSkill`），等 server 回新的 `room` 才換選中的那顆，所以所有人同時看到同一個值；不是房主的人按鈕停用，下面多一行「由房主選擇。」（`team.skillHostOnly`）。`starting` 時按鈕停用，選角和重來的準備畫面沒有這一排。`__netDebug.botSkill('expert')` 可以用。

| 類別 | 檔案 | 改了什麼 |
|---|---|---|
| `RoomSkillChoice`（G80） | `web/js/ui/hud/logic/RoomSkillChoice.js` | 給 `SkillPicker` 用的「設定」：`get` 是房間的身手，`set` 只透過 handler 要求 server 改 |
| `TeamSeats` | `web/js/ui/hud/logic/TeamSeats.js` | 座位記錄多 `id`、`bot`；新的 `canAddBot(roster, size)` |
| `SeatCard` | `web/js/ui/hud/menu/SeatCard.js` | `AI` 小標、「移除」按鈕（`show(..., { removable })`、`onRemove(handler)`） |
| `TeamRoomScreen` | `web/js/ui/hud/TeamRoomScreen.js` | 「新增 AI 隊友」按鈕（`onAddBot`）、`onRemoveBot`、說明一行、`label` 加 `（AI 隊友）`；名單快取多看房主和狀態；G80 多一排 AI 身手（`skill`、`onSkill`、`syncSkill`） |
| `HeroLineup` | `web/js/ui/hud/logic/HeroLineup.js` | `waitingFor`、`complete` 不算 AI |

## 單機 AI 隊友（G70）

主選單「單人模式」先到 `SoloSetupScreen`：標題、一排「你的角色」三張卡（`SoloHeroPicker`，G73）和卡片下面的「不選角色」（G81）、一排「AI 隊友：不帶／1 位／2 位」（`TeammatePicker`）、一排「AI 身手：新手／一般／高手」（`SkillPicker`，G74）、「開始」、「返回」。「開始」就是原本的單人模式（`#startStory`、選章節或直接開始，看 `chapters` 選項）；Esc 回主選單。預設「不帶」，進畫面時焦點在「開始」，所以「單人模式」→ Enter → Enter 跟以前一樣兩下開打。← → 在焦點所在的那一排裡走（角色卡片、數量按鈕、身手按鈕各一排），焦點在「開始」時 ← → 是選單的。

- 數量存在 `Settings.aiTeammates`（0～2，預設 0），重新開始、換層、換章、重新整理都記得；只有 lobby 能改，開打之後改設定不生效。
- 主選單連按 5 次 C 的選章節不經過設定畫面，用記住的數量。
- `MenuHud` 的 `soloSquad: { settings }` 選項打開這個畫面；沒給就完全照舊（舊測試不給）。`createGameplayRun` 的 `menuOptions` 會給。
- 字串：`solo.teammates.*`（zh-TW／en 各 5 個），`menu.solo.note` 改成「從第一章開始，可以帶 AI 隊友」。AI 的名字 `AI 1`／`AI 2` 不進字串表。

| 類別 | 檔案 | 做什麼 |
|---|---|---|
| `SoloSetupScreen` | `web/js/ui/hud/SoloSetupScreen.js` | 設定畫面；`onStart`／`onBack` 由 `MenuHud` 給 |
| `TeammatePicker` | `web/js/ui/hud/menu/TeammatePicker.js` | 三顆數量按鈕，寫 `Settings.aiTeammates` |
| `SettingChoicePicker` | `web/js/ui/hud/menu/SettingChoicePicker.js` | 一排互斥按鈕寫一個設定，說明可以跟著選到的值變；`TeammatePicker`、`SkillPicker` 繼承它 |
| `SkillPicker` | `web/js/ui/hud/menu/SkillPicker.js` | 三顆身手按鈕，寫 `Settings.aiSkill`（線上組隊畫面也用，換成 `RoomSkillChoice`，G80） |
| `SquadLine` | `web/js/ui/hud/logic/SquadLine.js` | 開始畫面 summary 後面的「帶 N 位 AI 隊友」；`ContinueScreen`、`SoloLobbyScreen`（G81）用它 |
| `SoloLobbyScreen` | `web/js/ui/hud/SoloLobbyScreen.js` | 單機「重新開始」而這一關沒有章節時的開始畫面：`LobbyScreen` 的字加上 `SquadLine`（G81）；`LobbyScreen` 本身不改 |
| `SoloHeroPicker` | `web/js/ui/hud/menu/SoloHeroPicker.js` | 三張角色卡（沿用線上的 `HeroCard`），寫 `Settings.soloHero`；只是外觀。卡片下面一顆「不選角色」（`clearButton`，G81）設回 `null`，方向鍵把它當成自己一排 |

## 單機暫停選單的 AI 隊友（G74）

單人暫停選單（`LocalPauseMenu`）最上面兩顆：「加入一位 AI 隊友」「請一位 AI 隊友離開」，按了發 `SQUAD_JOIN_REQUESTED`／`SQUAD_LEAVE_REQUESTED`，由 `SquadCommands` 處理（見 GAMEPLAY.md〈G74〉）。兩顆一直都畫出來，0 位 AI 時「請走」是停用的、2 位時「加入」是停用的；只在遊戲進行中（`playing`／`wave-break`）可按；有人倒地或被撲倒時兩顆都停用，按鈕下面一行寫「有人倒地或被撲倒時，不能加入或請走 AI 隊友。」。按鈕狀態每次 HUD 讀狀態時更新（`PauseEntry.enabled(status)`），暫停時由 `SquadCommands` 在成功後讀一次。線上的暫停選單不變。遊戲中按 G 切換 AI 的「跟著我／守在這裡」（G74b），T 選下一個指令給誰、V 叫 AI 去準星指的地方或撿準星指的武器（G81），都不在選單裡，見 GAMEPLAY.md〈G74〉〈G81〉；線上也一樣按 G（G79，任何真人都可以下令，見 NETWORK.md〈AI 隊友指令（G79）〉），T 和 V 只有單人模式有。設定的「操作」頁列出 G、T、V，G 那一列不再寫「單人模式」。
