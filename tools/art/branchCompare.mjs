// Pure helpers for tools/art/compare-branch.mjs: command line parsing, the argument lists for
// shots.mjs / compare.mjs, and the "make a temporary checkout, always remove it" wrapper.
// Nothing here touches git, the disk or a browser by itself, so test/BranchCompare.test.js can cover it.

import { parseArgs } from 'node:util';

export const DEFAULT_BASE = 'origin/main';
export const DEFAULT_LEVEL = 'ch2';

const LEVEL_NAME = /^[A-Za-z0-9_-]+$/;

export const USAGE =
  'usage: node tools/art/compare-branch.mjs [base-ref] [--level <name>] [--shots a,b] [--presets a,b] ' +
  '[--palette <block>] [--query <a=1&b=2>] [--timeout <s>] [--gpu] [--max-delta <n>] [--max-share <f>]\n' +
  '  base-ref defaults to ' + DEFAULT_BASE + ', --level defaults to ' + DEFAULT_LEVEL;

/**
 * Reads the command line of compare-branch.mjs. Throws an Error with a readable message on bad input.
 * @param {string[]} argv arguments after the script name
 */
export function parseCompareBranchArgs(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      level: { type: 'string', default: DEFAULT_LEVEL },
      shots: { type: 'string' },
      presets: { type: 'string' },
      palette: { type: 'string' },
      query: { type: 'string' },
      timeout: { type: 'string' },
      gpu: { type: 'boolean', default: false },
      'max-delta': { type: 'string' },
      'max-share': { type: 'string' },
    },
  });
  if (positionals.length > 1) throw new Error('at most one base ref, got: ' + positionals.join(' '));
  const base = positionals[0] ?? DEFAULT_BASE;
  if (base.startsWith('-')) throw new Error('invalid base ref "' + base + '"');
  if (!LEVEL_NAME.test(values.level)) throw new Error('invalid level name "' + values.level + '"');
  return {
    base,
    level: values.level,
    shots: values.shots ?? null,
    presets: values.presets ?? null,
    palette: values.palette ?? null,
    query: values.query ?? null,
    timeout: values.timeout ?? null,
    gpu: values.gpu,
    maxDelta: values['max-delta'] ?? null,
    maxShare: values['max-share'] ?? null,
  };
}

/** Argument list for `node shots.mjs`: one checkout (`root`) into one folder (`out`), lossless so compare is exact. */
export function shotsArgs(options, root, out) {
  const args = ['--level', options.level, '--root', root, '--out', out, '--format', 'png'];
  for (const name of ['shots', 'presets', 'palette', 'query', 'timeout']) {
    if (options[name] !== null) args.push('--' + name, options[name]);
  }
  if (options.gpu) args.push('--gpu');
  return args;
}

/** Argument list for `node compare.mjs`. */
export function compareArgs(options, before, after) {
  const args = [before, after];
  if (options.maxDelta !== null) args.push('--max-delta', options.maxDelta);
  if (options.maxShare !== null) args.push('--max-share', options.maxShare);
  return args;
}

/** `git` arguments that add the throw-away checkout of `ref` at `path`, detached so no branch is touched. */
export function worktreeAddArgs(path, ref) {
  return ['worktree', 'add', '--detach', path, ref];
}

/** `git` arguments that remove it again, even with stray files in it. */
export function worktreeRemoveArgs(path) {
  return ['worktree', 'remove', '--force', path];
}

/**
 * Runs `work(checkoutPath, tempDir)` against a temporary detached checkout of `ref`, and removes it
 * afterwards whether `work` finished, threw, or the checkout was only half made.
 *
 * @param {object} deps
 * @param {(args: string[]) => Promise<unknown>} deps.git  runs git in the current repository
 * @param {() => Promise<{ dir: string, checkout: string }>} deps.makeTempDir
 *   creates an empty temp folder and names the (not yet existing) checkout path inside it
 * @param {(dir: string) => Promise<void>} deps.removeDir  deletes a folder tree
 * @param {string} ref
 * @param {(checkout: string, dir: string) => Promise<T>} work
 * @returns {Promise<T>}
 * @template T
 */
export async function withTemporaryCheckout(deps, ref, work) {
  const { dir, checkout } = await deps.makeTempDir();
  try {
    await deps.git(worktreeAddArgs(checkout, ref));
    return await work(checkout, dir);
  } finally {
    // Every step runs even if an earlier one throws; a failed `remove` (add never happened) is expected.
    try {
      await deps.git(worktreeRemoveArgs(checkout));
    } catch {
      /* not registered or already gone */
    }
    try {
      await deps.git(['worktree', 'prune']);
    } catch {
      /* nothing to prune */
    }
    await deps.removeDir(dir);
  }
}
