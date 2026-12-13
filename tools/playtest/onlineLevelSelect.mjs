// Real Chrome, two clients: lobby selection -> chapter 2 opening -> wipe -> chapter 2 retry.
// node tools/playtest/onlineLevelSelect.mjs [--port 18461]
// Owns an isolated server with the production components; never contacts the live server.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { RoomServer } from '../../server/RoomServer.js';
import { WsTransport } from '../../server/transport/WsTransport.js';
import { SessionRoomGame, STEP_SECONDS } from '../../server/game/SessionRoomGame.js';
import { HeroSelectGate, HERO_CONFIRM_MS } from '../../server/rooms/StartGate.js';
import { ChapterProgramme } from '../../server/rooms/Screening.js';
import { createGameHttp } from '../../server/http/gameHttp.js';
import { DamageInfo } from '../../web/js/entities/DamageInfo.js';

const at = process.argv.indexOf('--port');
const port = Number(at < 0 ? 18461 : process.argv[at + 1]);
if (!Number.isInteger(port) || port < 1 || port > 65535 || port === 8787) throw new Error('Choose a test port other than 8787');
const base = `http://127.0.0.1:${port}`;
const rooms = new RoomServer({
  createGame: () => new SessionRoomGame({ startGraceSeconds: 5 }),
  createGate: () => new HeroSelectGate(undefined, { confirmMs: HERO_CONFIRM_MS }),
  createProgramme: () => new ChapterProgramme(),
});
const http = createGameHttp();
const transport = new WsTransport(rooms).attach(http.server);
let browser;
let timer;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (predicate, label, limit = 60000) => {
  const end = Date.now() + limit;
  while (Date.now() < end) { if (await predicate()) return; await wait(100); }
  throw new Error(`Timed out: ${label}`);
};
const check = label => console.log(`ok  ${label}`);

