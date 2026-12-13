# 發表簡報生圖 prompt（Gemini 網頁版）

簡報：`slides/aoop-launch/index.tsx`（12/21 發表）。這份檔案列出所有**可以用 AI 生圖**的格子，以及**一定要實拍或截圖、不能生圖**的格子。

## 怎麼用

1. 打開 Gemini 網頁版，把下面某一張的 **Prompt** 整段（英文）貼上送出。
2. Gemini 網頁版沒辦法指定像素尺寸，比例已經寫在 prompt 裡。如果出來的比例不對，再補一句 `Make it 16:9 landscape.`（或 4:3）重新生成。
3. 挑一張，下載後**照「檔名」改名**，放進：
   `slides-openslide\slides\aoop-launch\assets\gen\`
   支援 `.png`、`.jpg`、`.jpeg`、`.webp`（大小寫都可以）。主檔名要跟下面一樣，全小寫。手機的 `.HEIC` 不支援，要先轉成 jpg。
4. 不用改程式。dev server 會自動換掉那一格的「待填」虛線框；檔案不存在時仍顯示待填框，build 也不會壞。
5. 簡報用 `object-fit: cover` 填滿格子，邊緣會被裁掉一點，所以主體要放在畫面中央，四周留空間。
6. 第 4 頁三張殭屍和第 14 頁耳機，從 `gen/` 讀到圖時會自動在左下角標「AI 概念圖」。這是故意的：AI 生成的圖不能假裝成遊戲實機畫面。第 1 頁 poster 不會標，原因見第 5 張。
7. 放完圖後如果要用 `dist/` 上台，記得重跑 `npm.cmd run build`。

共同風格（每段 prompt 已經寫進去，不用另外貼）：末日後、灰綠色調、低多邊形（low-poly）質感、不要文字、不要浮水印。整份簡報是白底編輯風，所以圖本身要乾淨、單一主體、背景簡單。

**殭屍三張（p4）：實機截圖優先。** 同一格也接受 `assets/shots/zombie_tank.png` 等實機截圖，而且 `shots/` 會優先於 `gen/`。有時間從遊戲裡截圖就不要用生圖。下面的外觀描述取自 repo 的 `docs/art/MODEL_WISHLIST.md` 和 `docs/tech/GAMEPLAY.md`：殭屍是程式產生的低多邊形，坦克壯碩、自爆者腫脹偏綠、撲擊者蹲低撲人、整體暗色。

---

## 可生圖：共 5 張

### 1. zombie_tank.png

- **用在**：第 4 頁「我們的殭屍」左欄（坦克，對照 L4D 的 Tank）
- **比例**：16:9 橫幅（格子 520×293）
- **放哪**：`assets/gen/zombie_tank.png`（有實機截圖就改放 `assets/shots/zombie_tank.png`）
- **Prompt**：

```
A single hulking zombie brute standing in the center of an abandoned, overgrown city street, full body visible, three-quarter front view. Massive shoulders, oversized arms hanging forward, small head, torn work clothes, heavy and slow-looking. Low-poly 3D game art style with flat-shaded faceted polygons, like a stylized indie video game model. Post-apocalyptic mood, muted gray-green color palette, overcast diffuse light, light fog, simple uncluttered background with a broken car and cracked asphalt far behind. Subject centered with generous empty margin on all sides. Wide 16:9 landscape composition. No text, no letters, no logos, no watermark, no UI, no blood splatter.
```

### 2. zombie_boomer.png

- **用在**：第 4 頁中欄（自爆者，對照 L4D 的 Boomer）
- **比例**：16:9 橫幅（格子 520×293）
- **放哪**：`assets/gen/zombie_boomer.png`（實機截圖改放 `assets/shots/zombie_boomer.png`）
- **Prompt**：

```
A single bloated zombie in the center of a ruined, empty parking lot, full body visible, three-quarter front view. Swollen round torso, sickly green skin with faint glowing green patches as if about to burst, short legs, torn shirt stretched tight, arms reaching forward. Low-poly 3D game art style with flat-shaded faceted polygons, like a stylized indie video game model. Post-apocalyptic mood, muted gray-green color palette, overcast diffuse light, light haze, simple uncluttered background. Subject centered with generous empty margin on all sides. Wide 16:9 landscape composition. No text, no letters, no logos, no watermark, no UI, no gore.
```

### 3. zombie_hunter.png

- **用在**：第 4 頁右欄（撲擊者，對照 L4D 的 Hunter）
- **比例**：16:9 橫幅（格子 520×293）
- **放哪**：`assets/gen/zombie_hunter.png`（實機截圖改放 `assets/shots/zombie_hunter.png`）
- **Prompt**：

```
A single lean, agile zombie crouched low on all fours in the center of an abandoned, overgrown alley, about to leap forward, full body visible, side three-quarter view. Thin wiry body, long limbs, tattered hooded jacket, head low, coiled like a predator. Low-poly 3D game art style with flat-shaded faceted polygons, like a stylized indie video game model. Post-apocalyptic mood, muted gray-green color palette, overcast diffuse light, light fog, simple uncluttered background with dark brick walls. Subject centered with generous empty margin on all sides. Wide 16:9 landscape composition. No text, no letters, no logos, no watermark, no UI, no gore.
```

### 4. headphones.png（選用）

- **用在**：第 14 頁「AI 做不到的事」左半「音效：要人聽」（不做的話，把那個 `Pending` 框刪掉）
- **比例**：4:3 橫幅（格子 402×302）
- **放哪**：`assets/gen/headphones.png`
- **Prompt**：

```
A still life of one pair of worn over-ear headphones resting on a plain concrete surface, centered, soft side light, shallow depth of field. Slightly scuffed matte dark gray headphones with a coiled cable. Low-poly 3D render style with subtle flat-shaded facets. Post-apocalyptic, quiet and minimal mood, muted gray-green palette, plain light gray background, lots of empty space around the object. 4:3 landscape composition. No text, no letters, no brand logos, no watermark.
```

### 5. teaser_still.png（選用）

- **用在**：第 1 頁預告片的 poster，也就是影片開始播放前、縮圖列和 presenter view 看到的那張靜態圖。不放就沿用 `c1_01-poster.jpg`。這張不經過待填框，所以**不會**自動標「AI 概念圖」，影片一播就被蓋過。
- **比例**：16:9 橫幅（全螢幕 1920×1080）
- **放哪**：`assets/gen/teaser_still.png`
- **Prompt**：

```
Cinematic wide shot of three silhouetted survivors standing back to back in the middle of an empty, ruined city intersection at dusk, a crowd of zombie silhouettes approaching from the fog in the distance. Low-poly 3D game art style with flat-shaded faceted polygons, stylized indie video game look. Post-apocalyptic mood, muted gray-green color palette, dim overcast light, heavy fog, dark vignette. Main figures small and centered, lots of negative space, dark enough that white text could sit on top. Wide 16:9 landscape composition. No text, no letters, no logos, no watermark, no UI, no gore.
```

---

## 可生圖：互動頁（第 6–8 頁）補圖

第 6–8 頁（武器、殭屍、關卡）的卡片缺圖。照上面「怎麼用」的步驟，改名放進 `slides/aoop-launch/assets/gen/`，卡片就會換成圖，不用改程式。殭屍和關卡的大卡片會自動標「AI 概念圖」；武器卡片太小不標。

### 6. zombie_walker.png

- **用在**：第 7 頁「一般殭屍」卡片（310×262，接近 6:5，圖會被裁成這個比例）
- **放哪**：`assets/gen/zombie_walker.png`
- **Prompt**：

```
A single ordinary shambling zombie walking toward the viewer in the center of an abandoned, overgrown city street, full body visible, three-quarter front view. Average build, head hanging low, both arms reaching forward, torn office shirt and trousers, dark grayish skin. Low-poly 3D game art style with flat-shaded faceted polygons, like a stylized indie video game model. Post-apocalyptic mood, muted gray-green color palette, overcast diffuse light, light fog, simple uncluttered background with cracked asphalt and a rusted car far behind. Subject centered with generous empty margin on all sides. Wide 16:9 landscape composition. No text, no letters, no logos, no watermark, no UI, no gore.
```

### 7. zombie_runner.png

- **用在**：第 7 頁「快速殭屍」卡片
- **放哪**：`assets/gen/zombie_runner.png`
- **Prompt**：

```
A single thin, fast zombie sprinting toward the viewer in the center of an abandoned, overgrown city street, full body visible, three-quarter front view, mid-stride with body leaning far forward. Skinny wiry build, long limbs, torn T-shirt and jeans, dark grayish skin, motion conveyed by pose only. Low-poly 3D game art style with flat-shaded faceted polygons, like a stylized indie video game model. Post-apocalyptic mood, muted gray-green color palette, overcast diffuse light, light fog, simple uncluttered background. Subject centered with generous empty margin on all sides. Wide 16:9 landscape composition. No text, no letters, no logos, no watermark, no UI, no gore, no motion blur.
```

### 8. zombie_boss.png

- **用在**：第 7 頁「頂樓 Boss」卡片
- **放哪**：`assets/gen/zombie_boss.png`
- **Prompt**：

```
A single gigantic mutated zombie, about five meters tall, climbing over the edge of a skyscraper rooftop at dusk, full body visible, low-angle three-quarter front view so it looks huge. Grotesquely swollen upper body, enormous long arms, bulging belly, small head with a wide jaw, patches of exposed muscle, dark gray-green skin. A small rocket on a launch pad stands far behind it for scale. Low-poly 3D game art style with flat-shaded faceted polygons, like a stylized indie video game boss model. Post-apocalyptic mood, muted gray-green palette with a dim orange sky, light haze, simple uncluttered background. Subject centered with generous empty margin on all sides. Wide 16:9 landscape composition. No text, no letters, no logos, no watermark, no UI, no gore, no people.
```

### 9. chapter_ch3_2f.png

- **用在**：第 8 頁「總部 2F」卡片（316×210，3:2；沒放就借第三章的圖）
- **放哪**：`assets/gen/chapter_ch3_2f.png`
- **Prompt**：

```
Interior of an abandoned tech company office floor at night: a dark server room with rows of tall server racks, a few blinking status lights, a glass-walled meeting room to the side, overturned office chairs and scattered papers on the floor, emergency lighting. A keycard reader glows faintly beside a closed elevator door at the far end. No people, no zombies. Low-poly 3D game art style with flat-shaded faceted polygons, like a stylized indie video game level. Post-apocalyptic mood, muted gray-green and cold blue palette, light haze. Wide 16:9 landscape composition, eye-level view down the corridor. No text, no letters, no logos, no watermark, no UI.
```

### 10. chapter_roof.png

- **用在**：第 8 頁「頂樓」卡片
- **放哪**：`assets/gen/chapter_roof.png`
- **Prompt**：

```
The flat rooftop of a tall corporate headquarters at dusk, with a small sleek rocket standing upright on a launch pad in the middle, fuel hoses and a metal service tower beside it, helipad markings on the concrete, low parapet walls at the edges and a ruined city skyline far below. No people, no creatures. Low-poly 3D game art style with flat-shaded faceted polygons, like a stylized indie video game level. Post-apocalyptic mood, muted gray-green palette with a dim orange sky, light haze. Wide 16:9 landscape composition, rocket centered with generous empty margin. No text, no letters, no logos, no watermark, no UI.
```

### 11–23. 武器 13 張：weapon_<代號>.png

- **用在**：第 6 頁武器卡片（136×128，圖只放在卡片上半部，用 `contain` 不裁切）
- **比例**：4:3 橫幅
- **放哪**：`assets/gen/weapon_<代號>.png`，代號看下表
- **Prompt**：把下面模板的 `[WEAPON]` 換成表格裡的英文描述，一次生一張。

```
A single [WEAPON], shown alone in the center of the frame, side view, slightly angled. Low-poly 3D game art style with flat-shaded faceted polygons, like a stylized indie video game item icon. Muted post-apocalyptic colors, worn and scratched surfaces, soft studio light, plain light warm-gray background (#E6E6E1), soft shadow under it. The object fills about 80% of the width. 4:3 landscape composition. No text, no letters, no logos, no watermark, no UI, no hands, no people.
```

| 檔名 | 武器 | `[WEAPON]` 換成 |
|---|---|---|
| `weapon_pistol.png` | 手槍 | compact black semi-automatic pistol |
| `weapon_rifle.png` | 步槍 | assault rifle with a curved magazine and a short stock |
| `weapon_smg.png` | 衝鋒槍 | compact submachine gun with a long straight magazine |
| `weapon_shotgun.png` | 霰彈槍 | pump-action shotgun with a worn wooden stock |
| `weapon_revolver.png` | 左輪 | six-shot revolver with a long barrel and a visible cylinder |
| `weapon_sniper.png` | 狙擊槍 | long bolt-action sniper rifle with a large scope |
| `weapon_bat.png` | 球棒 | wooden baseball bat with tape wrapped around the handle |
| `weapon_katana.png` | 武士刀 | katana sword without a sheath, laid diagonally |
| `weapon_chainsaw.png` | 電鋸 | orange and black gasoline chainsaw |
| `weapon_grenade.png` | 手榴彈 | olive green fragmentation hand grenade |
| `weapon_molotov.png` | 汽油彈 | glass bottle of fuel with a rag stuffed in the neck, rag not burning |
| `weapon_bandage.png` | 繃帶 | roll of white medical bandage with a strip of tape |
| `weapon_adrenaline.png` | 腎上腺素 | medical auto-injector pen with a red cap |

---

## 不能生圖：一定要實拍或截圖

這些格子要放真實畫面，AI 生的圖會誤導觀眾。檔案放 `assets/shots/`（影片另外說明），規格和提供人同 `LAUNCH_HANDOFF.md`。

| 頁 | 檔名（`assets/shots/`） | 內容 | 規格 | 誰 |
|---|---|---|---|---|
| 4 | `zombie_tank.png`、`zombie_boomer.png`、`zombie_hunter.png` | 三種殭屍實機截圖（有的話優先於生圖） | 16:9 | 從遊戲截 |
| 9 | `highlight_bots.png` | AI 試玩員跑局畫面（選用） | 16:9 | SWE |
| 9 | `highlight_teammate.png` | 遊戲內 AI 隊友（選用） | 16:9 | 從遊戲截 |
| 9 | `highlight_phone.png` | 手機實機遊玩照片（選用） | 16:9 | Nick |
| 13 | `evo_1.png`～`evo_6.png` | 六個版本的演進截圖，同一機位 | 16:9，格子 248×140 | SWE |
| 14 | `pr_unheard.png` | 「未實際聽過」那個 PR 的截圖，裁到那一行 | 橫條 | SWE |
| 14 | `blender_ai.png` | AI＋Blender 做的模型 | 1:1 淺灰底，正面 3/4 | Nick |
| 14 | `blender_lowpoly.png` | 程式產生的低多邊形模型 | 1:1 淺灰底，正面 3/4 | Nick |
| 14 | （寫在程式裡，不是圖） | 長條比較用的兩個數字：token 用量或檔案大小 | 兩個數字 | Nick |
| 16 | `hud.png` | 遊戲 HUD 截圖，標 1–6 號紅圈 | 1920×1080 | 從遊戲截 |
| 1 | （影片，換 `teaserVideo` import） | 正式預告片 20 秒 | 1920×1080 H.264 有聲 | Nick |
| 8 | （影片，換 `cutsceneVideo` import） | 正式過場片段 10–15 秒 | 1920×1080 mp4 | Nick |
| 20–23 | （影片） | Demo 備援錄影 A–D | 1920×1080 mp4 | Nick |

影片目前沒有自動偵測，要改 `index.tsx` 的 import，做法寫在 `LAUNCH_HANDOFF.md`。
