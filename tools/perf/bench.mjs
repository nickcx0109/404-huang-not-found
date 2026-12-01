#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { startServer } from '../serve.mjs';

const { values } = parseArgs({
  options: {
    level: { type: 'string', default: 'ch2' },
    quality: { type: 'string', default: 'default' },
    gpu: { type: 'boolean', default: false },
    zombies: { type: 'string', default: '' },
  },
});
const { level, quality, gpu } = values;
if (!/^[A-Za-z0-9_-]+$/.test(level)) throw new Error('Invalid --level');
if (!['default', 'low', 'medium', 'high'].includes(quality)) throw new Error('Invalid --quality');

const server = await startServer({ port: 0, quiet: true });
let browser;
try {
  const gl = gpu ? ['--use-angle=d3d11', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  browser = await chromium.launch({ headless: true, args: [...gl, '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => console.error('[page error]', error.message));
  const params = new URLSearchParams({ level, bench: '1' });
  if (quality !== 'default') params.set('quality', quality);
  if (values.zombies) params.set('zombies', values.zombies);
  await page.goto(server.url + '/web/index.html?' + params, { timeout: 120000 });
  await page.waitForFunction(() => window.__benchmark || window.__error, null, { polling: 250, timeout: 120000 });
  const { result, error } = await page.evaluate(() => ({ result: window.__benchmark, error: window.__error }));
  if (error) throw new Error(error);
  console.log(JSON.stringify({ level, quality, renderer: gpu ? 'd3d11' : 'swiftshader', ...result }, null, 2));
} finally {
  try {
    await browser?.close();
  } finally {
    await server.close();
  }
}
