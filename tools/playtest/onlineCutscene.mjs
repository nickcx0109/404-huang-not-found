// The real online flow in a browser that can decode H.264 (Playwright's bundled Chromium cannot):
// main menu -> multiplayer -> create/join a team -> pick a hero -> host starts -> the chapter's opening
// must show on every human's page as real <video> elements that play, then the room goes to `playing`.
//
//   node tools/playtest/onlineCutscene.mjs [--port 18460] [--scenario menu|url|bots|ch2|rejoin|all] [--channel chrome|msedge]
//     [--throttle <Mbit/s>[,<latency ms>]] [--trace] [--ws] [--autoplay user-gesture-required|no-user-gesture-required]
//
// Starts its own game server on the given port (never 8787) and stops it. Exits 0 and prints "skipped"
// when no real Chrome/Edge is installed. Not part of `npm test`.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? process.argv[at + 1] : fallback;
};
const PORT = Number(arg('port', 18460));
if (PORT === 8787) throw new Error('8787 is the live server');
const SCENARIO = arg('scenario', 'all');
const CHANNEL = arg('channel', 'chrome');
const BASE = `http://127.0.0.1:${PORT}`;

const BROWSERS = {
  chrome: ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app'],
  msedge: ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/microsoft-edge'],
};
if (!(BROWSERS[CHANNEL] ?? []).some(existsSync)) {
  console.log(`skipped: no ${CHANNEL} installed (H.264 needs a real browser)`);
  process.exit(0);
}

const taken = await fetch(`${BASE}/health`).then(() => true, () => false);
if (taken) throw new Error(`port ${PORT} is already in use; stop that server or pick another --port`);
const server = spawn(process.execPath, ['server/main.mjs'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' }, stdio: 'ignore' });
let serverExited = false;
server.on('exit', () => { serverExited = true; });
const stopServer = () => server.kill();
process.on('exit', stopServer);
for (let i = 0; i < 50; i++) {
  if (serverExited) throw new Error('the game server exited at start-up');
  try { if ((await fetch(`${BASE}/health`)).ok) break; } catch {}
  await new Promise(r => setTimeout(r, 200));
}

const browser = await chromium.launch({ channel: CHANNEL, headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', `--autoplay-policy=${arg('autoplay', 'user-gesture-required')}`] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

/** One player's page, with the room messages the server sent it. */
class Client {
  constructor(label, page) {
    this.label = label;
    this.page = page;
    this.rooms = [];
    page.setDefaultTimeout(60000);
    // a reloaded page opens a new socket: only its messages count
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) this.rooms = []; });
    page.addInitScript(() => {
      window.__playRejections = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        const result = play.call(this);
        result?.catch?.(error => window.__playRejections.push(`${this.src.split('/').pop()}: ${error.name}`));
        return result;
      };
    });
    page.on('pageerror', e => console.log(`[${label} pageerror]`, e.message));
    page.on('console', m => { if (/cutscene|video|play\(\)|NotAllowed/i.test(m.text())) console.log(`[${label}]`, m.text().slice(0, 200)); });
    const T0 = Date.now();
    page.on('websocket', ws => {
      if (process.argv.includes('--ws')) { console.log(`[${label}] +${Date.now() - T0}ms ws open ${ws.url()}`); ws.on('close', () => console.log(`[${label}] +${Date.now() - T0}ms ws close`)); ws.on('framereceived', f => { const t = String(f.payload); if (!t.includes('"snap"') && !t.includes('"pong"')) console.log(`[${label}] +${Date.now() - T0}ms <- ${t.slice(0, 90)}`); }); ws.on('framesent', f => !String(f.payload).includes('"ping"') && console.log(`[${label}] +${Date.now() - T0}ms -> ${String(f.payload).slice(0, 90)}`)); }
      ws.on('framereceived', f => {
      try { const m = JSON.parse(String(f.payload)); if (m.t === 'room') this.rooms.push(m); } catch {}
      });
    });
  }
  get room() { return this.rooms.at(-1) ?? null; }
  async until(predicate, what, ms = 60000) {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (predicate()) return true; await wait(100); }
    console.log(`[${this.label}] timed out waiting for ${what}; room =`, JSON.stringify(this.room)?.slice(0, 300));
    return false;
  }
  async open(url) {
    await this.page.goto(url);
    // The title sequence ends on a click, and a click that lands before it is ready is lost: try until the name box takes the name.
    for (let tries = 0; ; tries++) {
      try {
        await this.page.locator('input:visible').first().fill(this.label, { timeout: 10000 });
        await this.page.getByRole('button', { name: '進入主選單' }).click({ timeout: 10000 });
        break;
      } catch (error) {
        if (tries >= 5) throw error;
        await this.page.mouse.click(320, 180);
        await wait(700);
      }
    }
    await this.page.waitForSelector('.hud-menu-entry');
  }
  async toLobby() { await this.page.locator('.hud-menu-entry', { hasText: '多人模式' }).click(); }
  async create(chapter) {
    if (chapter) await this.page.locator('.hud-net-chapter', { hasText: `第 ${chapter} 章　` }).click();
    await this.page.getByRole('button', { name: '建立隊伍' }).click();
    await this.until(() => this.room?.code, 'room code');
    return this.room.code;
  }
  async join(code) {
    await this.page.locator('.hud-net-code').fill(code);
    await this.page.getByRole('button', { name: '加入隊伍' }).click();
    // a page on another level than the team's reloads on it and joins again
    await this.page.waitForURL(/join=/, { timeout: 4000 }).catch(() => {});
    await wait(500);
    await this.until(() => this.room?.code === code, 'joined');
    if (process.argv.includes('--after-join')) { await wait(4000); console.log(this.label, 'after join:', this.page.url(), (await this.page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' / ').slice(0, 200)); }
  }
  async pickHero(index) {
    await this.until(() => this.room?.state === 'picking', 'picking', 8000);
    await wait(700);
    await this.page.locator('.hud-hero:visible:not([disabled])').nth(index).click();
  }
  /** What the page shows of the cutscene right now. */
  cutscene() {
    return this.page.evaluate(() => {
      const videos = [...document.querySelectorAll('video.cs-video')];
      return {
        overlay: Boolean(document.querySelector('.cs-root')),
        videos: videos.map(v => ({ src: v.currentSrc.split('/').pop(), t: +v.currentTime.toFixed(2), paused: v.paused, muted: v.muted, ready: v.readyState, hidden: v.hidden, error: v.error?.code ?? null })),
        activation: navigator.userActivation?.hasBeenActive ?? null, rejections: window.__playRejections,
        failedNote: [...document.querySelectorAll('.cs-video-placeholder')].some(e => !e.hidden),
      };
    });
  }
}

