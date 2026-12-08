// Keyboard and mouse: WASD/arrows move, the mouse aims, J or left-click passes, K or right-click
// shoots, Shift sprints, Tab/Q switches the controlled player, Space is hold-to-charge free kick,
// P/Escape pauses and R restarts. This file only records intent into a small snapshot that main.js
// reads each fixed step; it knows nothing about the game's rules.
import { clamp } from './math.js';

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    ax: 0,
    ay: 0,
    aimX: 640,
    aimY: 400,
    hasAim: false,
    sprint: false,
    pass: false,
    shoot: false,
    switch: false,
    pause: false,
    restart: false,
    confirm: false,
    charge: false,
    chargeReleased: false,
    clicked: false,
  };

  const MOVE = {
    KeyW: [0, -1], ArrowUp: [0, -1],
    KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0],
    KeyD: [1, 0], ArrowRight: [1, 0],
  };

  function updateMove() {
    let x = 0;
    let y = 0;
    for (const [code, [mx, my]] of Object.entries(MOVE)) {
      if (keys.has(code)) {
        x += mx;
        y += my;
      }
    }
    if (x !== 0 || y !== 0) {
      const m = Math.hypot(x, y);
      x /= m;
      y /= m;
    }
    state.ax = x;
    state.ay = y;
  }

  function setPointer(event) {
    const rect = canvas.getBoundingClientRect();
    state.aimX = clamp(((event.clientX - rect.left) / rect.width) * 1280, 0, 1280);
    state.aimY = clamp(((event.clientY - rect.top) / rect.height) * 800, 0, 800);
    state.hasAim = true;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      keys.add(event.code);
      updateMove();
      return;
    }
    keys.add(event.code);
    updateMove();
    if (event.code === 'KeyJ') state.pass = true;
    if (event.code === 'KeyK') state.shoot = true;
    if (event.code === 'Tab' || event.code === 'KeyQ') {
      state.switch = true;
      event.preventDefault();
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') state.sprint = true;
    if (event.code === 'Space') {
      state.charge = true;
      state.confirm = true;
      event.preventDefault();
    }
    if (event.code === 'KeyP' || event.code === 'Escape') state.pause = true;
    if (event.code === 'KeyR') state.restart = true;
    if (event.code === 'Enter') state.confirm = true;
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    updateMove();
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') state.sprint = false;
    if (event.code === 'Space') {
      state.charge = false;
      state.chargeReleased = true;
    }
  });

  canvas.addEventListener('mousemove', setPointer);
  canvas.addEventListener('mousedown', (event) => {
    setPointer(event);
    if (event.button === 0) state.pass = true;
    if (event.button === 2) state.shoot = true;
    state.confirm = true;
    state.clicked = true;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('blur', () => {
    keys.clear();
    updateMove();
    state.sprint = false;
  });

  /** Read and clear the per-step action flags; movement, aim and sprint are level-triggered. */
  function snapshot() {
    const snap = {
      ax: state.ax,
      ay: state.ay,
      aimX: state.aimX,
      aimY: state.aimY,
      hasAim: state.hasAim,
      sprint: state.sprint,
      pass: state.pass,
      shoot: state.shoot,
      switch: state.switch,
      pause: state.pause,
      restart: state.restart,
      confirm: state.confirm,
      charge: state.charge,
      chargeReleased: state.chargeReleased,
      clicked: state.clicked,
    };
    state.pass = false;
    state.shoot = false;
    state.switch = false;
    state.pause = false;
    state.restart = false;
    state.confirm = false;
    state.chargeReleased = false;
    state.clicked = false;
    return snap;
  }

  return { snapshot };
}
