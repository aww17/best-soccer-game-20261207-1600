// The pitch's dimensions and rules constants, in a fixed top-down world space. The world is
// 1,280 x 800 units, the same 16:10 aspect as the canvas, so screenshots map 1:1.
// Everything else (players, ball, AI, rendering) reads these numbers, so the pitch markings,
// the pitch bounds used for physics and the visuals never drift apart.

export const WORLD_W = 1280;
export const WORLD_H = 800;

const MARGIN = 92;
export const PITCH = {
  left: MARGIN,
  top: 54,
  right: WORLD_W - MARGIN,
  bottom: WORLD_H - 54,
};
PITCH.width = PITCH.right - PITCH.left;
PITCH.height = PITCH.bottom - PITCH.top;
export const PITCH_W = PITCH.width;
export const PITCH_H = PITCH.height;
export const CX = WORLD_W / 2;
export const CY = WORLD_H / 2;

export const GOAL = {
  width: 150,
  depth: 34,
  half: 75,
};

export const PENALTY = {
  depth: 138,
  halfHeight: 200,
};

export const CIRCLE_R = 88;
export const CORNER_R = 16;
export const CENTRE_SPOT = 5;

export const MATCH_SECONDS = 180;
export const GOLDEN_GOAL_CAP = 3;
export const GOAL_PAUSE = 3.4;

export const PLAYER = {
  radius: 12,
  runSpeed: 196,
  sprintSpeed: 284,
  staminaDrain: 27,
  staminaRecovered: 20,
  staminaRecoverDelay: 0.7,
  turnRate: 12,
  controlRadius: 17,
};

export const BALL = {
  radius: 8,
  friction: 0.62,
  bounce: 0.62,
  maxSpeed: 900,
  shotSpeed: 690,
  passSpeed: 540,
  liftGravity: 900,
};

export const FORMATION = {
  keeperX: 26,
  backX: 196,
  midX: 350,
  forwardX: 500,
  spread: 210,
};

export const TEAMS = {
  falcons: {
    id: 'falcons',
    name: 'Desert Falcons',
    short: 'FAL',
    dir: 1,
    attack: 1,
    kit: { shirt: '#f4b32a', trim: '#8a4b09', shorts: '#3a2410', socks: '#f4b32a', outline: '#5a3306' },
    accent: '#ffd164',
    skin: ['#e8b98c', '#c88a5a', '#f0c9a0', '#a9683f'],
  },
  strikers: {
    id: 'strikers',
    name: 'Nile Strikers',
    short: 'NIL',
    dir: -1,
    attack: -1,
    kit: { shirt: '#1b8f96', trim: '#0a454c', shorts: '#0b3b42', socks: '#1b8f96', outline: '#063236' },
    accent: '#5fe0d6',
    skin: ['#d9a271', '#b97a4c', '#e8c296', '#8f5330'],
  },
};

export const CONTROLLED_INDEX = 7;
export const SQUAD_SIZE = 8;
