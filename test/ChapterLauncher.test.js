import test from 'node:test';
import assert from 'node:assert/strict';
import { ChapterOpenings } from '../web/js/level/ChapterOpenings.js';
import { ChapterLauncher } from '../web/js/level/ChapterLauncher.js';

test('ChapterOpenings offers a cutscene only when the page and the script are both there', async () => {
  const chapters = [{ id: 'ch1', opening: 'opening' }, { id: 'ch2', opening: 'missing' }, { id: 'ch3', opening: null }];
  const asked = [];
  const server = files => async url => {
    asked.push(url);
    return { ok: files.some(name => url.endsWith(name)) };
  };
  const base = 'http://game.test/web/';
  const openings = new ChapterOpenings({ base, fetch: server(['cutscene.html', 'assets/cutscenes/opening.json']) });
  assert.equal(openings.urlFor(chapters[0]), null, 'nothing is offered before the server answered');
  await openings.probe(chapters);
  assert.equal(openings.urlFor(chapters[0]), 'http://game.test/web/cutscene.html?name=opening');
  assert.equal(openings.urlFor(chapters[0], 'index.html?level=ch1&play=1&quality=low'),
    'http://game.test/web/cutscene.html?name=opening&next=index.html%3Flevel%3Dch1%26play%3D1%26quality%3Dlow',
    'the cutscene page is told where to go afterwards');
  assert.equal(openings.urlFor(chapters[1]), null, 'a script that is not there');
  assert.equal(openings.urlFor(chapters[2]), null, 'a chapter without an opening');
  assert.ok(asked.every(url => !url.includes('null')), 'chapters without an opening are not asked about');

  const noPage = new ChapterOpenings({ base, fetch: server(['assets/cutscenes/opening.json']) });
  await noPage.probe(chapters);
  assert.equal(noPage.has(chapters[0]), false, 'no cutscene page: nothing can be played');

  let calls = 0;
  const quiet = new ChapterOpenings({ base, fetch: async () => { calls++; return { ok: true }; } });
  await quiet.probe([{ id: 'ch2', opening: null }]);
  assert.equal(calls, 0, 'nothing named, nothing fetched');

  const offline = new ChapterOpenings({ base, fetch: async () => { throw new Error('offline'); } });
  await offline.probe(chapters);
  assert.equal(offline.has(chapters[0]), false, 'a failed request means no cutscene, not an error');
});

