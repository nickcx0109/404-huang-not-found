import {
  type DesignSystem,
  type Page,
  type SlideMeta,
  type SlideTransition,
  Step,
  Steps,
  useIsActivePage,
} from '@open-slide/core';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import teaserVideo from './assets/trailer_v4.mp4';
import teaserPoster from './assets/trailer_v4-poster.jpg';
import cutsceneVideo from './assets/c1_city.mp4';
import cutscenePoster from './assets/c1_city-poster.jpg';
import demoFullVideo from './assets/demo_full.mp4';
import demoFullPoster from './assets/demo_full-poster.jpg';
import qrImg from './assets/play-qr.svg';

/* ============================================================
 * 白底編輯式發表會（規格：handoff/slide-art-direction.md v1）
 * 白底講故事、黑底放產品；一個訊號紅；12 欄網格；字重只用 400/700。
 * ============================================================ */

export const design: DesignSystem = {
  palette: { bg: '#F5F5F3', text: '#121212', accent: '#D63A22' },
  fonts: {
    display: '"Segoe UI Variable Display", "Segoe UI", "Noto Sans TC", "Microsoft JhengHei", sans-serif',
    body: '"Segoe UI Variable Display", "Segoe UI", "Noto Sans TC", "Microsoft JhengHei", sans-serif',
  },
  typeScale: { hero: 360, body: 32 },
  radius: 0,
};

// 不在 DesignSystem 裡的值，寫成一般常數
const INK = 'var(--osd-text)';
const SIGNAL = 'var(--osd-accent)';
const INK2 = '#3A3A3A';
const MUTED = '#5F5F5F';
const FAINT = '#8A8A86'; // 只給裝飾，不給文字
const RULE = '#BDBDB7';
const PANEL = '#E6E6E1';
const PANEL2 = '#D6D6D0';
const PAPER = '#FFFFFF';
const NIGHT = '#0E0E0E';
const NIGHT_TEXT = '#F5F5F3';
const NIGHT_MUTED = '#9A9A96';
const SIGNAL_DARK = '#FF5A3D';
const NUM = 'Bahnschrift, "Segoe UI", sans-serif';
const MONO = 'Consolas, "Cascadia Mono", "Noto Sans TC", monospace';
const HAIR = 2; // 細線最少 2px
const BOLD = 3; // 表頭線、圖中的主連線

const colX = (col: number) => 120 + (col - 1) * 142;
const span = (cols: number) => cols * 142 - 24;

const PLAY_URL = 'http://140.113.89.210:8787/';

/* ---------- 選用圖片：放進資料夾就自動顯示，沒放就維持「待填」框 ----------
 * assets/gen/   ：AI 生圖（Gemini），檔名見 slides-openslide/gemini_prompts.md
 * assets/shots/ ：實機截圖／照片，檔名見 slides-openslide/LAUNCH_HANDOFF.md
 * 副檔名 png／jpg／jpeg／webp 都可以；資料夾是空的或不存在，build 也不會失敗。
 * 圖片一律 object-fit: cover 填滿框，比例不同會被裁切。
 */
declare global {
  interface ImportMeta {
    glob<T = unknown>(
      pattern: string | string[],
      options?: { eager?: boolean; query?: string; import?: string },
    ): Record<string, T>;
  }
}
const IMG_FILES = import.meta.glob<string>(
  [
    './assets/gen/*.{png,jpg,jpeg,webp,PNG,JPG,JPEG,WEBP}',
    './assets/shots/*.{png,jpg,jpeg,webp,PNG,JPG,JPEG,WEBP}',
  ],
  { eager: true, query: '?url', import: 'default' },
);
const IMG: Record<string, string> = {};
for (const [path, url] of Object.entries(IMG_FILES)) {
  const m = path.match(/\/assets\/(gen|shots)\/([^/]+)\.[a-z]+$/i);
  if (m) IMG[`${m[1]}/${m[2].toLowerCase()}`] = url;
}
/** 依序找第一個存在的圖（key 形如 'shots/hud'、'gen/zombie_tank'） */
const findImg = (keys?: string[]) => {
  for (const k of keys ?? []) if (IMG[k]) return { key: k, url: IMG[k] };
  return undefined;
};

/* ---------- 轉場：全份只有一種（hold + 240ms 淡入上移 6px） ---------- */

const EASE_OUT = 'cubic-bezier(0, 0, 0.2, 1)';
const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)';
const HOLD: Keyframe[] = [{ opacity: 1 }, { opacity: 1 }];

export const transition: SlideTransition = {
  duration: 240,
  exit: { duration: 240, easing: EASE_IN, keyframes: HOLD },
  enter: {
    duration: 240,
    easing: EASE_OUT,
    keyframes: [
      { opacity: 0, transform: 'translateY(6px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ],
  },
};

/* ---------- keyframes（只播一次，皆由 useIsActivePage 控制） ---------- */

const KEYFRAMES = `
@keyframes al-fade{from{opacity:0}to{opacity:1}}
@keyframes al-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes al-grow-x{from{transform:scaleX(0)}to{transform:scaleX(1)}}
`;
if (typeof document !== 'undefined') {
  let st = document.getElementById('osd-styles-aoop-launch');
  if (!st) {
    st = document.createElement('style');
    st.id = 'osd-styles-aoop-launch';
    document.head.appendChild(st);
  }
  if (st.textContent !== KEYFRAMES) st.textContent = KEYFRAMES;
}

/* ============================================================
 * 共用元件
 * ============================================================ */

const page: CSSProperties = {
  position: 'relative',
  width: '100%',
  height: '100%',
  background: 'var(--osd-bg)',
  color: INK,
  fontFamily: 'var(--osd-font-body)',
  fontVariantNumeric: 'tabular-nums',
};

const night: CSSProperties = { ...page, background: NIGHT, color: NIGHT_TEXT };

const abs = (left: number, top: number, extra: CSSProperties = {}): CSSProperties => ({
  position: 'absolute',
  left,
  top,
  ...extra,
});

/** 眉標：編號（Bahnschrift 600 24px 訊號紅）＋段落名（24px 700） */
const Eyebrow = ({ n, label }: { n: string; label: string }) => (
  <div style={abs(120, 112, { display: 'flex', alignItems: 'baseline', gap: 16, fontSize: 24, lineHeight: 1.3 })}>
    <span style={{ fontFamily: NUM, fontWeight: 600, color: SIGNAL }}>{n}</span>
    <span style={{ fontWeight: 700 }}>{label}</span>
  </div>
);

/** 頁標題：72px 700，行高 1.25，從 y 152 開始 */
const Title = ({ children, width = 1680 }: { children: ReactNode; width?: number }) => (
  <h1
    style={abs(120, 152, {
      width,
      margin: 0,
      fontFamily: 'var(--osd-font-display)',
      fontSize: 72,
      fontWeight: 700,
      lineHeight: 1.25,
    })}
  >
    {children}
  </h1>
);

const Subtitle = ({ top, children }: { top: number; children: ReactNode }) => (
  <p style={abs(120, top, { margin: 0, fontSize: 36, lineHeight: 1.4, color: INK2 })}>{children}</p>
);

/** 程式名稱（行內） */
const Code = ({ children, size }: { children: ReactNode; size?: number }) => (
  <span style={{ fontFamily: MONO, fontWeight: 400, fontSize: size }}>{children}</span>
);

/** 小 QR：120×120 保留區（x 1680–1800、y 920–1040），12px 白邊；左邊兩行「用電腦開啟／掃碼或輸入網址」 */
const QrSmall = ({ dark = false }: { dark?: boolean }) => {
  // 黑底頁白邊加寬到 18px，box 向左上多佔 12px，維持 QR 本體 96px
  const pad = dark ? 18 : 12;
  const box = 96 + pad * 2;
  return (
    <>
      <div style={abs(1800 - box, 1040 - box, { width: box, height: box, padding: pad, background: PAPER, boxSizing: 'border-box' })}>
        <img src={qrImg} alt={`用電腦開啟 ${PLAY_URL}`} style={{ width: 96, height: 96, display: 'block' }} />
      </div>
      <div
        style={abs(1800 - box - 16 - 200, 1040 - 62, {
          width: 200,
          textAlign: 'right',
          fontSize: 24,
          lineHeight: 1.3,
          color: dark ? NIGHT_MUTED : MUTED,
        })}
      >
        用電腦開啟
        <br />
        掃碼或輸入網址
      </div>
    </>
  );
};

/** 頁尾左邊：資料來源（24px MUTED），對齊 QR 下緣 */
const Source = ({ children }: { children: ReactNode }) => (
  <div style={abs(120, 1040 - 31, { width: 1300, fontSize: 24, lineHeight: 1.3, color: MUTED })}>{children}</div>
);

/** 大 QR：480px QR＋32px 白邊（封面、結尾同位置同尺寸） */
const QrLarge = () => (
  <>
    <div style={abs(colX(9), 250, { width: 544, height: 544, padding: 32, background: PAPER, boxSizing: 'border-box' })}>
      <img src={qrImg} alt={`用電腦開啟 ${PLAY_URL}`} style={{ width: 480, height: 480, display: 'block' }} />
    </div>
    <div style={abs(colX(9), 818, { fontSize: 40, fontWeight: 700, lineHeight: 1.3 })}>用電腦開啟：掃碼或輸入網址</div>
  </>
);

const Url = ({ top }: { top: number }) => (
  <div style={abs(colX(9), top, { fontFamily: MONO, fontSize: 28, lineHeight: 1.3, color: MUTED })}>{PLAY_URL}</div>
);

/**
 * 待填佔位：2px 虛線 FAINT 外框，左上角 Consolas 24px 訊號紅「待填：（內容）・（誰提供）」。
 * 只在排練時出現；正式上台前換成素材或刪掉。notes 裡有同樣的「待填」字樣可 grep。
 * src：依序找 assets/shots、assets/gen 裡的圖，找到就顯示圖、不顯示框。
 * 用到 gen/ 的 AI 生圖且 concept=true 時，左下角加「AI 概念圖」小字，避免被當成實機畫面。
 */
const Pending = ({
  x,
  y,
  w,
  h,
  label,
  dark = false,
  labelLeft = 16,
  src,
  concept = false,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  dark?: boolean;
  labelLeft?: number;
  src?: string[];
  concept?: boolean;
}) => {
  const found = findImg(src);
  if (found) {
    return (
      <div style={abs(x, y, { width: w, height: h, overflow: 'hidden', background: dark ? NIGHT : PANEL })}>
        <img src={found.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        {concept && found.key.startsWith('gen/') ? (
          <div
            style={abs(0, h - 36, {
              background: 'rgba(14,14,14,0.72)',
              color: NIGHT_TEXT,
              fontSize: 24,
              lineHeight: '36px',
              padding: '0 12px',
            })}
          >
            AI 概念圖
          </div>
        ) : null}
      </div>
    );
  }
  return <PendingBox x={x} y={y} w={w} h={h} label={label} dark={dark} labelLeft={labelLeft} />;
};

const PendingBox = ({
  x,
  y,
  w,
  h,
  label,
  dark = false,
  labelLeft = 16,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  dark?: boolean;
  labelLeft?: number;
}) => (
  <div
    style={abs(x, y, {
      width: w,
      height: h,
      border: `${HAIR}px dashed ${FAINT}`,
      boxSizing: 'border-box',
    })}
  >
    <div
      style={abs(labelLeft, 12, {
        right: 16,
        fontFamily: MONO,
        fontSize: 24,
        lineHeight: 1.3,
        color: dark ? SIGNAL_DARK : SIGNAL,
        whiteSpace: 'pre-line',
      })}
    >
      {label}
    </div>
  </div>
);

/** 行內待填（標題裡的數字等） */
const PendingInline = ({ children, size = '0.5em' }: { children: ReactNode; size?: number | string }) => (
  <span
    style={{
      display: 'inline-block',
      border: `${HAIR}px dashed ${FAINT}`,
      padding: '0 12px',
      fontFamily: MONO,
      fontWeight: 400,
      fontSize: size,
      lineHeight: typeof size === 'number' ? 1.3 : 1.6,
      verticalAlign: 'middle',
      color: SIGNAL,
    }}
  >
    {children}
  </span>
);

/** 標籤：直角、2px INK 外框、24px 700 */
const Tag = ({ children }: { children: ReactNode }) => (
  <span
    style={{
      display: 'inline-block',
      border: `${HAIR}px solid ${INK}`,
      padding: '2px 12px',
      fontSize: 24,
      fontWeight: 700,
      lineHeight: 1.3,
    }}
  >
    {children}
  </span>
);

type Pt = [number, number];

/** 連線：直線或 90° 轉角線，實心三角箭頭（寬 14、高 12）。draw=true 時（且是目前頁）用 dashoffset 畫出來一次。 */
const Wire = ({
  pts,
  color = INK,
  w = BOLD,
  arrow = true,
  draw = false,
  delay = 0,
  dash,
}: {
  pts: Pt[];
  color?: string;
  w?: number;
  arrow?: boolean;
  draw?: boolean;
  delay?: number;
  dash?: string;
}) => {
  const active = useIsActivePage();
  const anim = draw && active;
  const line = pts.slice();
  let tri = '';
  if (arrow && pts.length >= 2) {
    const [x1, y1] = pts[pts.length - 2];
    const [x2, y2] = pts[pts.length - 1];
    const a = Math.atan2(y2 - y1, x2 - x1);
    const bx = x2 - 12 * Math.cos(a);
    const by = y2 - 12 * Math.sin(a);
    const px = 7 * Math.cos(a + Math.PI / 2);
    const py = 7 * Math.sin(a + Math.PI / 2);
    tri = `${x2},${y2} ${bx + px},${by + py} ${bx - px},${by - py}`;
    line[line.length - 1] = [bx + 0.5 * Math.cos(a), by + 0.5 * Math.sin(a)];
  }
  let d = '';
  for (let i = 0; i < line.length; i++) d += `${i === 0 ? 'M' : 'L'}${line[i][0]} ${line[i][1]} `;
  return (
    <svg width={1920} height={1080} style={abs(0, 0, { pointerEvents: 'none', overflow: 'visible' })}>
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={w}
        strokeLinejoin="miter"
        strokeLinecap="butt"
        pathLength={anim ? 1 : undefined}
        strokeDasharray={anim ? 1 : dash}
        style={anim ? { strokeDashoffset: 1, animation: `al-draw 700ms ${EASE_OUT} ${delay}ms forwards` } : undefined}
      />
      {tri ? (
        <polygon
          points={tri}
          fill={color}
          style={anim ? { opacity: 0, animation: `al-fade 160ms linear ${delay + 620}ms forwards` } : undefined}
        />
      ) : null}
    </svg>
  );
};

/** 線上的標籤：24px 文字放在 bg 色小底塊上，蓋住線段 */
const WireLabel = ({ cx, cy, children }: { cx: number; cy: number; children: ReactNode }) => (
  <div style={abs(cx, cy, { transform: 'translate(-50%, -50%)' })}>
    <div style={{ background: 'var(--osd-bg)', padding: '2px 12px', fontSize: 24, lineHeight: 1.3, color: MUTED }}>{children}</div>
  </div>
);

/** 細線（水平或垂直） */
const HLine = ({ x, y, w, color = RULE, t = HAIR }: { x: number; y: number; w: number; color?: string; t?: number }) => (
  <div style={abs(x, y, { width: w, height: t, background: color })} />
);
const VLine = ({ x, y, h, color = RULE, t = HAIR }: { x: number; y: number; h: number; color?: string; t?: number }) => (
  <div style={abs(x, y, { width: t, height: h, background: color })} />
);

/**
 * 影片：只有觀眾正在看的那一份（useIsActivePage）才 play；其他份 pause、歸零、muted。
 * 縮圖列、總覽格、presenter view 都只看到 poster。
 * 有聲播放被瀏覽器擋下時，自動改成靜音播放（規格的備案）。
 */
const ScreenVideo = ({
  src,
  poster,
  sound = false,
  endBlack = false,
}: {
  src: string;
  poster: string;
  sound?: boolean;
  endBlack?: boolean;
}) => {
  const active = useIsActivePage();
  const ref = useRef<HTMLVideoElement>(null);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    setEnded(false);
    if (!active) {
      v.pause();
      v.muted = true;
      try {
        v.currentTime = 0;
      } catch {
        /* metadata 還沒載入時忽略 */
      }
      return;
    }
    try {
      v.currentTime = 0;
    } catch {
      /* ignore */
    }
    v.muted = !sound;
    let cancelled = false;
    v.play().catch((err: unknown) => {
      // 只有「瀏覽器擋有聲自動播放」才改靜音重播；
      // 換頁或 effect 重跑造成的 AbortError 不能把聲音關掉。
      if (cancelled || (err instanceof DOMException && err.name !== 'NotAllowedError')) return;
      v.muted = true;
      v.play().catch(() => {});
    });
    return () => {
      cancelled = true;
      v.pause();
    };
  }, [active, sound]);
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      playsInline
      preload={active ? 'auto' : 'none'}
      data-launch-video={active ? 'active' : 'idle'}
      onEnded={() => {
        if (endBlack) setEnded(true);
      }}
      style={abs(0, 0, {
        width: 1920,
        height: 1080,
        objectFit: 'cover',
        display: 'block',
        background: NIGHT,
        opacity: ended ? 0 : 1,
      })}
    />
  );
};

