// Keyboard and mouse input, read once per frame. Movement keys give a direction;
// action keys are consumed once (takeActions) so a single press builds once.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_ATTACK = 8;
export const ACTION_EAT = 16;
export const ACTION_BUILD_MENU = 32;
export const ACTION_BUILD_1 = 64;
export const ACTION_BUILD_2 = 128;
export const ACTION_BUILD_3 = 256;

const KEY_ACTIONS = {
  Space: ACTION_CONFIRM | ACTION_ATTACK,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyE: ACTION_GATHER,
  KeyF: ACTION_EAT,
  KeyB: ACTION_BUILD_MENU,
  Digit1: ACTION_BUILD_1,
  Digit2: ACTION_BUILD_2,
  Digit3: ACTION_BUILD_3,
  Numpad1: ACTION_BUILD_1,
  Numpad2: ACTION_BUILD_2,
  Numpad3: ACTION_BUILD_3,
};

const KEY_DIRS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let mouse = { x: 0, y: 0, down: false, clicked: false };

  function onKeyDown(event) {
    if (event.code in KEY_ACTIONS || event.code in KEY_DIRS) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code in KEY_ACTIONS) queued |= KEY_ACTIONS[event.code];
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }
  function onMouseDown(event) {
    onMouseMove(event);
    mouse.down = true;
    mouse.clicked = true;
    queued |= ACTION_ATTACK;
  }
  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const d = KEY_DIRS[code];
        if (d) {
          x += d[0];
          y += d[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    gatherHeld() {
      return held.has('KeyE');
    },
    mouse() {
      return mouse;
    },
    takeActions() {
      const actions = queued;
      queued = 0;
      mouse.clicked = false;
      return actions;
    },
  };
}
