# 自動試玩

在 repo 根目錄安裝依賴與 Chromium，再啟動試玩。

```sh
npm install
npx playwright install chromium
node tools/playtest/run.mjs --level ch2 --seconds 60
```

| 參數 | 說明 |
| --- | --- |
| `--level` | 起始章節 ch1、ch2 或 ch3，預設 ch2 |
| `--seconds 60` | 牆鐘時間上限。到達結算畫面時提前結束 |
| `--quality` | 遊戲畫質 default、low、medium 或 high |
| `--debug` | 遊戲網址加上 `debug=1`，顯示除錯資訊 |
| `--headed` | 顯示 Chromium 視窗 |
| `--out <dir>` | 輸出資料夾，預設在 OS 暫存區建立獨立目錄 |
| `--port 0` | 本機服務連接埠，0 會選擇可用的連接埠 |
| `--warn-p95-ms 50` | p95 幀時間高於此毫秒值時給 WARN |
| `--fail-p99-ms 250` | p99 幀時間高於此毫秒值時給 FAIL |
| `--shot-every 5` | 截圖間隔秒數，另拍起始及結束畫面 |
| `--brain` | 規則策略 rules 或 OpenAI 策略 llm |
| `--skill 0.6` | 規則策略的熟練度，範圍 0–1。低熟練度會增加瞄準誤差、反應延遲和短暫停止追蹤的機率 |
| `--seed 1` | 規則策略使用的 32 位元無號整數種子。相同種子和狀態序列會產生相同決策。即時遊戲的影格時間與事件可能不同 |

工具會啟動並關閉本機靜態服務。`play=1&autoplay=1` 掛載單人試玩的 `window.__autoplay`。`start()` 等待武器資源並啟用虛擬操作，`snapshot()` 讀取遊戲狀態，`apply(action)` 接收策略輸入。移動使用原本的速度和碰撞流程，開火走 WeaponTrigger，換彈與換武器走遊戲事件，互動共用 E 鍵流程。遊戲由一般動畫迴圈推進。

新增策略時繼承 `Brain` 並實作 `decide(state)`。規則策略瞄準最近的殭屍，無敵人時沿目標與出生點巡邏。LLM 模式每 1.5 秒嘗試一次決策，需在啟動前設定 `OPENAI_API_KEY`。該模式會把文字狀態送至 OpenAI，預設使用 `gpt-4o-mini`。API 憑證留在 Node 行程內。

試跑目錄會保存 WebM 錄影、定時 JPEG 與 `contact-sheet.jpg`。`log.json` 包含位置、生命值、武器與彈藥、擊殺、殭屍數、波次、傷害、倒地及瀏覽器錯誤。`summary.json` 也會印到終端。幀時間以毫秒回報平均值、p95 和 p99。1% low FPS 為最慢 1% 影格的平均幀時間換算成 FPS。效能判定先檢查 p99 的 FAIL 門檻，再檢查 p95 的 WARN 門檻。

- PASS 表示試跑完成且未觸發下列條件。
- WARN 表示主控台錯誤、玩家落敗、持續移動指令下連續 3 秒未離開半徑 0.25 公尺的區域，或位置／移動路徑疑似穿越碰撞體。疑似穿牆與卡住可用截圖及時間戳複核。
- FAIL 表示出界、瀏覽器未捕捉例外或 runner／清理失敗，會傳回結束碼 1。
