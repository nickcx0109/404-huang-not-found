import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamLinks, INVITE_KEPT_PARAMS } from '../web/js/net/TeamLinks.js';

test('invite keeps only play and server, then level and join', () => {
  assert.deepEqual([...INVITE_KEPT_PARAMS], ['play', 'server']);
  assert.equal(
    TeamLinks.invite({ href: 'http://localhost:8787/web/index.html?level=ch1&play=1&debug=1&from=gate#x', code: 'AB2C', level: 'ch2' }),
    'http://localhost:8787/web/index.html?play=1&level=ch2&join=AB2C');
  assert.equal(
    TeamLinks.invite({ href: 'http://localhost:8080/web/index.html?server=ws://localhost:8787&play=1', code: 'AB2C', level: 'ch3' }),
    'http://localhost:8080/web/index.html?play=1&server=ws%3A%2F%2Flocalhost%3A8787&level=ch3&join=AB2C');
});

test('invite drops debug, from, spawn, quality and the hash', () => {
  const link = TeamLinks.invite({ href: 'http://h/p?play=1&debug=1&from=a&spawn=2&quality=low#top', code: 'AB2C' });
  assert.equal(link, 'http://h/p?play=1&join=AB2C');
});

test('invite has no level param when none is given', () => {
  assert.equal(TeamLinks.invite({ href: 'http://h/p?play=1', code: 'AB2C', level: null }), 'http://h/p?play=1&join=AB2C');
});

test('invite is null for a bad code or a bad href', () => {
  assert.equal(TeamLinks.invite({ href: 'http://h/p', code: 'ab' }), null);
  assert.equal(TeamLinks.invite({ href: 'http://h/p', code: 'ab2c' }), null);
  assert.equal(TeamLinks.invite({ href: null, code: 'AB2C' }), null);
  assert.equal(TeamLinks.invite({ href: 'not a url', code: 'AB2C' }), null);
});

test('openLevel sets the level in place and drops join, from and spawn', () => {
  assert.equal(
    TeamLinks.openLevel('http://h/web/index.html?level=ch1&play=1&join=XXXX&from=a&spawn=1&quality=low', 'ch2'),
    'http://h/web/index.html?level=ch2&play=1&quality=low');
});

test('openLevel adds a missing level, keeps server and quality, and rejects a bad href', () => {
  assert.equal(
    TeamLinks.openLevel('http://h/p?play=1&server=ws%3A%2F%2Fx&quality=low', 'ch3'),
    'http://h/p?play=1&server=ws%3A%2F%2Fx&quality=low&level=ch3');
  assert.equal(TeamLinks.openLevel(null, 'ch3'), null);
  assert.equal(TeamLinks.openLevel('nope', 'ch3'), null);
});
