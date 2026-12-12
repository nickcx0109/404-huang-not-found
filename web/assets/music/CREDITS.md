# 背景音樂來源

遊戲中（`play=1`）的背景音樂，選曲對照在 [`tracks.json`](tracks.json)，由 `GameMusic` 播放（見 [ARCHITECTURE.md](../../../docs/tech/ARCHITECTURE.md)「音效與遊戲音樂」）。過場的音樂不在這裡，在各過場腳本裡。

| 檔案 | 用在 | 原始檔案 | 曲名 | 作者 | 授權 | 來源 |
|---|---|---|---|---|---|---|
| `tragic-ambient-main-menu.ogg` | 主選單 | `ambientmain_0.ogg` | Tragic ambient main menu | HaelDB | CC0（頁面同時列 OGA-BY 3.0，取 CC0） | https://opengameart.org/content/tragic-ambient-main-menu |
| `stage-1.ogg` | 第一章 | `Stage_1.mp3` | Horror Background Music | Cinematic-Soul | Pixabay Content License | https://pixabay.com/music/electronic-horror-background-music-617929/ |
| `stage-2.ogg` | 第二章、沒有對照的關卡 | `Stage_2.mp3` | Horror - Horror Music | vaitsez | Pixabay Content License | https://pixabay.com/music/trap-horror-horror-music-566173/ |
| `stage-3.ogg` | 第三章（總部、2F、頂樓） | `Stage_3.mp3` | Horror - Music | AbsoluteSound | Pixabay Content License | https://pixabay.com/music/horror-scene-horror-music-522786/ |
| `stage-boss.ogg` | 最終王出現後（`tracks.json` 的 `boss`） | `Stage_boss.mp3` | Dark Horror Trailer | Watermello | Pixabay Content License | https://pixabay.com/music/horror-scene-dark-horror-trailer-477117/ |

主選單曲是 CC0（公眾領域），2026-12-03 到 OpenGameArt 原始頁面確認，不是 AI 生成的曲子。四首 `stage-*` 是使用者在 Pixabay 挑的（2026-12-12），用 Pixabay Content License：可以免費放進遊戲、不用署名，但不能把音樂單獨拿去販售或重新散布。檔案和頁面是用曲長對上的（2:56、2:28、1:22、1:19）。兩種授權都不要求署名，下面仍列出作者表示感謝。

署名文字（不強制，放在片尾或簡報時可用）：

- "Tragic ambient main menu" by HaelDB, CC0, https://opengameart.org/content/tragic-ambient-main-menu
- "Horror Background Music" by Cinematic-Soul, Pixabay Content License, https://pixabay.com/music/electronic-horror-background-music-617929/
- "Horror - Horror Music" by vaitsez, Pixabay Content License, https://pixabay.com/music/trap-horror-horror-music-566173/
- "Horror - Music" by AbsoluteSound, Pixabay Content License, https://pixabay.com/music/horror-scene-horror-music-522786/
- "Dark Horror Trailer" by Watermello, Pixabay Content License, https://pixabay.com/music/horror-scene-dark-horror-trailer-477117/

**處理方式**：`node tools/audio/make_music.mjs <下載資料夾>`。每首用 ffmpeg 的 EBU R128 量響度，乘一個固定增益到 -20 LUFS（不壓縮、不改循環接點），轉 44.1 kHz 立體聲、Ogg Vorbis 約 112 kbit/s。主選單、`stage-1`、`stage-boss` 頭尾有一段靜音，循環時會停頓，所以裁掉（尾巴留 0.35 秒餘韻），其他保留原長度。主選單在 `tracks.json` 另外設 `volume: 0.7`，比關卡曲小聲一點。`tracks.json` 的 `gain: 1.74`（+4.8 dB）把所有音樂一起調大：檔案最大聲的片段約 -16.3 LUFS，手槍槍聲最大聲約 -9.7，乘上去之後音樂約 -11.6，是槍聲振幅的 80%（使用者 2026-12-12 要求）。之後換的曲子一樣轉到 -20 LUFS，就會維持這個比例。

**王出場**：`tracks.json` 的 `boss` 是最終王出現（敵人清單裡出現活著的 `boss`，見 `BossSighting`）之後播的曲子，取代該關原本的曲子，一直播到這一輪結束；重來就回到關卡曲。

**換歌**：下載新曲後跑 `node tools/audio/make_music.mjs --one <檔案> <新名稱.ogg>`（頭尾有靜音就加 `--trim`），把 `tracks.json` 裡對應那一行改成新檔名，再把來源和授權補進上表。可以用 CC0、CC-BY 4.0（要在上表寫署名文字）或 Pixabay Content License（2026-12-12 使用者決定放寬，原本不收 Pixabay）；不能用 NC／ND、YouTube Audio Library 或 AI 生成的曲子。
