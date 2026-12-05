import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(fileURLToPath(new URL('../web/css/hud.css', import.meta.url)), 'utf8');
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