try {
  await http.listen(port, '127.0.0.1');
  console.log(`Test server on ${base}`);
  let last = performance.now();
  timer = setInterval(() => { const now = performance.now(); rooms.tick((now - last) / 1000); last = now; }, STEP_SECONDS * 1000);
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    '--autoplay-policy=user-gesture-required',
  ] });
  const clients = [];
  for (const name of ['Host', 'Guest']) {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    const client = { page, room: null, errors: [], snapshots: [], pageErrors: [] };
    clients.push(client);
    page.setDefaultTimeout(60000);
    page.on('pageerror', error => client.pageErrors.push(error.message));
    // Expose only this test page's socket to send a deliberately forbidden guest request.
    await page.addInitScript(() => {
      const Socket = window.WebSocket;
      window.WebSocket = class extends Socket { constructor(...args) { super(...args); window.__testSocket = this; } };
    });
    page.on('websocket', ws => ws.on('framereceived', frame => {
      try {
        const m = JSON.parse(String(frame.payload));
        if (m.t === 'room') client.room = m;
        if (m.t === 'error') client.errors.push(m.code);
        if (m.t === 'snapshot' || m.t === 'snap') client.snapshots.push(m);
      } catch {}
    }));
    console.log(`Opening ${name}`);
    await page.goto(`${base}/web/index.html?level=ch1&play=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    for (let attempt = 0; ; attempt++) {
      try {
        await page.locator('input:visible').first().fill(name, { timeout: 6000 });
        await page.getByRole('button', { name: '進入主選單' }).click({ timeout: 6000 });
        break;
      } catch (error) {
        if (attempt >= 5) throw error;
        await page.mouse.click(320, 180); await wait(700);
      }
    }
    await page.locator('.hud-menu-entry', { hasText: '多人模式' }).click();
    console.log(`${name} reached multiplayer menu`);
  }
  const [host, guest] = clients;
  await host.page.getByRole('button', { name: '建立隊伍' }).click();
  await until(() => host.room?.code, 'created');
  const code = host.room.code;
  await guest.page.locator('.hud-net-code').fill(code);
  await guest.page.getByRole('button', { name: '加入隊伍' }).click();
  await until(() => host.room?.players.length === 2 && guest.room?.code === code, 'joined');

  await host.page.getByRole('combobox', { name: '起始關卡' }).selectOption('ch2');
  await until(() => clients.every(c => c.room?.startLevel === 'ch2'), 'selected chapter 2');
  for (const c of clients) {
    assert.equal(c.room.level, 'ch2');
    assert.equal(new URL(c.page.url()).searchParams.get('level'), 'ch1', 'selection keeps the page/socket');
    assert.equal(c.room.players.length, 2);
  }
  assert.equal(await guest.page.getByRole('combobox', { name: '起始關卡' }).isDisabled(), true);
  await guest.page.evaluate(() => window.__testSocket.send(JSON.stringify({ t: 'start-level', level: 'ch1' })));
  await until(() => guest.errors.includes('not-host'), 'non-host rejection');
  assert.equal(host.room.startLevel, 'ch2');
  check('host selects chapter 2; guest sees it read-only and cannot change it; both seats stay');

  await host.page.getByRole('button', { name: '開始遊戲' }).click();
  await until(() => clients.every(c => c.room?.state === 'picking'), 'picking');
  await host.page.locator('.hud-hero:visible:not([disabled])').nth(0).click();
  await guest.page.locator('.hud-hero:visible:not([disabled])').nth(1).click();
  await until(() => clients.every(c => c.room?.state === 'watching'), 'watching');
  assert.equal(host.room.cutscene, 'chapter2');
  for (const c of clients) {
    await c.page.waitForSelector('.cs-root');
    await until(() => c.page.evaluate(() => [...document.querySelectorAll('video.cs-video')].some(v => v.currentTime > 0.5 && !v.paused)), 'chapter 2 video playing', 25000);
  }
  check('both clients watch chapter 2 opening, with real video playback');
  for (const c of clients) await c.page.keyboard.down('Space');
  await until(() => clients.every(c => c.room?.state === 'playing'), 'playing', 20000);
  for (const c of clients) {
    await c.page.waitForURL(/level=ch2/);
    await c.page.keyboard.up('Space');
    await c.page.waitForSelector('.hud-ready-screen', { state: 'hidden' });
  }
  const room = rooms.findRoom(code);
  await until(() => room.players.every(p => !p.away), 'both pages rejoined');
  assert.deepEqual(room.humanIds, ['p1', 'p2']);
  assert.equal(room.game.session.context.level.name, 'ch2');
  // Test-owned server access: force a real authoritative wipe through DamageInfo.
  for (let hit = 0; hit < 30 && !room.game.finished; hit++) {
    for (const p of room.game.session.context.players) {
      if (p.damageable.alive) p.damageable.takeDamage(new DamageInfo({ amount: 9999, sourceId: 'playtest', targetId: p.id }));
    }
    await wait(100);
  }
  assert.equal(room.game.session.state, 'game-over');
  check('authoritative chapter 2 game reaches team wipe');
  for (const c of clients) await c.page.getByRole('button', { name: '重新開始', exact: true }).click();
  await until(() => clients.every(c => c.room?.state === 'regroup'), 'regroup');
  for (const c of clients) {
    const select = c.page.getByRole('combobox', { name: '起始關卡' });
    assert.equal(await select.inputValue(), 'ch2');
    assert.equal(await select.isDisabled(), true);
    assert.equal(c.room.startLevel, 'ch2');
    await c.page.getByRole('button', { name: '準備', exact: true }).click();
  }
  await until(() => room.state === 'playing', 'retry playing');
  assert.equal(room.level, 'ch2');
  assert.equal(room.game.session.context.level.name, 'ch2');
  for (const p of room.game.session.context.players) assert.equal(p.damageable.health, p.damageable.maxHealth);
  check('both clients ready; selected chapter 2 retries with fresh health');
  for (const c of clients) assert.deepEqual(c.pageErrors, []);
  check('no browser page errors');
} catch (error) {
  console.error(error);
  throw error;
} finally {
  clearInterval(timer);
  await browser?.close();
  for (const room of rooms.rooms.values()) room.game.end();
  await transport.close();
  await http.close();
}