/* ============================================================
 * 1　預告（黑底放映）
 * ============================================================ */

const Teaser: Page = () => (
  <div style={night}>
    <ScreenVideo src={teaserVideo} poster={findImg(['gen/teaser_still'])?.url ?? teaserPoster} sound endBlack />
    <Pending
      x={120}
      y={912}
      w={1040}
      h={64}
      dark
      label="待填：正式預告片 20 秒（目前是 5 秒彩排替身）・張量"
    />
  </div>
);

/* ============================================================
 * 2　封面＋QR
 * ============================================================ */

const Cover: Page = () => (
  <div style={page}>
    <div style={abs(120, 196, { fontSize: 28, fontWeight: 700, lineHeight: 1.3 })}>AOOP 期末專題・第 8 組</div>
    <div
      style={abs(108, 250, {
        fontFamily: NUM,
        fontWeight: 600,
        fontSize: 'var(--osd-size-hero)',
        lineHeight: 0.9,
        letterSpacing: '-0.02em',
      })}
    >
      4<span style={{ color: SIGNAL }}>0</span>4
    </div>
    <div style={abs(120, 590, { fontSize: 96, fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.01em' })}>
      huang-not-found
    </div>
    <div style={abs(120, 724, { fontSize: 36, lineHeight: 1.4, color: INK2 })}>三人合作的網頁殭屍射擊</div>
    <QrLarge />
    <div style={abs(colX(9), 876, { fontSize: 28, lineHeight: 1.3, color: MUTED })}>單人直接開始・連線一隊最多 3 人</div>
    <Url top={920} />
  </div>
);

/* ============================================================
 * 3　動機
 * ============================================================ */

const MOT_TOP = 360;

/** 動機一欄：頂端粗線＋編號＋一個詞＋兩行說明 */
const Motive = ({ col, n, word, children }: { col: number; n: string; word: string; children: ReactNode }) => (
  <div style={abs(colX(col), MOT_TOP, { width: span(4) - 24 })}>
    <div style={{ height: BOLD, background: INK }} />
    <div style={{ marginTop: 24, display: 'flex', alignItems: 'baseline', gap: 20 }}>
      <span style={{ fontFamily: NUM, fontWeight: 600, fontSize: 40, color: SIGNAL }}>{n}</span>
      <span style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.2 }}>{word}</span>
    </div>
    <div style={{ marginTop: 20, fontSize: 34, lineHeight: 1.5, color: INK2 }}>{children}</div>
  </div>
);

const Motivation: Page = () => (
  <div style={page}>
    <Eyebrow n="01" label="動機" />
    <Title>想做一款貼網址就能和朋友一起玩的遊戲</Title>

    <Motive col={1} n="01" word="一起玩">
      不用安裝、不用註冊，貼一個網址，三個人就能連線。
    </Motive>
    <VLine x={colX(5) - 13} y={MOT_TOP} h={360} />
    <Motive col={5} n="02" word="練 OOP">
      殭屍和武器種類多、行為相近又不同，正好練繼承和多型。
    </Motive>
    <VLine x={colX(9) - 13} y={MOT_TOP} h={360} />
    <Motive col={9} n="03" word="AI 能參與">
      網頁專案全是文字檔，AI 能從程式、關卡寫到測試。
    </Motive>

    <div style={abs(120, 800, { fontSize: 30, lineHeight: 1.4, color: INK2 })}>
      11/11 決定放棄 Unity，改做網頁版（Three.js＋Node）。
    </div>
    <QrSmall />
  </div>
);

/* ============================================================
 * 4　劇情
 * ============================================================ */

const ST_X = colX(8); // 右欄（章節線）起點 1114
const ST_Y = [340, 490, 640, 790]; // 四個節點頂（章節到頂樓 Boss，不講最後的逃往火星）

/** 章節線上的一站：圓點＋章名＋一句話 */
const StoryStop = ({ i, n, name, last = false, boss = false, children }: { i: number; n: string; name: string; last?: boolean; boss?: boolean; children: ReactNode }) => (
  <>
    {last ? null : <VLine x={ST_X + 13} y={ST_Y[i] + 28} h={ST_Y[i + 1] - ST_Y[i]} color={INK} />}
    <div
      style={abs(ST_X, ST_Y[i] + 14, {
        width: 28,
        height: 28,
        borderRadius: '50%',
        boxSizing: 'border-box',
        background: boss ? SIGNAL : 'var(--osd-bg)',
        border: `${BOLD}px solid ${boss ? SIGNAL : INK}`,
      })}
    />
    <div style={abs(ST_X + 56, ST_Y[i], { width: 1800 - ST_X - 56 })}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
        <span style={{ fontFamily: NUM, fontWeight: 600, fontSize: 28, color: boss ? SIGNAL : MUTED }}>{n}</span>
        <span style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.25, color: boss ? SIGNAL : INK }}>{name}</span>
      </div>
      <div style={{ marginTop: 4, fontSize: 28, lineHeight: 1.4, color: INK2 }}>{children}</div>
    </div>
  </>
);

