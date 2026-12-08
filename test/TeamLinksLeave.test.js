import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamLinks } from '../web/js/net/TeamLinks.js';

test('left: the page link without the team code, everything else kept', () => {
  assert.equal(TeamLinks.left('http://h/web/index.html?play=1&debug=1&level=ch3_2f&join=AB2C#x'),
    'http://h/web/index.html?play=1&debug=1&level=ch3_2f#x');
  assert.equal(TeamLinks.left('http://h/web/index.html?play=1&level=ch1'), 'http://h/web/index.html?play=1&level=ch1');
  assert.equal(TeamLinks.left('not a url'), null);
});
