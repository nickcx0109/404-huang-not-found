import test from 'node:test';
import assert from 'node:assert/strict';
import { StyleGate } from '../web/js/ui/hud/StyleGate.js';

function fakeLink({ sheet = null } = {}) {
  const listeners = new Map();
  return {
    sheet,
    addEventListener(type, listener) { listeners.set(type, listener); },
    fire(type) { listeners.get(type)?.(); },
  };
}
const layer = () => ({ style: { visibility: '' } });

test('StyleGate hides the layer until every sheet has loaded', () => {
  const hud = layer();
  const sheets = [fakeLink(), fakeLink()];
  const gate = new StyleGate(hud, sheets);
  assert.equal(hud.style.visibility, 'hidden');
  sheets[0].fire('load');
  assert.equal(hud.style.visibility, 'hidden');
  assert.equal(gate.open, false);
  sheets[1].fire('load');
  assert.equal(hud.style.visibility, '');
  assert.equal(gate.open, true);
});

test('StyleGate opens when a sheet fails, so the HUD is never lost', () => {
  const hud = layer();
  const sheets = [fakeLink(), fakeLink()];
  new StyleGate(hud, sheets);
  sheets[0].fire('error');
  sheets[1].fire('load');
  assert.equal(hud.style.visibility, '');
});

test('StyleGate leaves the layer alone when the sheets are already there', () => {
  const hud = layer();
  const gate = new StyleGate(hud, [fakeLink({ sheet: {} })]);
  assert.equal(gate.open, true);
  assert.equal(hud.style.visibility, '');
});

test('StyleGate does not count one sheet twice', () => {
  const hud = layer();
  const sheets = [fakeLink(), fakeLink()];
  new StyleGate(hud, sheets);
  sheets[0].fire('load');
  sheets[0].fire('error');
  assert.equal(hud.style.visibility, 'hidden');
});