const Story: Page = () => (
  <div style={page}>
    <Eyebrow n="02" label="劇情" />
    <Title>三位主角闖進 MVIDIA 總部，把老黃救出來</Title>
    <Subtitle top={266}>老黃的晶片讓全城變成殭屍；逃生火箭只認他的指紋，得把他活著救出來。</Subtitle>

    <div style={abs(120, 330, { width: span(6), height: Math.round((span(6) * 9) / 16), overflow: 'hidden', background: NIGHT })}>
      <img src={cutscenePoster} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
    </div>
    <div style={abs(120, 330 + Math.round((span(6) * 9) / 16) + 12, { fontSize: 24, lineHeight: 1.3, color: MUTED })}>
      過場畫面：MVIDIA 總部（AI 生成）
    </div>

    <StoryStop i={0} n="1" name="逃離森林">大霧中撤出營地，找到裝甲吉普車衝向總部</StoryStop>
    <StoryStop i={1} n="2" name="堅守陣地">大門自己封住：一人解電子鎖，兩人擋殭屍</StoryStop>
    <StoryStop i={2} n="3" name="總部救人">裝好燃料、找到權限卡，搭電梯往頂樓去</StoryStop>
    <StoryStop i={3} n="4" name="頂樓 Boss" last boss>巨型殭屍吞了老黃，三人合力打倒牠、把人救出來</StoryStop>

    <QrSmall />
  </div>
);

/* ============================================================
 * 5　玩法 brief
 * ============================================================ */

const FLOW_Y = 420; // 流程線 y
const FLOW_X = [134, 473, 812, 1151, 1490]; // 五站圓心 x

/** 一局流程的一站：上方章名、圓點、下方一句 */
const FlowStop = ({ i, tag, end = false, children }: { i: number; tag: string; end?: boolean; children: ReactNode }) => (
  <>
    <div
      style={abs(FLOW_X[i] - 16, FLOW_Y - 16, {
        width: 32,
        height: 32,
        borderRadius: '50%',
        boxSizing: 'border-box',
        background: end ? SIGNAL : 'var(--osd-bg)',
        border: `${BOLD}px solid ${end ? SIGNAL : INK}`,
      })}
    />
    <div style={abs(FLOW_X[i] - 16, FLOW_Y - 64, { fontSize: 24, fontWeight: 700, lineHeight: 1.3, color: end ? SIGNAL : MUTED, whiteSpace: 'nowrap' })}>{tag}</div>
    <div style={abs(FLOW_X[i] - 16, FLOW_Y + 32, { width: 300, fontSize: 30, lineHeight: 1.4 })}>{children}</div>
  </>
);

/** 鍵帽 */
const Key = ({ children, wide = false }: { children: ReactNode; wide?: boolean }) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: wide ? 92 : 46,
      height: 46,
      padding: '0 8px',
      boxSizing: 'border-box',
      border: `${HAIR}px solid ${INK}`,
      borderBottomWidth: 5,
      borderRadius: 6,
      fontFamily: NUM,
      fontWeight: 600,
      fontSize: 24,
      lineHeight: 1,
      background: PAPER,
    }}
  >
    {children}
  </span>
);
const KeyRow = ({ y, children }: { y: number; children: ReactNode }) => (
  <div style={abs(120, y, { display: 'flex', alignItems: 'center', gap: 10, fontSize: 28, lineHeight: 1.3, color: INK2, whiteSpace: 'nowrap' })}>{children}</div>
);
const KeyGap = () => <span style={{ width: 22 }} />;

/** 人形圖示：ai = 紅色虛線（AI 隊友） */
const Person = ({ ai = false }: { ai?: boolean }) => (
  <svg width={56} height={72} style={{ display: 'block' }}>
    <circle cx={28} cy={16} r={13} fill={ai ? 'none' : '#121212'} stroke={ai ? '#D63A22' : 'none'} strokeWidth={3} strokeDasharray={ai ? '5 4' : undefined} />
    <path d="M6 70 L6 50 Q6 34 28 34 Q50 34 50 50 L50 70 Z" fill={ai ? 'none' : '#121212'} stroke={ai ? '#D63A22' : 'none'} strokeWidth={3} strokeDasharray={ai ? '5 4' : undefined} />
  </svg>
);

const PLAY_TOP = 600; // 下半三欄頂

const PlayHead = ({ x, children }: { x: number; children: ReactNode }) => (
  <div style={abs(x, PLAY_TOP + 18, { fontSize: 32, fontWeight: 700, lineHeight: 1.3 })}>{children}</div>
);

const Gameplay: Page = () => (
  <div style={page}>
    <Eyebrow n="03" label="怎麼玩" />
    <Title>一隊 1–3 人，從森林一路打到頂樓 Boss</Title>

    {/* 一局流程 */}
    <HLine x={FLOW_X[0]} y={FLOW_Y - 1} w={FLOW_X[4] - FLOW_X[0]} color={INK} t={BOLD} />
    <FlowStop i={0} tag="第一章　逃離森林">找到車，撤離森林</FlowStop>
    <FlowStop i={1} tag="第二章　堅守陣地">守住大門，直到開鎖</FlowStop>
    <FlowStop i={2} tag="第三章　總部救人">交滿燃料、拿權限卡上頂樓</FlowStop>
    <FlowStop i={3} tag="頂樓">打倒 Boss</FlowStop>
    <FlowStop i={4} tag="通關" end>
      按 <Key>E</Key> 發射火箭
    </FlowStop>

    {/* 操作 */}
    <HLine x={120} y={PLAY_TOP} w={span(5)} color={INK} t={BOLD} />
    <PlayHead x={120}>鍵盤＋滑鼠</PlayHead>
    <KeyRow y={PLAY_TOP + 82}>
      <Key>W</Key>
      <Key>A</Key>
      <Key>S</Key>
      <Key>D</Key> 移動
      <KeyGap />
      <Key wide>Shift</Key> 跑步
    </KeyRow>
    <KeyRow y={PLAY_TOP + 146}>
      <Key wide>左鍵</Key> 開火
      <KeyGap />
      <Key wide>右鍵</Key> 次要動作
    </KeyRow>
    <KeyRow y={PLAY_TOP + 210}>
      <Key>R</Key> 換彈
      <KeyGap />
      <Key>E</Key> 互動
      <KeyGap />
      <Key>F</Key> 手電筒
    </KeyRow>

    {/* 人數 */}
    <HLine x={colX(6)} y={PLAY_TOP} w={span(3)} color={INK} t={BOLD} />
    <PlayHead x={colX(6)}>人數</PlayHead>
    <div style={abs(colX(6), PLAY_TOP + 82, { display: 'flex', gap: 12 })}>
      <Person />
      <Person />
      <Person />
    </div>
    <div style={abs(colX(6), PLAY_TOP + 170, { width: span(3), fontSize: 28, lineHeight: 1.4 })}>單人可玩，線上一隊最多 3 人</div>
    <div style={abs(colX(6), PLAY_TOP + 214, { width: span(3), fontSize: 24, lineHeight: 1.4, color: MUTED })}>四碼房號或邀請連結加入</div>

    {/* AI 隊友 */}
    <HLine x={colX(9)} y={PLAY_TOP} w={span(4)} color={INK} t={BOLD} />
    <PlayHead x={colX(9)}>AI 隊友</PlayHead>
    <div style={abs(colX(9), PLAY_TOP + 82, { display: 'flex', gap: 12 })}>
      <Person />
      <Person ai />
      <Person ai />
    </div>
    <div style={abs(colX(9), PLAY_TOP + 170, { width: span(4), fontSize: 28, lineHeight: 1.4 })}>人不夠，AI 占位補上</div>
    <div style={abs(colX(9), PLAY_TOP + 214, { width: span(4), fontSize: 24, lineHeight: 1.4, color: MUTED })}>單機帶 0–2 名，按 G 切換跟隨／守點</div>

    <QrSmall />
  </div>
);

/* ============================================================
 * 5　Live Demo（黑底標題卡）
 * ============================================================ */

const DEMO_STEPS = ['主選單・建隊＋AI 隊友', '第一章開場過場', '第一章', '第二章', '第三章：燃料桶、貨梯'];

const Demo: Page = () => (
  <div style={night}>
    <ScreenVideo src={demoFullVideo} poster={demoFullPoster} />
    <div style={abs(120, 960 - 39, { background: NIGHT, padding: '8px 20px', fontSize: 28, lineHeight: 1.4, color: NIGHT_MUTED })}>
      04 Live Demo　{DEMO_STEPS.join(' → ')}
    </div>
    <QrSmall dark />
  </div>
);

/* ============================================================
 * 6　遊戲中的 OOP：共用元件（類別樹＋程式碼＋「新增只需要」）
 * ============================================================ */

const TREE_TOP = 330; // 類別樹第一列（基底類別）頂
const TREE_ROW = 56; // 每列高
const treeY = (i: number) => TREE_TOP + i * TREE_ROW;

/**
 * 類別樹的一列。depth 0 = 基底類別（黑底白字），1 = 直接子類，2 = 孫類。
 * up = 這一列的直角線往上接多長（預設接到上一列中線；中間隔了孫類就要加長）。
 * hot = 本頁範例那條繼承路徑（訊號紅）。
 */
const ClassRow = ({
  i,
  depth,
  name,
  note,
  hot = false,
  up = TREE_ROW,
}: {
  i: number;
  depth: number;
  name: string;
  note?: string;
  hot?: boolean;
  up?: number;
}) => {
  const y = treeY(i);
  const x = 120 + depth * 56;
  const mid = y + TREE_ROW / 2;
  const lineColor = hot ? SIGNAL : INK;
  const lw = hot ? BOLD : HAIR;
  if (depth === 0) {
    return (
      <div style={abs(120, y, { display: 'flex', alignItems: 'center', gap: 20, height: TREE_ROW })}>
        <span style={{ background: '#121212', color: PAPER, fontFamily: MONO, fontSize: 30, lineHeight: `${TREE_ROW}px`, padding: '0 24px' }}>{name}</span>
        {note ? <span style={{ fontSize: 26, lineHeight: 1.3, color: MUTED }}>{note}</span> : null}
      </div>
    );
  }
  return (
    <>
      <div style={abs(x - 36, mid - up, { width: lw, height: up, background: lineColor })} />
      <div style={abs(x - 36, mid - lw / 2, { width: 28, height: lw, background: lineColor })} />
      <div style={abs(x, y, { display: 'flex', alignItems: 'center', gap: 16, height: TREE_ROW, whiteSpace: 'nowrap' })}>
        <span style={{ fontFamily: MONO, fontSize: 28, fontWeight: hot ? 700 : 400, color: hot ? SIGNAL : INK }}>{name}</span>
        {note ? <span style={{ fontSize: 26, lineHeight: 1.3, color: hot ? INK : MUTED, fontWeight: hot ? 700 : 400 }}>{note}</span> : null}
      </div>
    </>
  );
};

