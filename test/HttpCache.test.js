import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import {
  acceptsGzip, etagMatches, GzipCache, isCompressible, isNotModified, makeEtag,
} from '../server/http/ContentCoding.js';
import { StaticFiles } from '../server/http/StaticFiles.js';
import { HttpApp } from '../server/http/HttpApp.js';
import { StaticRoute } from '../server/http/routes.js';
import { createGameHttp } from '../server/http/gameHttp.js';

test('acceptsGzip reads Accept-Encoding with q values and wildcards', () => {
  for (const yes of ['gzip', 'gzip, deflate, br', 'deflate, GZIP;q=0.5', '*', 'x-gzip', 'br;q=1, *;q=0.1']) {
    assert.equal(acceptsGzip(yes), true, yes);
  }
  for (const no of [undefined, '', 'identity', 'br, deflate', 'gzip;q=0', '*;q=0', 'gzip;q=0, *']) {
    assert.equal(acceptsGzip(no), false, String(no));
  }
});

test('isCompressible takes text types only, never media or binary models', () => {
  for (const type of ['text/html; charset=utf-8', 'text/javascript; charset=utf-8', 'text/css; charset=utf-8',
    'application/json; charset=utf-8', 'image/svg+xml', 'model/gltf+json', 'application/wasm']) {
    assert.equal(isCompressible(type), true, type);
  }
  for (const type of ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'audio/mpeg',
    'audio/ogg', 'model/gltf-binary', 'application/octet-stream', 'image/ktx2']) {
    assert.equal(isCompressible(type), false, type);
  }
});

test('ETag matching is weak and handles lists and *; If-None-Match beats If-Modified-Since', () => {
  const tag = makeEtag(255, 1000.7);
  assert.equal(tag, 'W/"ff-3e8"');
  assert.notEqual(makeEtag(255, 1000.7, true), tag);
  assert.equal(etagMatches(tag, tag), true);
  assert.equal(etagMatches('"ff-3e8"', tag), true);
  assert.equal(etagMatches('"nope", W/"ff-3e8"', tag), true);
  assert.equal(etagMatches('*', tag), true);
  assert.equal(etagMatches('W/"other"', tag), false);
  assert.equal(etagMatches('', tag), false);
  const mtime = Date.UTC(2026, 11, 12, 10, 0, 0, 500);
  const date = new Date(mtime).toUTCString();
  assert.equal(isNotModified({ 'if-modified-since': date }, tag, mtime), true);
  assert.equal(isNotModified({ 'if-modified-since': new Date(mtime - 5000).toUTCString() }, tag, mtime), false);
  assert.equal(isNotModified({ 'if-modified-since': 'garbage' }, tag, mtime), false);
  assert.equal(isNotModified({}, tag, mtime), false);
  assert.equal(isNotModified({ 'if-none-match': 'W/"x"', 'if-modified-since': date }, tag, mtime), false);
});

test('GzipCache compresses once per key, shares concurrent work, skips incompressible data and stays bounded', async () => {
  const cache = new GzipCache({ maxBytes: 600, minSize: 10 });
  assert.equal(cache.worthIt(5), false);
  assert.equal(cache.worthIt(100), true);
  assert.equal(cache.worthIt(cache.maxFileSize + 1), false);
  let reads = 0;
  const text = Buffer.from('abc'.repeat(2000));
  const read = async () => (reads++, text);
  const [a, b] = await Promise.all([cache.get('k1', read), cache.get('k1', read)]);
  assert.equal(reads, 1);
  assert.equal(a, b);
  assert.deepEqual(gunzipSync(a), text);
  await cache.get('k1', read);
  assert.equal(reads, 1);
  assert.equal(await cache.get('tiny', async () => Buffer.from('x')), null);
  const noise = Buffer.alloc(400);
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24;
  const big = await cache.get('noise', async () => noise);
  assert.ok(big === null || big.length < noise.length);
  for (let i = 0; i < 20; i++) await cache.get(`f${i}`, async () => Buffer.from(String(i).repeat(5000) + 'q'.repeat(i)));
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(cache.bytes <= 600 + 100, `cache holds ${cache.bytes} bytes`);
  await assert.rejects(cache.get('bad', async () => { throw new Error('x'); }));
  assert.equal(await cache.get('bad', async () => text) !== null, true);
});

