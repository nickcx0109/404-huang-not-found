import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A Windows checkout has CRLF; the patterns below match multi-line selector lists with a plain newline.
const css = readFileSync(fileURLToPath(new URL('../web/css/hud.css', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
/** The declarations of the first rule whose selector is exactly `selector`. */
const rule = selector => new RegExp('(?:^|\\n)' + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([^}]*)\\}').exec(css)?.[1] ?? '';

test('the combat HUD keeps to its corners: countdown on top, health and team bottom left, weapon and ammo bottom right', () => {
  assert.match(rule('.hud-objective'), /top: 1\.5em/);
  assert.match(rule('.hud-health'), /left: 2\.8em/);
  assert.doesNotMatch(rule('.hud-health'), /right:/);
  assert.match(rule('.hud-team'), /left: 2\.8em/);
  const teamBottom = parseFloat(/bottom: ([\d.]+)em/.exec(rule('.hud-team'))[1]);
  const healthBottom = parseFloat(/bottom: ([\d.]+)em/.exec(rule('.hud-health'))[1]);
  assert.ok(teamBottom > healthBottom + 4, 'teammates stand above your own health');
  assert.match(rule('.hud-ammo'), /right: 2\.8em/);
  assert.equal(parseFloat(/bottom: ([\d.]+)em/.exec(rule('.hud-ammo'))[1]), healthBottom, 'on the same bottom line as the health');
  assert.match(css, /\.hud:has\(> \.hud-objective:not\(\[hidden\]\)\) > \.hud-status \{ top: [\d.]+em; \}/, 'the status line makes room for the countdown');
  assert.match(css, /\.hud:has\(> \.hud-objective-bar:not\(\[hidden\]\)\) > \.hud-status \{ top: [\d.]+em; \}/, 'and for the progress bar');
});

test('the boss bar sits top centre and never on the status line, the countdown or the tally', () => {
  assert.match(rule('.hud-boss'), /top: 1\.5em/);
  assert.match(rule('.hud-boss'), /left: 0;[\s\S]*right: 0;/, 'centred across the screen');
  assert.match(css, /\.hud:has\(> \.hud-boss:not\(\[hidden\]\)\) > \.hud-status \{ top: [\d.]+em; \}/, 'alone: the status line moves under it');
  const below = /\.hud:has\(> \.hud-objective:not\(\[hidden\]\)\) > \.hud-boss,\n\.hud:has\(> \.hud-tally:not\(\[hidden\]\)\) > \.hud-boss \{ top: ([\d.]+)em; \}/.exec(css);
  assert.ok(below, 'with a countdown or a tally the bar moves down');
  assert.ok(parseFloat(below[1]) >= 6.3, 'under the countdown and the tally');
  const both = /\.hud:has\(> \.hud-boss:not\(\[hidden\]\)\):has\(> \.hud-objective:not\(\[hidden\]\)\) > \.hud-status,\n\.hud:has\(> \.hud-boss:not\(\[hidden\]\)\):has\(> \.hud-tally:not\(\[hidden\]\)\) > \.hud-status \{ top: ([\d.]+)em; \}/.exec(css);
  assert.ok(both, 'with both, the status line goes under the bar');
  assert.ok(parseFloat(both[1]) > parseFloat(below[1]) + 2.5, 'leaves room for the name and the bar');
  assert.match(rule('.hud-boss__fill'), /transform-origin: left center/, 'the fill grows from the left');
  assert.doesNotMatch(rule('.hud-boss__fill'), /transition: (?!transform)/, 'only transform is animated');
  assert.match(css, /prefers-reduced-motion[\s\S]*\.hud-boss__fill \{\s*transition: none;/, 'and not at all without motion');
});

test('the pinned-teammate alert sits upper middle under the event card, clear of the top bars and the health corner', () => {
  const alert = rule('.hud-pinned-alert');
  assert.match(alert, /left: 0;[\s\S]*right: 0;/, 'centred across the screen');
  assert.match(alert, /text-align: center/);
  const card = parseFloat(/top: ([\d.]+)%/.exec(rule('.hud-card'))[1]);
  const top = parseFloat(/top: ([\d.]+)%/.exec(alert)[1]);
  assert.ok(top > card + 10, 'under the event card text, which starts at 17% and is 3.4em tall');
  assert.ok(top < 40, 'above the crosshair');
  assert.doesNotMatch(alert, /bottom:/, 'it does not enter the bottom left corner');
  assert.match(css, /\.hud-pinned-alert\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.hud-pinned-alert__line\[hidden\] \{ display: none; \}/);
});