/** 標題下一行：三個觀念各一句（繼承／多型／設計模式） */
const Concept = ({ tag, children }: { tag: string; children: ReactNode }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12, marginRight: 40 }}>
    <Tag>{tag}</Tag>
    <span style={{ fontSize: 28, lineHeight: 1.4, color: INK2 }}>{children}</span>
  </span>
);
const ConceptLine = ({ children }: { children: ReactNode }) => (
  <div style={abs(120, 262, { width: 1680, display: 'flex', alignItems: 'center' })}>{children}</div>
);

/** 真實程式碼（研究檔原文，≤15 行）：檔名一行＋淺灰底程式區；hot 列左側紅條 */
const CODE_X = colX(7); // 972
const CODE_W = span(6); // 828
const CodeBlock = ({ y = 322, file, children }: { y?: number; file: string; children: ReactNode }) => (
  <div style={abs(CODE_X, y, { width: CODE_W })}>
    <div style={{ fontFamily: MONO, fontSize: 24, lineHeight: 1.3, color: MUTED, marginBottom: 10 }}>{file}</div>
    <div style={{ background: PANEL, padding: '16px 0', boxSizing: 'border-box' }}>{children}</div>
  </div>
);
/** 一行程式；沒有 n = 同一行太長折下來的續行 */
const Ln = ({ n, hot = false, children }: { n?: number; hot?: boolean; children?: ReactNode }) => (
  <div
    style={{
      display: 'flex',
      fontFamily: MONO,
      fontSize: 22,
      lineHeight: '29px',
      whiteSpace: 'pre',
      borderLeft: `6px solid ${hot ? SIGNAL : 'transparent'}`,
      background: hot ? '#F2DED8' : 'transparent',
    }}
  >
    <span style={{ width: 48, flex: 'none', textAlign: 'right', paddingRight: 14, color: MUTED }}>{n ?? ''}</span>
    <span style={{ color: INK }}>{children}</span>
  </div>
);
/** 程式碼下方一行說明 */
const CodeNote = ({ y, children }: { y: number; children: ReactNode }) => (
  <div style={abs(CODE_X, y, { width: CODE_W, fontSize: 26, lineHeight: 1.4, color: INK2 })}>{children}</div>
);

/** 左下：「新增一個只需要…」三步 */
const RECIPE_Y = 800;
const Recipe = ({ title, foot, children }: { title: string; foot?: string; children: ReactNode }) => (
  <div style={abs(120, RECIPE_Y, { width: span(6) })}>
    <HLine x={0} y={0} w={span(6)} color={INK} t={BOLD} />
    <div style={{ paddingTop: 16, fontSize: 30, fontWeight: 700, lineHeight: 1.3 }}>{title}</div>
    <div style={{ marginTop: 10, display: 'flex', gap: 28 }}>{children}</div>
    {foot ? <div style={{ marginTop: 12, fontSize: 24, lineHeight: 1.3, color: MUTED }}>{foot}</div> : null}
  </div>
);
const RecipeStep = ({ n, children }: { n: number; children: ReactNode }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 28, lineHeight: 1.3 }}>
    <span
      style={{
        width: 34,
        height: 34,
        borderRadius: '50%',
        background: SIGNAL,
        color: PAPER,
        fontFamily: NUM,
        fontWeight: 600,
        fontSize: 22,
        lineHeight: '34px',
        textAlign: 'center',
        flex: 'none',
      }}
    >
      {n}
    </span>
    <span>{children}</span>
  </span>
);

/* ============================================================
 * 6a　OOP 範例一：武器
 * ============================================================ */

const WeaponOop: Page = () => (
  <div style={page}>
    <Eyebrow n="05" label="OOP・武器" />
    <Title>武器：開火流程寫一次，打法交給子類</Title>
    <ConceptLine>
      <Concept tag="繼承"><Code>Rifle → AimedWeapon → Weapon</Code></Concept>
      <Concept tag="多型">遊戲只呼叫 <Code>weapon.fire()</Code></Concept>
      <Concept tag="模式">Template Method＋Strategy</Concept>
    </ConceptLine>

    {/* 類別樹：Weapon 的直接子類一列，灰字是再下一層（launch_research2.md §1） */}
    <ClassRow i={0} depth={0} name="Weapon" note="抽象類別：不能直接 new" />
    <ClassRow i={1} depth={1} name="AimedWeapon" note="Rifle・SubmachineGun・Pistol" hot up={TREE_ROW / 2} />
    <ClassRow i={2} depth={1} name="RoundByRoundWeapon" note="Shotgun・Revolver" />
    <ClassRow i={3} depth={1} name="Sniper" note="注入 PiercingHitscanFire" />
    <ClassRow i={4} depth={1} name="MeleeWeapon" note="Bat・Katana・Chainsaw" />
    <ClassRow i={5} depth={1} name="CarriedItem" note="Grenade・Molotov・Bandage…" />
    <div style={abs(120, treeY(6) + 20, { width: span(6), fontSize: 28, lineHeight: 1.4, color: INK2 })}>
      子類只改不一樣的那一步：瞄準型覆寫 <Code>createShot</Code>，近戰不吃子彈，Rifle 換上散射的 <Code>fireMode</Code>。
    </div>

    <Recipe title="新增一把武器，只需要：" foot="撿武器和開局裝備都查同一個目錄，不用改 switch">
      <RecipeStep n={1}>寫一個子類</RecipeStep>
      <RecipeStep n={2}>選一個 fireMode</RecipeStep>
      <RecipeStep n={3}>在目錄註冊 id</RecipeStep>
    </Recipe>

    <CodeBlock file="web/js/weapons/Weapon.js:52–63（基底類別的 fire）">
      <Ln n={52}>fire(ctx, {'{'} aiming = false {'}'} = {'{}'}) {'{'}</Ln>
      <Ln n={53}>  this.update(0, ctx);</Ln>
      <Ln n={54}>  if (this.reloading || (this.usesAmmo && this.ammo === 0)</Ln>
      <Ln>      || ctx.time + 1e-9 {'<'} this.nextFireAt) return false;</Ln>
      <Ln n={55} hot>  const shot = this.createShot(ctx, aiming);</Ln>
      <Ln n={56}>  if (this.friendlyFireBlocked(ctx, shot)) return false;</Ln>
      <Ln n={57}>  if (this.usesAmmo) this.ammo--;</Ln>
      <Ln n={58}>  this.nextFireAt = ctx.time + this.cooldownSeconds;</Ln>
      <Ln n={59} hot>  const hit = this.fireMode.fire(</Ln>
      <Ln hot>      shot, ctx, this.ownerId, this.id);</Ln>
      <Ln n={60} hot>  this.onFired(ctx, hit);</Ln>
      <Ln n={61}>  ctx.events.emit(EVENTS.WEAPON_FIRED, {'{'} … {'}'});</Ln>
      <Ln n={62}>  return true;</Ln>
      <Ln n={63}>{'}'}</Ln>
    </CodeBlock>
    <CodeNote y={816}>紅色三處留給子類：createShot 覆寫、fireMode 換策略、onFired 掛勾</CodeNote>

    <Source>launch_research2.md §1・origin/main 5d71ecf5（12/13）・第 61 行參數以 … 省略</Source>
    <QrSmall />
  </div>
);


/* ============================================================
 * 6b　OOP 範例二：殭屍
 * ============================================================ */

const ZIMG_X = 540;
const ZIMG_Y = 400;
const ZIMG_W = 408;
const ZIMG_H = Math.round((ZIMG_W * 9) / 16);

const ZombieOop: Page = () => (
  <div style={page}>
    <Eyebrow n="05" label="OOP・殭屍" />
    <Title>殭屍：同一個 attack()，自爆者改成點引信</Title>
    <ConceptLine>
      <Concept tag="繼承"><Code>Exploder → Enemy → Entity</Code></Concept>
      <Concept tag="多型">追擊大腦只呼叫 <Code>enemy.attack()</Code></Concept>
      <Concept tag="模式">Factory＋Object Pool</Concept>
    </ConceptLine>

    <ClassRow i={0} depth={0} name="Entity" />
    <ClassRow i={1} depth={1} name="Enemy" note="抽象：不能直接 new" hot up={TREE_ROW / 2} />
    <ClassRow i={2} depth={2} name="Walker" note="一般殭屍" up={TREE_ROW - 18} />
    <ClassRow i={3} depth={2} name="Runner" note="快速殭屍" />
    <ClassRow i={4} depth={2} name="Tank" note="坦克" />
    <ClassRow i={5} depth={2} name="Exploder" note="自爆者" hot up={TREE_ROW * 4 - 18} />
    <ClassRow i={6} depth={2} name="Pouncer" note="撲擊者" />
    <ClassRow i={7} depth={2} name="Boss" note="頂樓頭目" />

    <Pending
      x={ZIMG_X}
      y={ZIMG_Y}
      w={ZIMG_W}
      h={ZIMG_H}
      label={'待填：自爆者圖 16:9\nshots/zombie_boomer.png'}
      src={['shots/zombie_boomer', 'gen/zombie_boomer']}
      concept
    />
    <div style={abs(ZIMG_X, ZIMG_Y + ZIMG_H + 10, { fontSize: 24, lineHeight: 1.3, color: MUTED })}>Exploder（自爆者）</div>

    <Recipe title="新增一種殭屍，只需要：" foot="Factory＋Registry＋Object Pool：每種殭屍一個物件池，不加 switch">
      <RecipeStep n={1}>寫一個 Enemy 子類</RecipeStep>
      <RecipeStep n={2}>工廠註冊 type</RecipeStep>
      <RecipeStep n={3}>加進出怪表</RecipeStep>
    </Recipe>

    <CodeBlock file="web/js/enemies/Exploder.js:35–43（覆寫 Enemy 的 attack）">
      <Ln n={35}>attack(target, ctx) {'{'}</Ln>
      <Ln n={36}>  if (!this.active || !this.damageable.alive</Ln>
      <Ln>      || !this.canAttack(target, ctx)) return;</Ln>
      <Ln n={37} hot>  if (!this.fuse.ignite(ctx.time)) return;</Ln>
      <Ln n={38}>  this._unwatchDeath = ctx.events.on(EVENTS.ENTITY_DIED,</Ln>
      <Ln>    ({'{'} entity {'}'}) =&gt; {'{'}</Ln>
      <Ln n={39} hot>    if (entity === this) this.detonate(ctx);</Ln>
      <Ln n={40}>  {'}'});</Ln>
      <Ln n={41}>  const {'{'} x, z {'}'} = this.position;</Ln>
      <Ln n={42}>  ctx.events.emit(EVENTS.ENEMY_FUSE_LIT, {'{'} x, z {'}'});</Ln>
      <Ln n={43}>{'}'}</Ln>
    </CodeBlock>
    <CodeNote y={730}>一般殭屍的 attack 是近戰；自爆者覆寫成「點燃引信，死了就引爆」。呼叫端一行都不用改。</CodeNote>

    <Source>launch_research2.md §2・origin/main 5d71ecf5（12/13）</Source>
    <QrSmall />
  </div>
);


