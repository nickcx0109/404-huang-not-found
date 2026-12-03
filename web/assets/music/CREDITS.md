# 背景音樂來源

遊戲中（`play=1`）的背景音樂，選曲對照在 [`tracks.json`](tracks.json)，由 `GameMusic` 播放（見 [ARCHITECTURE.md](../../../docs/tech/ARCHITECTURE.md)「音效與遊戲音樂」）。過場的音樂不在這裡，在各過場腳本裡。

授權都是 CC0（公眾領域），2026-12-03 逐首到 OpenGameArt 原始頁面確認，頁面上傳日期都在 2021 年或更早（2010–2021），不是 AI 生成的曲子。CC0 不要求署名，下面仍列出作者表示感謝。

| 檔案 | 用在 | 原始檔案 | 曲名 | 作者 | 授權 | 來源 |
|---|---|---|---|---|---|---|
| `tragic-ambient-main-menu.ogg` | 主選單 | `ambientmain_0.ogg` | Tragic ambient main menu | HaelDB | CC0（頁面同時列 OGA-BY 3.0，取 CC0） | https://opengameart.org/content/tragic-ambient-main-menu |
| `zombies-are-coming.ogg` | 第一章 | `ZombiesAreComing.ogg` | Zombies march | yd | CC0 | https://opengameart.org/content/zombies-march |
| `empty-city.ogg` | 第二章、沒有對照的關卡 | `EmptyCity.ogg` | EmptyCity (Background Music) | yd | CC0 | https://opengameart.org/content/emptycity-background-music |
| `bio-hazard-stage.ogg` | 第三章（總部、2F、頂樓） | `biohazardsv3_0.ogg` | Bio-Hazard (Menu/Stage)，Stage 版 | Centurion_of_war | CC0 | https://opengameart.org/content/bio-hazard-menustage |

署名文字（CC0 不強制，放在片尾或簡報時可用）：

- "Tragic ambient main menu" by HaelDB, CC0, https://opengameart.org/content/tragic-ambient-main-menu
- "Zombies march" by yd, CC0, https://opengameart.org/content/zombies-march
- "EmptyCity (Background Music)" by yd, CC0, https://opengameart.org/content/emptycity-background-music
- "Bio-Hazard (Menu/Stage)" by Centurion_of_war, CC0, https://opengameart.org/content/bio-hazard-menustage

**處理方式**：`node tools/audio/make_music.mjs <下載資料夾>`。每首用 ffmpeg 的 EBU R128 量響度，乘一個固定增益到 -20 LUFS（不壓縮、不改循環接點），轉 44.1 kHz 立體聲、Ogg Vorbis 約 112 kbit/s。主選單曲頭尾各有一段數位靜音，循環時會停頓，所以裁掉（尾巴留 0.35 秒餘韻），其他三首保留原長度。主選單在 `tracks.json` 另外設 `volume: 0.7`，比關卡曲小聲一點。

**換歌**：下載新曲後跑 `node tools/audio/make_music.mjs --one <檔案> <新名稱.ogg>`（頭尾有靜音就加 `--trim`），把 `tracks.json` 裡對應那一行改成新檔名，再把來源和授權補進上表。只能用 CC0 或 CC-BY 4.0（CC-BY 要在上表寫署名文字），不能用 NC／ND、Pixabay、YouTube Audio Library 或 AI 生成的曲子。
