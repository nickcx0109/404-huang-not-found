class ToggleAimInput {
  press(aim) {
    if (aim.active) aim.cancel();
    else aim.raise();
  }

  release() {}
}

class HoldAimInput {
  press(aim) { aim.raise(); }
  release(aim) { aim.cancel(); }
}

const toggle = new ToggleAimInput();
const modes = new Map([['toggle', toggle], ['hold', new HoldAimInput()]]);

export const aimInput = mode => modes.get(mode) ?? toggle;