/* ============================================================
 * 7　AI × OOP（精簡成一頁）
 * ============================================================ */

const A_TOP = 340;
const A_HEAD = 50;
const A_ROW = 84;
const aRowY = (i: number) => A_TOP + A_HEAD + i * A_ROW;

const ARow = ({ i, item, before, after }: { i: number; item: string; before: string; after: string }) => (
  <>
    <div style={abs(colX(1), aRowY(i), { width: span(3), height: A_ROW, display: 'flex', alignItems: 'center', fontSize: 30, lineHeight: 1.4, color: INK2 })}>
      {item}
    </div>
    <div style={abs(colX(4), aRowY(i), { width: span(4), height: A_ROW, display: 'flex', alignItems: 'center', fontSize: 30, lineHeight: 1.4, color: MUTED })}>
      {before}
    </div>
    <div style={abs(colX(8), aRowY(i), { width: span(5), height: A_ROW, display: 'flex', alignItems: 'center', fontSize: 30, fontWeight: 700, lineHeight: 1.4 })}>
      {after}
    </div>
    <HLine x={120} y={aRowY(i + 1) - 1} w={1680} />
  </>
);

const AiOop: Page = () => {
  const active = useIsActivePage();
  return (
    <div style={page}>
      <Eyebrow n="06" label="AI × OOP" />
      <Title>有了 AI，OOP 變成給 AI 的規則</Title>

      <div style={abs(colX(4), A_TOP + 8, { fontSize: 24, fontWeight: 700, lineHeight: 1.3, color: MUTED })}>以前</div>
      <div style={abs(colX(8), A_TOP + 8, { fontSize: 24, fontWeight: 700, lineHeight: 1.3, color: MUTED })}>有 AI 之後</div>
      <HLine x={120} y={A_TOP + A_HEAD - BOLD} w={1680} color={INK} t={BOLD} />
      <ARow i={0} item="OOP 的用途" before="讓人看得懂、改得動" after="再多一個：給 AI 的規則和邊界" />
      <ARow i={1} item="寫類別的成本" before="高，常常偷懶不拆" after="幾乎免費，敢拆很細" />
      <ARow i={2} item="人的工作" before="寫類別" after="決定該有哪些抽象、驗收" />

      <Steps>
        <Step duration={240}>
          <div style={abs(120, 700, { fontSize: 52, fontWeight: 700, lineHeight: 1.3 })}>
            新功能
            <span style={{ position: 'relative', display: 'inline-block' }}>
              只能加新類別
              <span
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: -4,
                  height: 6,
                  background: SIGNAL,
                  transformOrigin: 'left center',
                  animation: active ? `al-grow-x 500ms ${EASE_OUT} 200ms both` : undefined,
                }}
              />
            </span>
            ，多個 AI 才能同時開工不互踩
          </div>
        </Step>
      </Steps>

      <Source>流程：人定方向 → agent 實作 → 另一個 agent 審查 → 測試＋截圖比對 → 人驗收合併</Source>
      <QrSmall />
    </div>
  );
};

/* ============================================================
 * 6　技術架構
 * ============================================================ */

const ArchBlock = ({
  col,
  cols,
  title,
  signal = false,
  children,
}: {
  col: number;
  cols: number;
  title: string;
  signal?: boolean;
  children: ReactNode;
}) => (
  <div
    style={abs(colX(col), 360, {
      width: span(cols),
      height: 300,
      border: `${signal ? BOLD : HAIR}px solid ${signal ? SIGNAL : INK}`,
      boxSizing: 'border-box',
      padding: 32,
    })}
  >
    <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.3 }}>{title}</div>
    <div style={{ marginTop: 24, fontSize: 28, lineHeight: 1.6, color: INK2 }}>{children}</div>
  </div>
);

const ToolCell = ({ col, label, children }: { col: number; label: string; children: ReactNode }) => (
  <div style={abs(colX(col), 784, { width: span(3) })}>
    <div style={{ fontSize: 24, lineHeight: 1.3, color: MUTED }}>{label}</div>
    <div style={{ fontSize: 28, lineHeight: 1.4 }}>{children}</div>
  </div>
);

const Arch: Page = () => (
  <div style={page}>
    <Eyebrow n="07" label="連線・架構" />
    <Title>一套 JS 遊戲邏輯，瀏覽器和伺服器共用</Title>

    <ArchBlock col={1} cols={3} title="瀏覽器">
      Three.js
      <br />
      ES modules
    </ArchBlock>
    <ArchBlock col={5} cols={4} title="共用遊戲邏輯" signal>
      <Code size={26}>game/</Code>
      <br />
      <Code size={26}>entities/</Code>
    </ArchBlock>
    <ArchBlock col={10} cols={3} title="Node 伺服器">
      WebSocket
      <br />
      每秒 30 步
    </ArchBlock>

    <Wire pts={[[colX(1) + span(3), 510], [colX(5), 510]]} draw />
    <Wire pts={[[colX(10), 510], [colX(5) + span(4), 510]]} draw />
    <WireLabel cx={(colX(1) + span(3) + colX(5)) / 2} cy={510}>import</WireLabel>
    <WireLabel cx={(colX(10) + colX(5) + span(4)) / 2} cy={510}>import</WireLabel>

    <div style={abs(120, 690, { width: 1680, fontSize: 28, lineHeight: 1.4, color: INK2 })}>
      同一份 <Code>GameSession</Code> 規則：<Code>LocalMode</Code> 單機・<Code>SessionRoomGame</Code> 線上・<Code>BotSeat</Code> AI 試玩
    </div>

    <ToolCell col={1} label="美術">Blender 腳本</ToolCell>
    <VLine x={colX(4) - 13} y={784} h={76} />
    <ToolCell col={4} label="影片">Wan 2.2・Veo</ToolCell>
    <VLine x={colX(7) - 13} y={784} h={76} />
    <ToolCell col={7} label="測試">Node test・Playwright</ToolCell>
    <VLine x={colX(10) - 13} y={784} h={76} />
    <ToolCell col={10} label="AI">Claude・GPT・Gemini</ToolCell>

    <QrSmall />
  </div>
);

/* ============================================================
 * 8　最困難：連線
 * ============================================================ */

const N_SERVER = 420; // 伺服器軸 y
const N_P = [540, 620, 700]; // P1–P3 軸 y
const N_X0 = 200; // 玩家軸起點
const N_X1 = colX(8) + span(1); // 時間軸終點（第 8 欄右緣 1232）
const N_TICKS = [152, 252, 352, 452, 552, 652, 752, 852, 952, 1052, 1152]; // 每 33ms 一格（100px）
const N_LAT = [30, 60, 45]; // 示意延遲（px）
const N_SENDS = [352, 652, 952]; // 示意：伺服器送出快照的刻度

const serverPath = () => {
  let d = `M120 ${N_SERVER} L${N_X1} ${N_SERVER} `;
  for (const x of N_TICKS) d += `M${x} ${N_SERVER - 10} L${x} ${N_SERVER + 10} `;
  return d;
};
const playerPath = () => {
  let d = '';
  for (let p = 0; p < 3; p++) {
    d += `M${N_X0} ${N_P[p]} L${N_X1} ${N_P[p]} `;
    for (const x of N_SENDS) d += `M${x} ${N_SERVER + 12} L${x + N_LAT[p]} ${N_P[p]} `;
  }
  return d;
};

const NetGraph = ({ part, color }: { part: 'server' | 'players'; color: string }) => (
  <svg width={1920} height={1080} style={abs(0, 0, { pointerEvents: 'none' })}>
    <path d={part === 'server' ? serverPath() : playerPath()} fill="none" stroke={color} strokeWidth={HAIR} />
  </svg>
);

const PlayerLabel = ({ p }: { p: number }) => (
  <div style={abs(120, N_P[p] - 20, { fontFamily: NUM, fontWeight: 600, fontSize: 28, lineHeight: '40px' })}>P{p + 1}</div>
);

const NetFact = ({ i, big, cjk = false, children }: { i: number; big: string; cjk?: boolean; children: ReactNode }) => (
  <div style={abs(colX(9), 330 + i * 135, { width: span(4) })}>
    <div
      style={{
        fontFamily: cjk ? 'var(--osd-font-body)' : NUM,
        fontWeight: cjk ? 700 : 600,
        fontSize: 56,
        lineHeight: 1,
      }}
    >
      {big}
    </div>
    <div style={{ marginTop: 8, fontSize: 28, lineHeight: 1.4, color: INK2 }}>{children}</div>
  </div>
);

const Net: Page = () => (
  <div style={page}>
    <Eyebrow n="07" label="連線・最困難" />
    <Title>三個人的畫面要一致，延遲還不能被感覺到</Title>

    <div style={abs(120, 340, { fontSize: 28, fontWeight: 700, lineHeight: 1.3 })}>伺服器・每秒 30 步</div>
    <NetGraph part="server" color={FAINT} />
    <NetGraph part="players" color={FAINT} />
    <PlayerLabel p={0} />
    <PlayerLabel p={1} />
    <PlayerLabel p={2} />
    <div style={abs(N_SENDS[0] + 40, N_SERVER + 24, { fontSize: 24, lineHeight: 1.3, color: MUTED })}>延遲</div>

    <Steps>
      <Step duration={240}>
        <NetGraph part="server" color="#121212" />
        <NetFact i={0} big="30">步／秒，伺服器說了算</NetFact>
      </Step>
      <Step duration={240}>
        <NetGraph part="players" color="#121212" />
        <NetFact i={1} big="預測＋插值" cjk>
          自己先在本機算，別人補成平滑
        </NetFact>
      </Step>
      <Step duration={240}>
        <svg width={1920} height={1080} style={abs(0, 0, { pointerEvents: 'none' })}>
          <path
            d={`M852 ${N_SERVER - 22} L852 ${N_SERVER - 34} L1152 ${N_SERVER - 34} L1152 ${N_SERVER - 22}`}
            fill="none"
            stroke="#D63A22"
            strokeWidth={BOLD}
          />
        </svg>
        <div style={abs(852, N_SERVER - 76, { fontSize: 24, fontWeight: 700, lineHeight: 1.3, color: SIGNAL })}>
          開槍回溯 100 ms
        </div>
        <NetFact i={2} big="100 ms">開槍判定回溯</NetFact>
      </Step>
      <Step duration={240}>
        <div style={abs(720, N_P[2] - 4, { width: 180, height: 8, background: 'var(--osd-bg)' })} />
        <Wire pts={[[720, N_P[2]], [900, N_P[2]]]} w={HAIR} arrow={false} dash="8 8" />
        <div style={abs(720, N_P[2] + 16, { fontSize: 24, lineHeight: 1.3, color: INK2 })}>斷線・60 s 內回座</div>
        <NetFact i={3} big="60 s">斷線後可回到原座位</NetFact>
      </Step>
    </Steps>

    <Source>其他也難：武器動畫對齊、AI 影片品質不穩、內顯效能</Source>
    <QrSmall />
  </div>
);

