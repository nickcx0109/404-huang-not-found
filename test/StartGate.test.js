import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { playsWithoutClickGate } from '../web/js/cutscenes/StartGate.js';

const wants = address => playsWithoutClickGate(new URL(address, 'http://game.test/web/cutscene.html'));
const next = search => 'cutscene.html?name=opening&next=' + encodeURIComponent('index.html' + search);

test('only the cutscene page the solo 「開始」 button opens loses the click gate', () => {
  assert.equal(wants(next('?level=ch1&play=1')), true);
  assert.equal(wants(next('?level=ch3&play=1&quality=low')), true);
});

test('hand-opened pages, a chosen shot, a frozen frame, other pages and online rooms keep the gate', () => {
  for (const address of [
    'cutscene.html?name=opening',
    'cutscene.html?next=' + encodeURIComponent('index.html?level=ch1&play=1'),
    'cutscene.html',
    next('?level=ch1&play=1') + '&at=c1_08',
    next('?level=ch1&play=1') + '&freeze=2',
    next('?level=ch1'),
    next('?level=ch1&play=1&server=ws://127.0.0.1:8787'),
    'cutscene.html?name=opening&next=' + encodeURIComponent('https://example.com/web/index.html?play=1'),
    'cutscene.html?name=opening&next=' + encodeURIComponent('other.html?play=1'),
    'cutscene.html?name=opening&next=' + encodeURIComponent('http://[bad'),
  ]) assert.equal(wants(address), false, address);
});

test('cutscenes/main.js asks StartGate and keeps the gate for screenshots (freeze)', async () => {
  const main = await readFile(new URL('../web/js/cutscenes/main.js', import.meta.url), 'utf8');
  assert.match(main, /clickToStart: freeze === null && !playsWithoutClickGate\(location\.href\)/);
});
