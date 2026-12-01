#!/usr/bin/env node
// Shoots a level on another branch and on the checkout you are standing in, then compares the two.
//
//   node tools/art/compare-branch.mjs --level ch1                 # origin/main vs this checkout
//   node tools/art/compare-branch.mjs origin/some-branch --level ch2 --shots gate_view,overview
//
// Steps: `git worktree add --detach` puts the base ref in a temporary folder, shots.mjs --root takes
// the same bookmarks from that folder and from the current checkout (playwright always comes from
// this tool's own node_modules, so the temporary folder needs no npm install), and compare.mjs
// prints the same / noise / DIFF / MISSING lines. The temporary worktree is removed afterwards,
// also when a step fails or you press Ctrl+C. Exit code: compare.mjs's (1 = something differs),
// 2 for a failure before the comparison.
//
// Uncommitted changes in the current checkout are part of the "after" shots; the base side is
// always the committed ref. Options: see tools/art/README.md.

import { execFile, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { USAGE, compareArgs, parseCompareBranchArgs, shotsArgs, withTemporaryCheckout } from './branchCompare.mjs';

const TOOLS = dirname(fileURLToPath(import.meta.url));
const execFileAsync = promisify(execFile);

function fail(message) {
  console.error('compare-branch: ' + message);
  process.exit(2);
}

async function git(cwd, args) {
  const { stdout } = await execFileAsync('git', args, { cwd, encoding: 'utf8' });
  return stdout.trim();
}

/** Runs one of the sibling tools on our terminal; resolves with its exit code. */
function runTool(script, args) {
  return new Promise((resolveCode, reject) => {
    const child = spawn(process.execPath, [join(TOOLS, script), ...args], { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => resolveCode(code ?? 1));
  });
}

async function shoot(label, options, root, out) {
  console.log('--- shooting ' + label + ' (' + root + ')');
  const code = await runTool('shots.mjs', shotsArgs(options, root, out));
  if (code !== 0) throw new Error('shots.mjs failed for ' + label + ' (exit ' + code + ')');
}

async function main() {
  let options;
  try {
    options = parseCompareBranchArgs(process.argv.slice(2));
  } catch (err) {
    fail(err.message + '\n' + USAGE);
  }

  let current;
  let baseSha;
  try {
    current = resolve(await git(process.cwd(), ['rev-parse', '--show-toplevel']));
    baseSha = await git(current, ['rev-parse', '--short', '--verify', options.base + '^{commit}']);
  } catch {
    fail('"' + options.base + '" is not a commit here (or this is not a git checkout). Try: git fetch origin');
  }
  console.log('base ' + options.base + ' (' + baseSha + ') vs ' + current);

  let tempDir = null;
  const removeOnSignal = async () => {
    // The finally block in withTemporaryCheckout does not run when Ctrl+C ends the process, so do it here.
    if (tempDir) {
      try {
        await git(current, ['worktree', 'remove', '--force', join(tempDir, 'base')]);
      } catch {
        /* already gone */
      }
      await rm(tempDir, { recursive: true, force: true });
    }
    process.exit(130);
  };
  process.on('SIGINT', removeOnSignal);
  process.on('SIGTERM', removeOnSignal);

  const deps = {
    git: (args) => git(current, args),
    makeTempDir: async () => {
      tempDir = await mkdtemp(join(tmpdir(), 'aoop-compare-'));
      return { dir: tempDir, checkout: join(tempDir, 'base') };
    },
    removeDir: (dir) => rm(dir, { recursive: true, force: true }),
  };

  let exitCode = 2;
  try {
    exitCode = await withTemporaryCheckout(deps, options.base, async (checkout, dir) => {
      const before = join(dir, 'before');
      const after = join(dir, 'after');
      await shoot(options.base, options, checkout, before);
      await shoot('current checkout', options, current, after);
      console.log('--- compare (before = ' + options.base + ', after = current checkout)');
      return runTool('compare.mjs', compareArgs(options, before, after));
    });
  } catch (err) {
    console.error('compare-branch: ' + err.message);
  }
  tempDir = null;
  process.exit(exitCode);
}

await main();