const newClient = async label => new Client(label, await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage());

// --throttle <Mbit/s>[,<latency ms>]: once the team is set, the page gets a slow line (the opening's clips are fetched after that)
const THROTTLE = arg('throttle', null)?.split(',').map(Number);
async function slowLine(...clients) {
  if (!THROTTLE) return;
  for (const { page } of clients) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: THROTTLE[1] ?? 60, downloadThroughput: THROTTLE[0] * 125000, uploadThroughput: 125000 });
  }
}

/** Watch `client` until its opening has really played video: a clip whose time moved and which was not muted by a block. */
async function expectVideoPlays(client, what) {
  const seen = new Map();
  let overlaySeen = false;
  let failed = false;
  let last = null;
  const began = Date.now();
  const end = Date.now() + 25000;
  while (Date.now() < end && client.room?.state === 'watching') {
    const s = await client.cutscene();
    last = s;
    if (process.argv.includes('--trace')) console.log(`  ${client.label} +${Math.round((Date.now() - began) / 1000)}s`, JSON.stringify(s.videos));
    overlaySeen ||= s.overlay;
    failed ||= s.failedNote || s.videos.some(v => v.error);
    for (const v of s.videos) if (!v.hidden) seen.set(v.src, Math.max(seen.get(v.src) ?? 0, v.t));
    if ([...seen.values()].filter(t => t > 0.5).length >= 2) break;
    await wait(250);
  }
  check(overlaySeen, `${what}: overlay shown while watching`);
  check([...seen.values()].some(t => t > 0.5), `${what}: video currentTime advanced (${JSON.stringify([...seen])})`);
  check(!failed, `${what}: no video error / "cannot play" notice (user activation ${last?.activation}, play() rejections ${JSON.stringify(last?.rejections)})`);
}

