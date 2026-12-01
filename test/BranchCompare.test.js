import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BASE,
  DEFAULT_LEVEL,
  compareArgs,
  parseCompareBranchArgs,
  shotsArgs,
  withTemporaryCheckout,
  worktreeAddArgs,
  worktreeRemoveArgs,
} from '../tools/art/branchCompare.mjs';

test('with no arguments the base is origin/main and the level is the default', () => {
  const options = parseCompareBranchArgs([]);
  assert.equal(options.base, DEFAULT_BASE);
  assert.equal(options.base, 'origin/main');
  assert.equal(options.level, DEFAULT_LEVEL);
  assert.equal(options.gpu, false);
  assert.equal(options.shots, null);
});

test('a positional ref and --level are read, in any order', () => {
  assert.deepEqual(
    [parseCompareBranchArgs(['--level', 'ch1', 'feat/x']).base, parseCompareBranchArgs(['feat/x', '--level', 'ch1']).level],
    ['feat/x', 'ch1'],
  );
});

test('bad command lines are rejected with a message', () => {
  assert.throws(() => parseCompareBranchArgs(['a', 'b']), /at most one base ref/);
  assert.throws(() => parseCompareBranchArgs(['--level', '../x']), /invalid level name/);
  assert.throws(() => parseCompareBranchArgs(['--level']), /argument missing|requires an argument|expects a value/i);
  assert.throws(() => parseCompareBranchArgs(['--nope']), /Unknown option/);
  assert.throws(() => parseCompareBranchArgs(['--', '--upload-pack=evil']), /invalid base ref/);
});

test('shots arguments point --root at the checkout and always ask for lossless png', () => {
  const options = parseCompareBranchArgs(['--level', 'ch1', '--shots', 'a,b', '--gpu']);
  assert.deepEqual(shotsArgs(options, '/tmp/base', '/tmp/out'), [
    '--level', 'ch1', '--root', '/tmp/base', '--out', '/tmp/out', '--format', 'png', '--shots', 'a,b', '--gpu',
  ]);
  assert.deepEqual(shotsArgs(parseCompareBranchArgs([]), 'r', 'o'), [
    '--level', DEFAULT_LEVEL, '--root', 'r', '--out', 'o', '--format', 'png',
  ]);
});

test('compare arguments carry the noise limits only when given', () => {
  assert.deepEqual(compareArgs(parseCompareBranchArgs([]), 'a', 'b'), ['a', 'b']);
  assert.deepEqual(compareArgs(parseCompareBranchArgs(['--max-delta', '8', '--max-share', '0.01']), 'a', 'b'), [
    'a', 'b', '--max-delta', '8', '--max-share', '0.01',
  ]);
});

test('worktree commands are detached add and forced remove', () => {
  assert.deepEqual(worktreeAddArgs('/p', 'origin/main'), ['worktree', 'add', '--detach', '/p', 'origin/main']);
  assert.deepEqual(worktreeRemoveArgs('/p'), ['worktree', 'remove', '--force', '/p']);
});

function fakeDeps({ failOn = null } = {}) {
  const log = [];
  return {
    log,
    git: async (args) => {
      log.push('git ' + args.slice(0, 2).join(' '));
      if (failOn && args.slice(0, 2).join(' ') === failOn) throw new Error('git ' + failOn + ' failed');
    },
    makeTempDir: async () => ({ dir: '/tmp/d', checkout: '/tmp/d/base' }),
    removeDir: async (dir) => {
      log.push('rm ' + dir);
    },
  };
}

test('the temporary checkout is added, used and removed, and the work result is returned', async () => {
  const deps = fakeDeps();
  const seen = [];
  const result = await withTemporaryCheckout(deps, 'origin/main', async (checkout, dir) => {
    seen.push(checkout, dir);
    return 7;
  });
  assert.equal(result, 7);
  assert.deepEqual(seen, ['/tmp/d/base', '/tmp/d']);
  assert.deepEqual(deps.log, ['git worktree add', 'git worktree remove', 'git worktree prune', 'rm /tmp/d']);
});

test('the checkout is still removed when the work throws', async () => {
  const deps = fakeDeps();
  await assert.rejects(
    withTemporaryCheckout(deps, 'origin/main', async () => {
      throw new Error('shots failed');
    }),
    /shots failed/,
  );
  assert.deepEqual(deps.log.slice(-3), ['git worktree remove', 'git worktree prune', 'rm /tmp/d']);
});

test('the folder is still deleted when git worktree add fails, and the add error is the one reported', async () => {
  const deps = fakeDeps({ failOn: 'worktree add' });
  let ran = false;
  await assert.rejects(
    withTemporaryCheckout(deps, 'nope', async () => {
      ran = true;
    }),
    /worktree add failed/,
  );
  assert.equal(ran, false);
  assert.equal(deps.log.at(-1), 'rm /tmp/d');
});

test('a failing git worktree remove does not stop the folder from being deleted', async () => {
  const deps = fakeDeps({ failOn: 'worktree remove' });
  await withTemporaryCheckout(deps, 'origin/main', async () => 1);
  assert.deepEqual(deps.log.slice(-2), ['git worktree prune', 'rm /tmp/d']);
});