async function makeRoot(t) {
  const root = await mkdtemp(join(tmpdir(), 'http-cache-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'web', 'js'), { recursive: true });
  await mkdir(join(root, 'art'), { recursive: true });
  await writeFile(join(root, 'web', 'index.html'), '<!DOCTYPE html>\n<html><head>\n</head><body></body></html>\n');
  await writeFile(join(root, 'web', 'js', 'big.js'), 'export const a = 1;\n'.repeat(500));
  await writeFile(join(root, 'web', 'js', 'tiny.js'), 'export {};\n');
  await writeFile(join(root, 'art', 'pic.png'), Buffer.alloc(4000, 7));
  await writeFile(join(root, 'art', 'model.glb'), Buffer.alloc(4000, 9));
  await writeFile(join(root, 'art', 'clip.mp4'), Buffer.alloc(5000, 1));
  await writeFile(join(root, 'art', 'data.json'), JSON.stringify(Array.from({ length: 300 }, (_, i) => ({ i }))));
  return root;
}

async function start(t, app) {
  const port = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  return (path, headers = {}, method = 'GET') => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('text files are gzipped on request with Vary, and the body round-trips', async (t) => {
  const root = await makeRoot(t);
  const get = await start(t, createGameHttp({ root }));
  const plain = await get('/web/js/big.js');
  assert.equal(plain.status, 200);
  assert.equal(plain.headers['content-encoding'], undefined);
  assert.equal(plain.headers.vary, 'Accept-Encoding');
  assert.equal(plain.headers['cache-control'], 'no-cache');
  const zipped = await get('/web/js/big.js', { 'Accept-Encoding': 'gzip, br' });
  assert.equal(zipped.status, 200);
  assert.equal(zipped.headers['content-encoding'], 'gzip');
  assert.equal(zipped.headers.vary, 'Accept-Encoding');
  assert.equal(Number(zipped.headers['content-length']), zipped.body.length);
  assert.ok(zipped.body.length < plain.body.length / 5);
  assert.deepEqual(gunzipSync(zipped.body), plain.body);
  assert.equal(zipped.headers['content-type'], 'text/javascript; charset=utf-8');
  assert.notEqual(zipped.headers.etag, plain.headers.etag);
  const refused = await get('/web/js/big.js', { 'Accept-Encoding': 'gzip;q=0' });
  assert.equal(refused.headers['content-encoding'], undefined);
  const json = await get('/art/data.json', { 'Accept-Encoding': 'gzip' });
  assert.equal(json.headers['content-encoding'], 'gzip');
});

test('tiny files and already compressed media are never gzipped', async (t) => {
  const root = await makeRoot(t);
  const get = await start(t, createGameHttp({ root }));
  for (const path of ['/web/js/tiny.js', '/art/pic.png', '/art/model.glb', '/art/clip.mp4']) {
    const res = await get(path, { 'Accept-Encoding': 'gzip' });
    assert.equal(res.status, 200, path);
    assert.equal(res.headers['content-encoding'], undefined, path);
    assert.equal(res.headers.vary, undefined, path);
    assert.ok(res.headers.etag, path);
  }
});

test('If-None-Match and If-Modified-Since answer 304 without a body, and a changed file is sent again', async (t) => {
  const root = await makeRoot(t);
  const get = await start(t, createGameHttp({ root }));
  for (const encoding of [undefined, 'gzip']) {
    const headers = encoding ? { 'Accept-Encoding': encoding } : {};
    const first = await get('/web/js/big.js', headers);
    const { etag } = first.headers;
    const lastModified = first.headers['last-modified'];
    assert.ok(etag && lastModified);
    const again = await get('/web/js/big.js', { ...headers, 'If-None-Match': etag });
    assert.equal(again.status, 304);
    assert.equal(again.body.length, 0);
    assert.equal(again.headers.etag, etag);
    assert.equal(again.headers['cache-control'], 'no-cache');
    assert.equal(again.headers['content-length'], undefined);
    assert.equal((await get('/web/js/big.js', { ...headers, 'If-Modified-Since': lastModified })).status, 304);
    assert.equal((await get('/web/js/big.js', { ...headers, 'If-None-Match': 'W/"stale"' })).status, 200);
  }
  // The identity tag does not validate the gzip representation, and vice versa.
  const identity = await get('/web/js/big.js');
  assert.equal((await get('/web/js/big.js', { 'Accept-Encoding': 'gzip', 'If-None-Match': identity.headers.etag })).status, 200);
  // A redeploy (new content and time) is picked up on the next load.
  const file = join(root, 'web', 'js', 'big.js');
  await writeFile(file, 'export const b = 2;\n'.repeat(600));
  await utimes(file, new Date(Date.now() + 60000), new Date(Date.now() + 60000));
  const fresh = await get('/web/js/big.js', { 'If-None-Match': identity.headers.etag });
  assert.equal(fresh.status, 200);
  assert.notEqual(fresh.headers.etag, identity.headers.etag);
});

test('304 also works for media, HEAD keeps the same headers and Range on video is unchanged', async (t) => {
  const root = await makeRoot(t);
  const get = await start(t, createGameHttp({ root }));
  const png = await get('/art/pic.png');
  assert.equal((await get('/art/pic.png', { 'If-None-Match': png.headers.etag })).status, 304);
  const head = await get('/web/js/big.js', { 'Accept-Encoding': 'gzip' }, 'HEAD');
  const full = await get('/web/js/big.js', { 'Accept-Encoding': 'gzip' });
  assert.equal(head.status, 200);
  assert.equal(head.body.length, 0);
  for (const name of ['content-length', 'content-encoding', 'etag', 'vary', 'content-type']) {
    assert.equal(head.headers[name], full.headers[name], name);
  }
  assert.equal((await get('/web/js/big.js', { 'If-None-Match': full.headers.etag }, 'HEAD')).status, 200);
  const ranged = await get('/art/clip.mp4', { Range: 'bytes=10-19', 'Accept-Encoding': 'gzip' });
  assert.equal(ranged.status, 206);
  assert.equal(ranged.headers['content-range'], 'bytes 10-19/5000');
  assert.equal(ranged.body.length, 10);
  assert.equal(ranged.headers['content-encoding'], undefined);
  assert.equal((await get('/art/clip.mp4', { Range: 'bytes=9999-' })).status, 416);
  const whole = await get('/art/clip.mp4');
  assert.equal(whole.headers['accept-ranges'], 'bytes');
  assert.equal(whole.body.length, 5000);
});

test('/health and the tagged game page stay uncompressed and unvalidated', async (t) => {
  const root = await makeRoot(t);
  const get = await start(t, createGameHttp({ root }));
  const health = await get('/health', { 'Accept-Encoding': 'gzip' });
  assert.equal(health.body.toString(), 'ok');
  assert.equal(health.headers['cache-control'], 'no-store');
  assert.equal(health.headers['content-encoding'], undefined);
  assert.equal(health.headers.etag, undefined);
  const page = await get('/web/index.html', { 'Accept-Encoding': 'gzip' });
  assert.equal(page.status, 200);
  assert.match(page.body.toString(), /coop-server/);
  assert.equal(page.headers['content-encoding'], undefined);
  assert.equal(page.headers.etag, undefined);
  assert.equal((await get('/web/index.html', { 'If-None-Match': '*' })).status, 200);
});

test('a no-store StaticFiles (the dev server) behaves exactly as before', async (t) => {
  const root = await makeRoot(t);
  const get = await start(t, new HttpApp([new StaticRoute(new StaticFiles({ root }))]));
  const res = await get('/web/js/big.js', { 'Accept-Encoding': 'gzip' });
  assert.equal(res.status, 200);
  assert.equal(res.headers['cache-control'], 'no-store');
  for (const name of ['content-encoding', 'etag', 'last-modified', 'vary']) assert.equal(res.headers[name], undefined, name);
  assert.equal(res.body.length, Number(res.headers['content-length']));
  assert.equal((await get('/web/js/big.js', { 'If-None-Match': '*' })).status, 200);
});
