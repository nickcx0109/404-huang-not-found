#!/usr/bin/env node
// Turns downloaded music into the game's looping background tracks (web/assets/music/).
//
//   node tools/audio/make_music.mjs <download folder>                  all tracks in TRACKS below
//   node tools/audio/make_music.mjs --one <file> <name.ogg> [--trim]   one file (to try another song)
//
// Each track is brought to the same loudness (TARGET_LUFS, measured with ffmpeg's EBU R128 meter and
// applied as one fixed gain, so the loop seam is not touched), resampled to 44.1 kHz stereo and encoded
// as Ogg Vorbis at about 112 kbit/s. `--trim` (or trim: true below) cuts digital silence from both
// ends, for songs that would otherwise leave a pause each time they loop. Sources and licences are in
// web/assets/music/CREDITS.md. Needs ffmpeg on PATH, or FFMPEG=<path to ffmpeg>.
import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const OUT = resolve(fileURLToPath(new URL('../../web/assets/music/', import.meta.url)));
const TARGET_LUFS = -20;
const PEAK_CEILING_DB = -1.5;
/** Silence below this level (dB) at either end counts as a gap when trimming. */
const SILENCE_DB = -60;
/** Kept after trimming the end, so a fading note still dies away naturally. */
const KEEP_TAIL_SECONDS = 0.35;

// Output name: source file in the download folder, and whether to trim.
const TRACKS = {
  'tragic-ambient-main-menu.ogg': { source: 'ambientmain_0.ogg', trim: true },
  'stage-1.ogg': { source: 'Stage_1.mp3', trim: true },
  'stage-2.ogg': { source: 'Stage_2.mp3' },
  'stage-3.ogg': { source: 'Stage_3.mp3' },
  'stage-boss.ogg': { source: 'Stage_boss.mp3', trim: true },
};

/** Runs ffmpeg and returns what it printed on stderr (where its meters go). */
function ffmpeg(args, what) {
  const result = spawnSync(FFMPEG, ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (result.status !== 0) throw new Error(`ffmpeg could not ${what}: ${result.stderr || result.error}`);
  return result.stderr;
}

function measure(input, filters) {
  const log = ffmpeg(['-i', input, '-af', [...filters, 'ebur128=peak=true'].join(','), '-f', 'null', '-'], 'read ' + input);
  const summary = log.slice(log.lastIndexOf('Summary:'));
  const lufs = Number(summary.match(/I:\s+(-?[\d.]+) LUFS/)?.[1]);
  const peak = Number(summary.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1]);
  if (!Number.isFinite(lufs)) throw new Error('no loudness reading for ' + input);
  return { lufs, peak: Number.isFinite(peak) ? peak : -Infinity };
}

function trimFilters() {
  // Cut leading silence; reverse, cut the (now leading) tail silence but keep a short decay; reverse back.
  const cut = `silenceremove=start_periods=1:start_threshold=${SILENCE_DB}dB:start_silence=0`;
  const keep = `silenceremove=start_periods=1:start_threshold=${SILENCE_DB}dB:start_silence=${KEEP_TAIL_SECONDS}`;
  return [cut, 'areverse', keep, 'areverse'];
}

function make(input, name, { trim = false } = {}) {
  const base = ['aresample=44100', 'aformat=channel_layouts=stereo', ...(trim ? trimFilters() : [])];
  const before = measure(input, base);
  // One fixed gain to the target loudness, lowered if it would push the peak over the ceiling.
  const gain = Math.min(TARGET_LUFS - before.lufs, PEAK_CEILING_DB - before.peak);
  const out = join(OUT, name);
  const filters = [...base, `volume=${gain.toFixed(2)}dB`].join(',');
  ffmpeg(['-y', '-i', input, '-af', filters, '-map_metadata', '-1', '-c:a', 'libvorbis', '-b:a', '112k', out], 'write ' + out);
  const after = measure(out, []);
  const megabytes = statSync(out).size / 1e6;
  console.log(`${name}: ${before.lufs.toFixed(1)} -> ${after.lufs.toFixed(1)} LUFS, peak ${after.peak.toFixed(1)} dBFS, ` +
    `gain ${gain.toFixed(1)} dB, ${megabytes.toFixed(2)} MB`);
}

const args = process.argv.slice(2);
if (args[0] === '--one' && args.length >= 3) {
  make(resolve(args[1]), args[2], { trim: args.includes('--trim') });
} else if (args.length === 1) {
  for (const [name, { source, trim }] of Object.entries(TRACKS)) make(join(resolve(args[0]), source), name, { trim });
} else {
  console.error('usage: node tools/audio/make_music.mjs <download folder>\n' +
    '       node tools/audio/make_music.mjs --one <file> <name.ogg> [--trim]');
  process.exit(1);
}