/* ============================================================
 * 7　亮點：AI 過場（黑底放映）
 * ============================================================ */

const Cutscene: Page = () => (
  <div style={night}>
    <ScreenVideo src={cutsceneVideo} poster={cutscenePoster} />
    <Pending
      x={120}
      y={112}
      w={1120}
      h={64}
      dark
      label="待填：正式過場片段 10–15 秒（目前 5 秒替身）・張量 挑"
    />
    <div style={abs(120, 960 - 96, { background: NIGHT, padding: '12px 24px', boxSizing: 'border-box' })}>
      <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.4, color: NIGHT_TEXT }}>劇情過場是 AI 生成的影片</div>
      <div style={{ fontSize: 24, lineHeight: 1.4, color: NIGHT_MUTED }}>
        分鏡 → 本機 GPU 生成 → 每鏡 6 個種子挑一個 → 超解析＋補幀
      </div>
    </div>
  </div>
);

/* ============================================================
 * 9b　其他亮點（純文字，一頁）
 * ============================================================ */

const H_TOP = 360;

const Highlight = ({ col, n, word, children }: { col: number; n: string; word: string; children: ReactNode }) => (
  <div style={abs(colX(col), H_TOP, { width: span(4) - 24 })}>
    <div style={{ height: BOLD, background: INK }} />
    <div style={{ marginTop: 24, display: 'flex', alignItems: 'baseline', gap: 20 }}>
      <span style={{ fontFamily: NUM, fontWeight: 600, fontSize: 40, color: SIGNAL }}>{n}</span>
      <span style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.2 }}>{word}</span>
    </div>
    <div style={{ marginTop: 20, fontSize: 34, lineHeight: 1.5, color: INK2 }}>{children}</div>
  </div>
);

const Highlights: Page = () => (
  <div style={page}>
    <Eyebrow n="08" label="其他" />
    <Title>還有三件值得一提的事</Title>
    <Highlight col={1} n="01" word="AI 過場">
      分鏡 → 本機 GPU 生成 → 每鏡 6 個種子挑一個 → 超解析＋補幀。
    </Highlight>
    <VLine x={colX(5) - 13} y={H_TOP} h={360} />
    <Highlight col={5} n="02" word="AI 試玩員">
      幾秒跑完幾十局，拿來調難度。
    </Highlight>
    <VLine x={colX(9) - 13} y={H_TOP} h={360} />
    <Highlight col={9} n="03" word="免安裝">
      打開網址就能玩，不用安裝。
    </Highlight>
    <QrSmall />
  </div>
);

/* ============================================================
 * 10　一個月做出來的成果（數字牆）
 * ============================================================ */

const Billboard = ({
  col,
  cols,
  value,
  label,
  signal = false,
}: {
  col: number;
  cols: number;
  value: ReactNode;
  label: ReactNode;
  signal?: boolean;
}) => (
  <div style={abs(colX(col), 340, { width: span(cols) })}>
    <div style={{ height: BOLD, background: INK }} />
    <div
      style={{
        marginTop: 32,
        fontFamily: NUM,
        fontWeight: 600,
        fontSize: 200,
        lineHeight: 0.9,
        letterSpacing: '-0.02em',
        color: signal ? SIGNAL : INK,
        whiteSpace: 'nowrap',
      }}
    >
      {value}
    </div>
    <div style={{ marginTop: 24, fontSize: 30, lineHeight: 1.4, color: INK2 }}>{label}</div>
  </div>
);

/** 748 個類別的分布條（launch_research2.md §3，七區＋其他） */
const CLASS_TOTAL = 748;
const BAR_Y = 764;
const barX = (before: number) => 120 + (before / CLASS_TOTAL) * 1680;
const ZoneSeg = ({ before, n, name, dark = false }: { before: number; n: number; name: string; dark?: boolean }) => (
  <>
    <div style={abs(barX(before), BAR_Y, { width: (n / CLASS_TOTAL) * 1680 - 4, height: 28, background: dark ? '#121212' : PANEL2 })} />
    <div style={abs(barX(before), BAR_Y + 40, { width: (n / CLASS_TOTAL) * 1680 - 8, fontSize: 24, lineHeight: 1.3, whiteSpace: 'nowrap' })}>
      {name}
      <div style={{ fontFamily: NUM, fontWeight: 600, color: MUTED }}>{n}</div>
    </div>
  </>
);

const Numbers: Page = () => (
  <div style={page}>
    <Eyebrow n="09" label="成果" />
    <Title>一個月做出來的東西</Title>

    <Billboard col={1} cols={2} value="3" label="章，最後打 Boss" />
    <VLine x={colX(3) - 13} y={340} h={290} />
    <Billboard col={3} cols={3} value={String(CLASS_TOTAL)} label="個類別，293 個用到繼承" signal />
    <VLine x={colX(6) - 13} y={340} h={290} />
    <Billboard col={6} cols={3} value="13" label="種武器和道具（9＋4）" />
    <VLine x={colX(9) - 13} y={340} h={290} />
    <Billboard col={9} cols={4} value="2,679" label="項自動測試，全部通過" />

    <div style={abs(120, BAR_Y - 48, { fontSize: 24, fontWeight: 700, lineHeight: 1.3 })}>748 個類別分在哪</div>
    <ZoneSeg before={0} n={114} name="遊戲規則" />
    <ZoneSeg before={114} n={110} name="介面" />
    <ZoneSeg before={224} n={110} name="連線" />
    <ZoneSeg before={334} n={108} name="畫面" />
    <ZoneSeg before={442} n={89} name="戰鬥" />
    <ZoneSeg before={531} n={62} name="過場音效" />
    <ZoneSeg before={593} n={54} name="AI 玩家" />
    <ZoneSeg before={647} n={101} name="其他" />

    <Source>類別：5d71ecf5（12/13）原始碼掃描・測試：6b3f4aa6（12/12）實跑 npm test</Source>
    <QrSmall />
  </div>
);


/* ============================================================
 * 11　commit 累計折線（每日 CSV 自己累加，SVG 手畫）
 * ============================================================ */

/**
 * 每日 commit 數（含合併提交，作者時間、台北日界），index 0 = 11/15。
 * 來源見 COMMIT_SOURCE；累計、終點、總數都從這個陣列算，不另外手打。
 */
const COMMITS_PER_DAY = [
  32, 139, 140, 2, 104, 65, 0, 31, 0, 70, 68, 1, 0, 17, 114, 7, 181, 63, 57, 12, 289, 358, 370, 103, 30, 0, 18, 214, 17,
];
const COMMIT_SOURCE = 'git log origin/main 5d71ecf5（12/13 14:43 快照）・作者時間、台北日界、含合併提交・12/13 未滿一天';


const COMMIT_CUM = COMMITS_PER_DAY.reduce<number[]>((acc, n) => {
  acc.push((acc.length ? acc[acc.length - 1] : 0) + n);
  return acc;
}, []);
const COMMIT_TOTAL = COMMIT_CUM[COMMIT_CUM.length - 1];
const COMMIT_DAYS = COMMITS_PER_DAY.length;
const fmt = (n: number) => n.toLocaleString('en-US');
/** 第 d 天的日期字串（11/15 起算） */
const dayLabel = (d: number) => {
  const t = new Date(Date.UTC(2026, 10, 15 + d));
  return `${t.getUTCMonth() + 1}/${t.getUTCDate()}`;
};

// 繪圖區
const CH_X0 = 240;
const CH_X1 = 1540;
const CH_Y0 = 840; // 0 的位置
const CH_Y1 = 360; // 上限的位置
const CH_MAX = Math.ceil(COMMIT_TOTAL / 500) * 500;
const cx = (d: number) => CH_X0 + (d * (CH_X1 - CH_X0)) / (COMMIT_DAYS - 1);
const cy = (v: number) => CH_Y0 - (v / CH_MAX) * (CH_Y0 - CH_Y1);
const linePath = (from: number, to: number) => {
  let d = '';
  for (let i = from; i <= to; i++) d += `${i === from ? 'M' : 'L'}${cx(i).toFixed(1)} ${cy(COMMIT_CUM[i]).toFixed(1)} `;
  return d;
};

/** Y 軸格線＋刻度 */
const YGrid = ({ v }: { v: number }) => (
  <>
    <HLine x={CH_X0} y={cy(v) - 1} w={CH_X1 - CH_X0} color={v === 0 ? INK : PANEL2} />
    <div style={abs(CH_X0 - 136, cy(v) - 16, { width: 120, textAlign: 'right', fontFamily: NUM, fontSize: 24, lineHeight: '32px', color: MUTED })}>
      {fmt(v)}
    </div>
  </>
);

/** X 軸日期刻度 */
const XTick = ({ d }: { d: number }) => (
  <>
    <VLine x={cx(d) - 1} y={CH_Y0} h={10} color={INK} />
    <div style={abs(cx(d) - 60, CH_Y0 + 16, { width: 120, textAlign: 'center', fontFamily: MONO, fontSize: 24, lineHeight: 1.3, color: MUTED })}>
      {dayLabel(d)}
    </div>
  </>
);

/** 里程碑：細虛線＋上方標籤 */
const Milestone = ({ d, label }: { d: number; label: string }) => (
  <>
    <svg width={1920} height={1080} style={abs(0, 0, { pointerEvents: 'none' })}>
      <path d={`M${cx(d)} ${CH_Y1 - 12} L${cx(d)} ${CH_Y0}`} stroke={FAINT} strokeWidth={HAIR} strokeDasharray="6 8" fill="none" />
    </svg>
    <div style={abs(cx(d) - 100, CH_Y1 - 52, { width: 200, textAlign: 'center', fontSize: 24, fontWeight: 700, lineHeight: 1.3 })}>
      <span style={{ fontFamily: MONO, fontWeight: 400, color: MUTED }}>{dayLabel(d)}</span> {label}
    </div>
  </>
);

/** 累計折線：整條 INK；陡升區段（a→b）另外疊一條訊號紅 */
const CumLine = ({ hotFrom, hotTo }: { hotFrom: number; hotTo: number }) => {
  const active = useIsActivePage();
  const draw = (delay: number): CSSProperties | undefined =>
    active ? { strokeDashoffset: 1, animation: `al-draw 1200ms ${EASE_OUT} ${delay}ms forwards` } : undefined;
  return (
    <svg width={1920} height={1080} style={abs(0, 0, { pointerEvents: 'none' })}>
      <path
        d={linePath(0, COMMIT_DAYS - 1)}
        fill="none"
        stroke="#121212"
        strokeWidth={4}
        strokeLinejoin="round"
        pathLength={active ? 1 : undefined}
        strokeDasharray={active ? 1 : undefined}
        style={draw(0)}
      />
      <path
        d={linePath(hotFrom, hotTo)}
        fill="none"
        stroke="#D63A22"
        strokeWidth={7}
        strokeLinejoin="round"
        style={active ? { opacity: 0, animation: `al-fade 240ms linear 1200ms forwards` } : undefined}
      />
      <circle cx={cx(0)} cy={cy(COMMIT_CUM[0])} r={8} fill="#121212" />
      <circle cx={cx(COMMIT_DAYS - 1)} cy={cy(COMMIT_TOTAL)} r={10} fill="#D63A22" />
    </svg>
  );
};