test('ChapterLauncher starts at once, loads the level, or plays the opening first', () => {
  const chapters = { ch1: { id: 'ch1', level: 'ch1', opening: 'opening' }, ch2: { id: 'ch2', level: 'ch2', opening: null } };
  const setup = ({ currentLevel = 'ch2', available = [], remembers = true, search = '?level=ch2&play=1&server=ws://h:1&from=x&spawn=2&intro=1' } = {}) => {
    const log = { started: 0, navigated: [], issued: [] };
    const launcher = new ChapterLauncher({
      currentLevel,
      tickets: { issue: level => { log.issued.push(level); return remembers; } },
      openings: { urlFor: (chapter, next) => {
        log.next = next;
        return available.includes(chapter.id) ? 'http://game.test/web/cutscene.html?name=' + chapter.opening : null;
      } },
      navigate: url => log.navigated.push(url),
      search: () => search,
    });
    return { launcher, log, start: () => { log.started++; } };
  };

  const here = setup();
  assert.equal(here.launcher.launch(chapters.ch2, here.start), 'started');
  assert.deepEqual([here.log.started, here.log.navigated, here.log.issued], [1, [], []], 'the loaded chapter starts without a page load');

  const other = setup();
  assert.equal(other.launcher.launch(chapters.ch1, other.start), 'level');
  assert.equal(other.log.started, 0);
  assert.deepEqual(other.log.issued, ['ch1']);
  assert.deepEqual(other.log.navigated, ['?level=ch1&play=1&server=ws%3A%2F%2Fh%3A1'], 'lasting options stay, per-visit ones go');

  const withOpening = setup({ currentLevel: 'ch1', available: ['ch1'] });
  assert.equal(withOpening.launcher.launch(chapters.ch1, withOpening.start), 'opening');
  assert.equal(withOpening.log.started, 0, 'the cutscene comes first even when the level is already loaded');
  assert.deepEqual(withOpening.log.issued, ['ch1']);
  assert.deepEqual(withOpening.log.navigated, ['http://game.test/web/cutscene.html?name=opening']);
  assert.equal(withOpening.log.next, 'index.html?level=ch1&play=1&server=ws%3A%2F%2Fh%3A1', 'the way back keeps the lasting options');

  // Storage is blocked: a cutscene would end on the menu and round again, so it is left out.
  const forgetful = setup({ currentLevel: 'ch1', available: ['ch1'], remembers: false });
  assert.equal(forgetful.launcher.launch(chapters.ch1, forgetful.start), 'started');
  assert.deepEqual([forgetful.log.started, forgetful.log.navigated], [1, []]);
  const forgetfulElsewhere = setup({ currentLevel: 'ch2', available: ['ch1'], remembers: false });
  assert.equal(forgetfulElsewhere.launcher.launch(chapters.ch1, forgetfulElsewhere.start), 'level');
  assert.deepEqual(forgetfulElsewhere.log.navigated, ['?level=ch1&play=1&server=ws%3A%2F%2Fh%3A1'], 'the level is loaded without the cutscene');

  const floor = setup({ currentLevel: 'ch3_2f' });
  assert.equal(floor.launcher.launch({ id: 'ch3', level: 'ch3', opening: null }, floor.start), 'level', 'choosing a chapter goes to its first level');
  assert.equal(ChapterLauncher.levelSearch('', 'ch1'), '?level=ch1&play=1');
  assert.equal(ChapterLauncher.levelSearch('?play=1&quality=low&join=AB2C', 'ch3'), '?play=1&quality=low&level=ch3');
});

test('ChapterLauncher.enter goes straight to the level of the chapter with a ticket, no cutscene page', () => {
  const log = { issued: [], navigated: [] };
  const launcher = new ChapterLauncher({
    currentLevel: 'ch1',
    tickets: { issue: level => { log.issued.push(level); return true; } },
    openings: { urlFor: () => { throw new Error('the cutscene already played'); } },
    navigate: url => log.navigated.push(url),
    search: () => '?level=ch1&play=1&debug=1&from=x&intro=0&quality=low',
  });
  assert.equal(launcher.enter({ id: 'ch2', level: 'ch2', opening: 'chapter2' }), 'level');
  assert.deepEqual(log.issued, ['ch2']);
  assert.deepEqual(log.navigated, ['?level=ch2&play=1&debug=1&quality=low'], 'lasting options stay, per-visit ones go');
});

test('ChapterLauncher.launch is a new game: it forgets the barricades an earlier run cleared; enter does not', () => {
  const log = [];
  const launcher = new ChapterLauncher({
    currentLevel: 'ch3_2f',
    tickets: { issue: () => true },
    openings: { urlFor: () => null },
    navigate: url => log.push('navigate ' + url),
    search: () => '?level=ch3_2f&play=1',
    forget: () => log.push('forget'),
  });
  // 「回到主畫面」 on the second floor, then 「單人模式」: the story starts again, so chapter 3's barricade must stand
  // again when the player gets there (it only opens once the fuel is delivered, G105).
  launcher.launch({ id: 'ch1', level: 'ch1', opening: null }, () => log.push('start'));
  assert.deepEqual(log, ['forget', 'navigate ?level=ch1&play=1']);
  log.length = 0;
  launcher.enter({ id: 'ch3', level: 'ch3', opening: null });
  assert.deepEqual(log, ['navigate ?level=ch3&play=1'], 'winning a chapter carries on the same run');
  assert.doesNotThrow(() => new ChapterLauncher({ currentLevel: 'ch1', tickets: { issue: () => true },
    openings: { urlFor: () => null }, navigate: () => {} }).launch({ id: 'ch1', level: 'ch1' }, () => {}), 'forget is optional');
});
