// Standard Gamepad API indices are independent of the controller's transport.
const dpad = ['up', 'down', 'left', 'right'];
function down(pad, index) {
  const button = pad.buttons[index];
  return button?.pressed || button?.value > 0.5;
}

function stickDirection(axes, previous) {
  const [x = 0, y = 0] = axes;
  const horizontal = x < 0 ? 'left' : 'right';
  const vertical = y < 0 ? 'up' : 'down';
  const ax = Math.abs(x), ay = Math.abs(y);
  // Keep a committed direction through small drift or a near-diagonal wobble.
  const threshold = previous ? 0.35 : 0.55;
  if (Math.max(ax, ay) < threshold) return null;
  if (previous === horizontal && ax >= threshold && ay < ax + 0.12) return horizontal;
  if (previous === vertical && ay >= threshold && ax < ay + 0.12) return vertical;
  return ax > ay ? horizontal : vertical;
}

function sample(pad, previous) {
  let mask = 0;
  for (let i = 0; i < dpad.length; i++) {
    if (down(pad, 12 + i)) mask |= 1 << i;
  }
  const newlyPressed = mask & ~(previous?.mask || 0);
  const held = previous?.digital;
  const digital = dpad.find((_, i) => newlyPressed & (1 << i))
    || (held && (mask & (1 << dpad.indexOf(held))) ? held : null)
    || dpad.find((_, i) => mask & (1 << i));
  const stick = stickDirection(pad.axes, previous?.stick);
  const face = [0, 1, 2, 3].reduce((bits, index) => down(pad, index) ? bits | (1 << index) : bits, 0);
  return {mask, digital, stick, direction: digital || stick, menu: down(pad, 9), face};
}

// Poll before the simulation ticks. A held direction generates one buffered
// turn, so releasing the stick or switching to the keyboard never stops a run.
export function controllerInput({steer, menu, face, disconnected, status}) {
  const previous = new Map();
  let active = null, disabled = false, baseline = false;
  function remove(index) {
    previous.delete(index);
    if (active === index) { active = null; disconnected(); }
  }
  window.addEventListener('gamepaddisconnected', event => remove(event.gamepad.index));
  document.addEventListener('visibilitychange', () => { baseline = true; });

  return function poll() {
    if (disabled || document.hidden) return;
    let pads;
    try { pads = navigator.getGamepads?.(); } catch { /* Embedding policy can block gamepads. */ }
    if (!pads) {
      disabled = true;
      status('Controller input is unavailable in this browser.');
      return;
    }
    for (const index of previous.keys()) {
      if (!pads[index]?.connected) remove(index);
    }
    let connected = false;
    for (const pad of pads) {
      if (!pad?.connected) continue;
      connected = true;
      const old = previous.get(pad.index);
      const next = sample(pad, old);
      previous.set(pad.index, next);
      if (baseline) continue;
      if (next.menu && !old?.menu) { active = pad.index; menu(); }
      else {
        const pressed = next.face & ~(old?.face || 0);
        const button = [0, 1, 2, 3].find(index => pressed & (1 << index));
        if (button !== undefined) { active = pad.index; face(button); }
      }
      if (next.direction && next.direction !== old?.direction) {
        active = pad.index;
        steer(next.direction);
      }
    }
    baseline = false;
    status(connected ? 'Controller connected' : 'Pair a controller in your device’s Bluetooth settings, then press a controller button here.');
  };
}

