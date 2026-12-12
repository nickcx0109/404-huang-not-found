// Pure helpers for HTTP content negotiation and validators (no I/O), used by StaticFiles.
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';

const gzipAsync = promisify(gzip);

/** Content-Types worth gzipping. Images, audio, video, fonts and binary models are already compact. */
const TEXT_TYPE = /^(text\/|application\/(json|javascript|wasm)|image\/svg\+xml|model\/gltf\+json)/;

/** True when a response of this Content-Type is plain text that gzip shrinks well. */
export function isCompressible(contentType) {
  return TEXT_TYPE.test(contentType);
}

/** Does an `Accept-Encoding` header allow gzip? (`gzip;q=0` and `*;q=0` do not; `*` and `x-gzip` do.) */
export function acceptsGzip(header) {
  if (!header) return false;
  let star = null;
  for (const part of String(header).split(',')) {
    const [name, ...params] = part.trim().toLowerCase().split(';');
    let q = 1;
    for (const param of params) {
      const m = /^\s*q\s*=\s*([\d.]+)\s*$/.exec(param);
      if (m) q = Number(m[1]);
    }
    if (name === 'gzip' || name === 'x-gzip') return q > 0;
    if (name === '*') star = q > 0;
  }
  return star === true;
}

/** A weak validator from size and modification time; the gzip form gets its own tag. */
export function makeEtag(size, mtimeMs, gzipped = false) {
  return `W/"${size.toString(16)}-${Math.floor(mtimeMs).toString(16)}${gzipped ? '-gz' : ''}"`;
}

/** Weak comparison of an `If-None-Match` header with our tag (`*` matches anything). */
export function etagMatches(header, etag) {
  if (!header) return false;
  const bare = (tag) => tag.trim().replace(/^W\//, '');
  const ours = bare(etag);
  return String(header).split(',').some((tag) => tag.trim() === '*' || bare(tag) === ours);
}

/**
 * True when the client's cached copy is still current, so a 304 is enough.
 * `If-None-Match` wins; `If-Modified-Since` is only looked at without it (RFC 9110).
 */
export function isNotModified(headers, etag, mtimeMs) {
  if (headers['if-none-match']) return etagMatches(headers['if-none-match'], etag);
  const since = Date.parse(headers['if-modified-since'] ?? '');
  return Number.isFinite(since) && Math.floor(mtimeMs / 1000) * 1000 <= since;
}

/**
 * Keeps gzipped bodies in memory (bounded), so each text file is compressed once per version
 * rather than once per request. Concurrent requests for the same file share one compression.
 */
export class GzipCache {
  /** @param {{ maxBytes?: number, minSize?: number, maxFileSize?: number, level?: number }} [options] */
  constructor({ maxBytes = 64 * 1024 * 1024, minSize = 1024, maxFileSize = 16 * 1024 * 1024, level = 6 } = {}) {
    this.maxBytes = maxBytes;
    this.minSize = minSize;
    this.maxFileSize = maxFileSize;
    this.level = level;
    this.bytes = 0;
    this._entries = new Map(); // key -> Promise<Buffer|null>, oldest first
    this._sizes = new Map();
  }

  /** Worth compressing: big enough to matter, small enough to hold. */
  worthIt(size) {
    return size >= this.minSize && size <= this.maxFileSize;
  }

  /**
   * The gzipped bytes for `key` (path + validator), or null when gzip would not make it smaller.
   * @param {string} key
   * @param {() => Promise<Buffer>} read  loads the original bytes on a miss
   */
  get(key, read) {
    const hit = this._entries.get(key);
    if (hit) {
      this._entries.delete(key);
      this._entries.set(key, hit); // most recently used last
      return hit;
    }
    const pending = (async () => {
      const raw = await read();
      const packed = await gzipAsync(raw, { level: this.level });
      return packed.length < raw.length ? packed : null;
    })();
    this._entries.set(key, pending);
    pending.then(
      (packed) => {
        const size = packed ? packed.length : 0;
        this._sizes.set(key, size);
        this.bytes += size;
        this._evict(key);
      },
      () => this._entries.delete(key),
    );
    return pending;
  }

  _evict(keep) {
    for (const key of this._entries.keys()) {
      if (this.bytes <= this.maxBytes) break;
      if (key === keep || !this._sizes.has(key)) continue;
      this.bytes -= this._sizes.get(key);
      this._sizes.delete(key);
      this._entries.delete(key);
    }
  }
}