const flows = {
  // main menu -> multiplayer -> create / join, with a guest and a late guest
  async menu() {
    const host = await newClient('Host'); const guest = await newClient('Guest');
    await host.open(`${BASE}/web/index.html?play=1`); await host.toLobby();
    const code = await host.create(1);
    await guest.open(`${BASE}/web/index.html?play=1`); await guest.toLobby(); await guest.join(code);
    await slowLine(host, ...(typeof guest === 'undefined' ? [] : [guest]));
    await host.page.getByRole('button', { name: '開始遊戲' }).click();
    await Promise.all([host.pickHero(0), guest.pickHero(1)]);
    check(await host.until(() => host.room?.state === 'watching', 'watching'), 'menu: room went to watching');
    if (process.argv.includes('--trace')) console.log('players', JSON.stringify(host.room?.players), 'guest msgs', guest.rooms.map(r => r.state), (await guest.page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' / ').slice(0, 200));
    check(host.room?.cutscene === 'opening', `menu: cutscene is opening (${host.room?.cutscene})`);
    await Promise.all([expectVideoPlays(host, 'menu/host'), expectVideoPlays(guest, 'menu/guest')]);
    check(await host.until(() => host.room?.state === 'playing', 'playing', 170000), 'menu: room went on to playing');
  },
  // the direct URL the user types: ?level=ch1&play=1
  async url() {
    const host = await newClient('Host'); const guest = await newClient('Guest');
    await host.open(`${BASE}/web/index.html?level=ch1&play=1`); await host.toLobby();
    const code = await host.create();
    await guest.open(`${BASE}/web/index.html?level=ch1&play=1`); await guest.toLobby(); await guest.join(code);
    await slowLine(host, ...(typeof guest === 'undefined' ? [] : [guest]));
    await host.page.getByRole('button', { name: '開始遊戲' }).click();
    await Promise.all([host.pickHero(0), guest.pickHero(1)]);
    check(await host.until(() => host.room?.state === 'watching', 'watching'), 'url: room went to watching');
    await Promise.all([expectVideoPlays(host, 'url/host'), expectVideoPlays(guest, 'url/guest')]);
    // skipping: hold Space on both pages
    for (const c of [host, guest]) await c.page.keyboard.down('Space');
    check(await host.until(() => host.room?.state === 'playing', 'playing after skip', 15000), 'url: holding Space on both pages skips to playing');
  },
  // the host alone with AI teammates
  async bots() {
    const host = await newClient('Host');
    await host.open(`${BASE}/web/index.html?level=ch1&play=1`); await host.toLobby();
    await host.create();
    await host.page.getByRole('button', { name: '新增 AI 隊友' }).click(); await wait(500);
    await host.page.getByRole('button', { name: '新增 AI 隊友' }).click(); await wait(500);
    await slowLine(host, ...(typeof guest === 'undefined' ? [] : [guest]));
    await host.page.getByRole('button', { name: '開始遊戲' }).click();
    await host.pickHero(0);
    check(await host.until(() => host.room?.state === 'watching', 'watching'), 'bots: room went to watching');
    await expectVideoPlays(host, 'bots/host');
  },
  // chapter 2 chosen in the lobby: its opening ("chapter2") plays, not chapter 1's
  async ch2() {
    const host = await newClient('Host');
    await host.open(`${BASE}/web/index.html?level=ch1&play=1`); await host.toLobby();
    await host.create(2);
    await host.page.getByRole('button', { name: '新增 AI 隊友' }).click(); await wait(500);
    await host.page.getByRole('button', { name: '開始遊戲' }).click();
    await host.pickHero(0);
    check(await host.until(() => host.room?.state === 'watching', 'watching'), 'ch2: room went to watching');
    check(host.room?.cutscene === 'chapter2', `ch2: cutscene is chapter2 (${host.room?.cutscene})`);
    await expectVideoPlays(host, 'ch2/host');
  },
  // a page reloaded while the opening plays takes its seat back and sees the opening again
  async rejoin() {
    const host = await newClient('Host');
    await host.open(`${BASE}/web/index.html?level=ch1&play=1`); await host.toLobby();
    await host.create();
    await host.page.getByRole('button', { name: '新增 AI 隊友' }).click(); await wait(500);
    await host.page.getByRole('button', { name: '開始遊戲' }).click();
    await host.pickHero(0);
    check(await host.until(() => host.room?.state === 'watching', 'watching'), 'rejoin: room went to watching');
    await host.page.reload();
    check(await host.until(() => host.room?.state === 'watching', 'watching again'), 'rejoin: back in the room, still watching');
    await expectVideoPlays(host, 'rejoin/host');
  },
};

try {
  for (const name of SCENARIO === 'all' ? Object.keys(flows) : [SCENARIO]) {
    console.log(`--- ${name}`);
    await flows[name]();
  }
} finally {
  await browser.close();
  stopServer();
}
console.log(failures.length ? `${failures.length} check(s) failed` : 'all checks passed');
process.exit(failures.length ? 1 : 0);