const CommitTrend: Page = () => {
  const hotA = 19; // 12/4 收盤
  const hotB = 22; // 12/7
  const midX = (cx(hotA) + cx(hotB)) / 2;
  const midY = (cy(COMMIT_CUM[hotA]) + cy(COMMIT_CUM[hotB])) / 2;
  return (
    <div style={page}>
      <Eyebrow n="10" label="commit" />
      <Title>一個月，commit 累積到 {fmt(COMMIT_TOTAL)} 筆</Title>

      <div style={abs(CH_X0 - 136, CH_Y1 - 56, { fontSize: 24, fontWeight: 700, lineHeight: 1.3 })}>累計 commit</div>
      <YGrid v={0} />
      <YGrid v={500} />
      <YGrid v={1000} />
      <YGrid v={1500} />
      <YGrid v={2000} />
      <YGrid v={2500} />
      {CH_MAX >= 3000 ? <YGrid v={3000} /> : null}

      <XTick d={0} />
      <XTick d={7} />
      <XTick d={14} />
      <XTick d={21} />
      <XTick d={COMMIT_DAYS - 1} />

      <Milestone d={9} label="連線" />
      <Milestone d={16} label="單關＋過場" />
      <Milestone d={22} label="Boss" />

      <CumLine hotFrom={hotA} hotTo={hotB} />

      {/* 陡升區段：細引線＋標註 */}
      <svg width={1920} height={1080} style={abs(0, 0, { pointerEvents: 'none' })}>
        <path d={`M${midX - 14} ${midY} L${midX - 120} ${midY}`} stroke="#D63A22" strokeWidth={HAIR} fill="none" />
      </svg>
      <div style={abs(midX - 520, midY - 36, { width: 396, textAlign: 'right', background: 'var(--osd-bg)', fontSize: 26, fontWeight: 700, lineHeight: 1.35, color: SIGNAL })}>
        12/5–12/7 三天 +{fmt(COMMIT_CUM[hotB] - COMMIT_CUM[hotA])}
        <div style={{ fontSize: 24, fontWeight: 400, color: INK2 }}>斜率最陡：多個 AI 同時開工</div>
      </div>

      {/* 平緩區段（如實標示） */}
      <div style={abs(cx(11) - 60, cy(COMMIT_CUM[12]) + 24, { width: 300, fontSize: 24, lineHeight: 1.35, color: MUTED })}>
        11/26–11/28 三天只有 {COMMITS_PER_DAY[11] + COMMITS_PER_DAY[12] + COMMITS_PER_DAY[13]} 筆
      </div>

      {/* 起點、終點 */}
      <div style={abs(cx(0) + 80, CH_Y0 - 38, { fontSize: 24, lineHeight: 1.3, color: INK2, whiteSpace: 'nowrap' })}>
        <span style={{ fontFamily: MONO, color: MUTED }}>11/15</span> 起點 <b style={{ fontFamily: NUM }}>{COMMIT_CUM[0]}</b>
      </div>
      <div style={abs(CH_X1 + 28, cy(COMMIT_TOTAL) - 34, { width: 230 })}>
        <div style={{ fontFamily: NUM, fontWeight: 600, fontSize: 56, lineHeight: 1, color: SIGNAL }}>{fmt(COMMIT_TOTAL)}</div>
        <div style={{ marginTop: 6, fontSize: 24, lineHeight: 1.3, color: INK2 }}>
          <span style={{ fontFamily: MONO, color: MUTED }}>{dayLabel(COMMIT_DAYS - 1)}</span> 14:43 為止
        </div>
      </div>

      <Source>{COMMIT_SOURCE}</Source>
      <QrSmall />
    </div>
  );
};

/* ============================================================
 * 13　結尾
 * ============================================================ */

const Credit = ({ y, name, role }: { y: number; name: string; role: string }) => (
  <>
    <HLine x={120} y={y} w={span(7)} />
    <div style={abs(120, y + 14, { display: 'flex', alignItems: 'center', gap: 24 })}>
      <span style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.3, width: 180 }}>{name}</span>
      <span style={{ fontSize: 32, lineHeight: 1.3, color: INK2 }}>{role}</span>
    </div>
  </>
);

const End: Page = () => (
  <div style={page}>
    <div style={abs(120, 220, { fontSize: 112, fontWeight: 700, lineHeight: 1.2 })}>
      謝謝，
      <br />
      歡迎繼續玩
    </div>
    <Credit y={560} name="張量" role="多人連線與核心玩法" />
    <Credit y={660} name="許宏睿" role="場景、模型與音效" />
    <Credit y={760} name="張中愷" role="劇情、介面與頭目戰" />
    <HLine x={120} y={860} w={span(7)} />
    <QrLarge />
    <Url top={880} />
  </div>
);

/* ============================================================
 * 附錄 A–D：Demo 備援影片（黑底放映）
 * 素材到了以後，把 <Pending> 換成 <ScreenVideo src={...} poster={...} />（不加 sound，講者照台詞講）。
 * ============================================================ */

const Backup = ({ letter, title }: { letter: string; title: string }) => (
  <div style={night}>
    <Pending
      x={360}
      y={202}
      w={1200}
      h={675}
      dark
      label={`待填：Demo 備援錄影 ${letter}・${title}\n1920×1080 mp4・張量`}
    />
    <div style={abs(120, 960 - 39, { fontSize: 28, lineHeight: 1.4, color: NIGHT_MUTED })}>
      附錄 {letter}　{title}
    </div>
  </div>
);

const BackupA: Page = () => <Backup letter="A" title="建隊＋AI 隊友" />;
const BackupB: Page = () => <Backup letter="B" title="第一章屍潮" />;
const BackupC: Page = () => <Backup letter="C" title="第三章" />;
const BackupD: Page = () => <Backup letter="D" title="Boss" />;

export const meta: SlideMeta = {
  title: '404-huang-not-found 發表會（白底編輯版）',
  createdAt: '2026-12-12T09:25:15.290Z',
};

export default [
  Cover, // 1
  Motivation, // 2
  Story, // 3
  Teaser, // 4
  Gameplay, // 5
  Demo, // 6
  WeaponOop, // 7
  ZombieOop, // 8
  AiOop, // 9
  Arch, // 10
  Net, // 11
  Cutscene, // 12
  Highlights, // 13
  Numbers, // 14
  CommitTrend, // 15
  End, // 16
  BackupA, // 17
  BackupB, // 18
  BackupC, // 19
  BackupD, // 20
] satisfies Page[];

/* 講稿：16 頁共 480 秒（8:00）＋附錄 4 頁不計時。講者分配為暫定（待確認）。「待填／待確認／待重算」可 grep。 */
export const notes: (string | undefined)[] = [
  `【第 2 頁｜封面＋QR】0:20–0:30（10 秒）｜張量（暫定，待確認）
「這是我們的遊戲，現在就能玩：用電腦開啟，掃右邊的 QR 或輸入下面的網址。單人直接開始；要連線的話，一隊最多 3 人。」
遊戲只支援電腦（鍵盤＋滑鼠）。
之後不再提 QR，每頁右下角都有小 QR。`,
  `【第 3 頁｜01 動機】0:30–1:00（30 秒）｜張量（暫定，待確認）
我們想做一款打開瀏覽器就能和朋友一起玩的遊戲：不用安裝、不用註冊，貼一個網址，三個人就能連線。
三個理由各一句：
01 一起玩：貼網址就進同一隊。
02 練 OOP：場上同時有玩家、殭屍、Boss、武器、補給和任務目標，種類相近、行為不同，正好用繼承、介面和多型來整理。
03 AI 能參與：網頁專案全是文字檔，AI 能從程式、關卡一路寫到測試。
最後一句：所以 11/11 我們放棄 Unity，改做網頁版。
（來源：launch_research2.md「動機」引提案書原文。）`,
  `【第 4 頁｜02 劇情】1:00–1:30（30 秒）｜張量（暫定，待確認）
世界觀：MVIDIA 的老闆老黃在發表會上秀新晶片，結果觀眾脖子上的晶片失控，整座城市變成殭屍。老黃被困在總部頂樓，找來三位主角救他，因為伊龍馬的四人逃生火箭只認老黃的指紋。
順著右邊的線講三章：
1 逃離森林：大霧裡撤出山區營地，找到裝甲吉普車衝向總部。
2 堅守陣地：總部大門自己封住，一個人破解電子鎖，兩個人擋殭屍。
3 總部救人：把燃料裝進貨梯、找到權限卡，搭電梯往頂樓前進。
4 頂樓 Boss：巨型殭屍把老黃吞下肚，三人合力打倒牠、救回還活著的老黃（結尾逃往火星先不劇透）。
（來源：launch_research2.md「劇情」第 1–5 句，第 5、6 句取到打倒 Boss 為止，出自 docs/story/。左圖是 AI 生成的過場畫面。）`,
  `【第 1 頁｜預告】0:00–0:20（20 秒）｜張量（暫定，待確認）
（不講話，先放片。）
按 F 全螢幕從這頁開始：預告片有聲音、播完停在黑畫面，再翻頁。若瀏覽器擋下有聲播放，會自動改成靜音播。
預告片是 trailer/out/v4_trailer_scored.mp4（15.7 秒、1280×720、有配樂音效、片名卡＋stinger）。【待確認】時間表留 20 秒，實際約 16 秒，可略縮短或接著講；若要 1080p 需重出。
（選用）預告靜態圖：放 assets/gen/teaser_still.png 會取代影片的 poster；不放就用 trailer_v4-poster.jpg。`,
  `【第 5 頁｜03 怎麼玩】1:30–2:10（40 秒）｜張量（暫定，待確認）
一局怎麼玩，順著上面那條線：第一章找到車撤離森林 → 第二章守住大門直到開鎖 → 第三章交滿燃料、拿權限卡上頂樓 → 打倒 Boss → 老黃走到火箭旁，站著的玩家在發射點按 E 就通關。
下排三格：
鍵盤＋滑鼠：WASD 移動、Shift 跑、左鍵開火、右鍵次要動作、R 換彈、E 互動、F 手電筒（數字鍵或滾輪換武器，口頭帶過）。只支援電腦。
人數：單人就能玩；線上一隊最多 3 人。房主選章節，隊友輸入四碼房號或點邀請連結加入，房主開始。
AI 隊友：人不夠時 AI 補上空位。單機可以帶 0–2 名 AI，按 G 切換跟隨或守點；線上由房主在大廳加入 AI。
（來源：launch_research2.md「玩法」。）`,
  `【第 6 頁｜04 Live Demo】2:10–3:40（90 秒）｜許宏睿（暫定，待確認）
這頁直接放預錄 demo（約 84 秒，無聲，翻進這頁自動播，講者邊看邊講）。順序：
01 主選單（單人／多人）→ 多人建隊、加入 AI 隊友、選角色（約 14 秒）
02 第一章開場過場（約 9.5 秒）
03 第一章：霰彈槍打屍群、電鋸（20 秒）
04 第二章：守門打屍潮，倒下後停在結束畫面（約 22 秒）——在結束畫面順便介紹戰績統計
05 第三章：打殭屍、背燃料桶放進貨梯（20 秒）
影片沒有 Boss，Boss 一句話帶過。
想改現場玩：簡報電腦先用 npm start 跑 localhost，AI 隊友補位，切到遊戲視窗；出問題切回簡報，打頁碼再按 Enter，備援在第 17 頁（建隊）、18（屍潮）、19（第三章）、20（Boss）。播完打 7 再按 Enter，回到第 7 頁武器 OOP。
來源：demo_clips/DEMO_v7.mp4（壓成 demo_full.mp4，約 31 MB）。`,
  `【第 7 頁｜05 OOP・武器】3:40–4:35（55 秒）｜許宏睿（暫定，待確認）
這頁講三個觀念：繼承、多型、設計模式。
繼承（左邊的樹）：所有武器都繼承 Weapon。直接子類有 AimedWeapon、RoundByRoundWeapon、Sniper、MeleeWeapon、CarriedItem；灰字是下一層，例如 Rifle 繼承 AimedWeapon。Weapon 本身是抽象類別，用 new.target 擋掉直接 new。
多型：遊戲主流程 GameSession 只寫一行 weapon.fire()，手上拿的是步槍、霰彈槍還是武士刀，它不用知道。
設計模式（右邊程式碼，Weapon.js 第 52–63 行）：fire() 是 Template Method，開火的步驟順序寫死在基底類別——檢查彈藥和冷卻、做出射擊、扣子彈、打出去、通知。紅色三處留給子類：createShot 讓瞄準型武器覆寫；fireMode 是 Strategy，例如 Rifle 注入散射、Sniper 注入穿透；onFired 是掛勾。
左下：新增一把武器只要三步——寫一個子類、選一個 fireMode、在 createSession.js 的武器目錄註冊 id。撿武器和開局裝備都查同一個目錄，不用改 switch。（模型、翻譯、測試另外做。）
（來源：launch_research2.md §1，origin/main 5d71ecf5。第 61 行事件參數以「…」省略。）`,
  `【第 8 頁｜05 OOP・殭屍】4:35–5:25（50 秒）｜張中愷（暫定，待確認）
殭屍也是同一招。
繼承：Entity → Enemy → 六種殭屍（一般、快速、坦克、自爆者、撲擊者、頂樓 Boss）。Enemy 也是抽象類別，不能直接 new。
多型：追擊大腦 ChaseBrain 只會呼叫 enemy.attack()。一般殭屍的 attack 是近戰扣血；自爆者 Exploder 覆寫 attack，改成點燃引信，而且登記「自己死掉時就引爆」（右邊程式碼 Exploder.js 第 35–43 行，紅色兩行）。呼叫端一行都不用改，這就是多型。
其他：一般、快速、坦克三種只在建構子換數值；撲擊者用 5 個狀態的狀態機（State 模式）；大腦本身是 Strategy。
左下：新增一種殭屍——寫一個 Enemy 子類、在 createSession.js 的工廠註冊 type、需要的話加進出怪表。EnemyFactory 替每種殭屍開一個物件池：Factory＋Registry＋Object Pool，不加 switch。（連線端的 EntityStandIns 也要確認。）
中間那張是 AI 概念圖，不是遊戲截圖。
（來源：launch_research2.md §2，origin/main 5d71ecf5。）`,
  `【第 9 頁｜06 AI × OOP】5:25–5:55（30 秒）｜張中愷（暫定，待確認）
有了 AI，OOP 不是變少，而是變成給 AI 的規則。
看表：以前 OOP 是讓人看得懂、改得動；現在多一個用途——給 AI 的規則和邊界。寫類別幾乎免費，所以敢拆很細。人的工作從寫類別，變成決定該有哪些抽象、做驗收。
→ 按一下出結論：新功能只能加新類別，多個 AI 才能同時開工、不互相踩。剛剛的武器和殭屍就是例子：新增一種，只加類別，主流程沒改。
底下一行是流程：人定方向 → agent 實作 → 另一個 agent 審查 → 測試＋截圖比對 → 人驗收合併。`,
  `【第 10 頁｜07 連線・架構】5:55–6:10（15 秒）｜張中愷（暫定，待確認）
一套 JS 遊戲邏輯，瀏覽器和伺服器共用。
瀏覽器負責畫面和輸入；連線時透過 WebSocket 接到 Node 伺服器，由伺服器判定。中間紅框的 game/、entities/ 兩邊都 import 同一份。
中間那行也是多型：同一份 GameSession 規則，單機用 LocalMode、線上用 SessionRoomGame、AI 試玩用 BotSeat，換掉的只有外殼。
底下工具一行帶過。`,
  `【第 11 頁｜07 最困難：連線】6:10–6:40（30 秒）｜張中愷（暫定，待確認）
最難的是三個人的畫面要一致，延遲還不能讓人感覺到。
每按一下出現一條，左邊時間軸同步亮起：
1. 伺服器說了算，每秒 30 步。
2. 自己的移動先在本機預測，別人的動作用插值補成平滑。
3. 開槍判定往回推 100 ms，對齊玩家當下看到的畫面。
4. 斷線 60 秒內可以回到原座位。
其他難處一行帶過：武器動畫對齊、AI 影片品質不穩、內顯效能。內顯沒實測就不報幀率。`,
  `【第 12 頁｜過場影片】6:40–6:55（15 秒）｜張中愷（暫定，待確認）
劇情過場是 AI 生成的影片。
先讓影片播，不要講話蓋過去。
【待填】正式過場片段 10–15 秒（1920×1080 mp4，可以沒聲音）・張量 挑。目前放 c1_city.mp4（約 5 秒、1280×720）當替身。`,
  `【第 13 頁｜08 其他】6:55–7:05（10 秒）｜張中愷（暫定，待確認）
三件事各一句，快速帶過：
AI 過場：分鏡 → 本機 GPU 生成 → 每鏡跑 6 個種子挑最好的 → 超解析、補幀。
AI 試玩員：Node 幾秒跑幾十局，用來調難度。
免安裝：打開網址就能玩，不用安裝。`,
  `【第 14 頁｜09 成果】7:05–7:30（25 秒）｜張量（暫定，待確認）
一個月做出來的東西：
3 章，最後打 Boss。
748 個類別（前端 686、伺服器 62），其中 293 個用到繼承，最長的繼承鏈有 5 層，例如 State → BotBehaviour → EngageBehaviour → RescuePinnedBehaviour → LeashedRescueBehaviour。這是原始碼裡的類別宣告數，不是執行時的物件數。
13 種武器和道具：9 種武器、4 種道具。
2,679 項自動測試，全部通過——AI 寫的程式就是靠這些測試驗收。
下面那條是 748 個類別分在哪：遊戲規則 114、介面 110、連線 110、畫面 108、戰鬥 89、過場音效 62、AI 玩家 54，其他 101。
（來源：類別＝launch_research2.md §3，origin/main 5d71ecf5 用 @babel/parser 掃描；章節、武器道具、測試＝launch_research.md §2，origin/main 6b3f4aa6 實跑 npm test：tests 2679, pass 2679, fail 0。）
【待確認】上台前在最新 main 重跑 npm test，更新測試數。`,
  `【第 15 頁｜10 commit 累計】7:30–7:50（20 秒）｜張量（暫定，待確認）
這條線是累計 commit 數：從 11/15 第一天的 32 筆開始，每天往上加，到 12/13 下午 2:43 一共 2,502 筆。
線越陡，代表那幾天做得越多。最陡的是紅色那段：12/5 到 12/7 三天累計多了 1,017 筆，約占全部四成，是好幾個 AI 同時開工的時候。反過來 11/26 到 11/28 三天只多 18 筆，線幾乎是平的——進度不是每天平均往上。
虛線是里程碑：11/24 連線、12/1 單關＋過場（這天還不能全破）、12/7 Boss。
（來源：launch_research2.md 每日 CSV 自行累加＝2,502，與 git log 總數相同；含 333 個合併提交，不含合併是 2,169。作者時間、台北日界；12/13 只算到 14:43 快照。）
【待重算】上台前用同一方法重抓到最新，終點數字會變。
不放每個人的 commit 數比較。`,
  `【第 16 頁｜結尾】7:50–8:00（10 秒）｜張量（暫定，待確認）
謝謝，歡迎繼續玩：用電腦開啟，掃 QR 或輸入網址。
每人一句分工（張量 多人連線與核心玩法／許宏睿 場景、模型與音效／張中愷 劇情、介面與頭目戰），停在這頁進 Q&A。
Q&A 準備：AI 寫了多少（人決定設計、規則、驗收、美感和聲音；實作大量由 agent 完成，每個 PR 都要過測試和驗收）／怎麼確定 AI 寫的是對的（2,679 項測試全過、截圖逐像素比對、另一個 agent 交叉審查、人試玩）／網頁效能（靜態合併、物件池、畫質分級；沒實測就不報數字）／連線延遲（權威伺服器、本機預測、插值、開槍回溯 100 ms）／OOP 擴充（新增一種殭屍或武器只加類別）／支援哪些裝置（電腦，鍵盤＋滑鼠）。
（主責來源：launch_research.md §1 依 git 歷史整理的建議，三人看過再定。）`,
  `【第 17 頁｜附錄 A】備援，不計時。
Demo 卡在「建隊＋AI 隊友」時：打 17 再按 Enter 播這段，台詞照第 6 頁 01 段講。播完打 7 再按 Enter 回武器 OOP。
【待填】Demo 備援錄影 A：建隊＋AI 隊友（1920×1080 mp4）・張量。`,
  `【第 18 頁｜附錄 B】備援，不計時。
Demo 卡在「第一章屍潮」時：打 18 再按 Enter 播這段，台詞照 02 段講。播完打 7 再按 Enter 回武器 OOP。
【待填】Demo 備援錄影 B：第一章屍潮＋武士刀（1920×1080 mp4）・張量。`,
  `【第 19 頁｜附錄 C】備援，不計時。
Demo 卡在「跳到第三章」時：打 19 再按 Enter 播這段，台詞照 03 段講。播完打 7 再按 Enter 回武器 OOP。
【待填】Demo 備援錄影 C：第三章燃料桶、權限卡電梯（1920×1080 mp4）・張量。`,
  `【第 20 頁｜附錄 D】備援，不計時。
Demo 卡在「Boss」時：打 20 再按 Enter 播這段，台詞照 04 段講。播完打 7 再按 Enter 回武器 OOP。
【待填】Demo 備援錄影 D：Boss（1920×1080 mp4）・張量。`,
];
