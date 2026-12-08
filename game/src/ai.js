// The AI: off-ball teammates make runs into space and hold shape, opponents press the carrier and
// shut down passing lanes, keepers come off their line, and whoever has the ball decides to dribble,
// pass to a better-placed runner, or shoot within range. Every player's decision returns a steer
// (a unit direction, a sprint flag and an optional facing), which main.js applies through
// players.js; the AI never moves a player itself, so the same movement code drives human and AI.
import { PITCH, TEAMS } from './config.js';
import { dist } from './math.js';
import {
  ROLE_DEFENDER,
  ROLE_FORWARD,
  ROLE_KEEPER,
  ROLE_MIDFIELDER,
  nearestTo,
} from './players.js';

const ATTACK_GOAL_X = { falcons: PITCH.right, strikers: PITCH.left };

function ownGoalX(teamId) {
  return ATTACK_GOAL_X[teamId] === PITCH.right ? PITCH.left : PITCH.right;
}

function inFrontOfBall(teamId, x, ballX) {
  return teamId === 'falcons' ? x > ballX : x < ballX;
}

/** A rough "danger" of a position for the defending team, used to hold the shape. */
function formationSpot(player, ball) {
  const team = TEAMS[player.team];
  const ballBias = ball.y < PITCH.top + PITCH.height / 2 ? -1 : 1;
  switch (player.role) {
    case ROLE_KEEPER:
      return keeperSpot(player, ball);
    case ROLE_DEFENDER: {
      const lean = inFrontOfBall(player.team, player.home.x, ball.x) ? 0.1 : 0.32;
      const x = player.home.x + (ball.x - player.home.x) * lean;
      const y = player.home.y + (ball.y - player.home.y) * 0.22;
      return { x, y };
    }
    case ROLE_MIDFIELDER: {
      const x = player.home.x + (ball.x - player.home.x) * 0.4;
      const y = player.home.y + (ball.y - player.home.y) * 0.3;
      return { x, y };
    }
    default: {
      const shift = team.attack === 1 ? 60 : -60;
      const x = player.home.x + shift + (ball.x - player.home.x) * 0.28;
      const y = player.home.y + (ball.y - player.home.y) * 0.34;
      return { x, y };
    }
  }
}

function keeperSpot(player, ball) {
  const goalX = ownGoalX(player.team);
  const onLine = goalX < PITCH.left + 1 ? PITCH.left + 26 : PITCH.right - 26;
  const chase = Math.abs(ball.x - onLine) < PITCH.width * 0.42;
  const targetX = chase ? onLine + (ball.x < onLine ? -6 : 6) : onLine;
  const targetY = PITCH.top + PITCH.height / 2 + (ball.y - (PITCH.top + PITCH.height / 2)) * (chase ? 0.55 : 0.32);
  return { x: targetX, y: Math.max(PITCH.top + 26, Math.min(PITCH.bottom - 26, targetY)) };
}

/**
 * Decide what the player with the ball should do. Returns either a dribble steer or a pass/shot
 * action (never both). `human` is the controlled player and is skipped: the input layer decides
 * for them.
 */
export function controlBall(match, player) {
  const { ball } = match;
  const team = TEAMS[player.team];
  const goalX = ATTACK_GOAL_X[player.team];
  const goalY = PITCH.top + PITCH.height / 2;
  const toGoal = dist(player.x, player.y, goalX, goalY);
  const pressed = nearestTo(match.players, opposing(player.team), player.x, player.y);

  if (toGoal < 250 && ball.z < 8) {
    const blocked = shotBlocked(match, player, goalX, goalY);
    if (!blocked || toGoal < 150) {
      return { action: 'shoot', dx: goalX - player.x, dy: goalY - player.y };
    }
  }

  const mate = bestPass(match, player);
  const pressureDist = pressed ? dist(player.x, player.y, pressed.x, pressed.y) : 999;
  if (mate !== null && (pressureDist < 70 || mate.score > 1.4) && match.rand() < 0.45) {
    return { action: 'pass', targetId: mate.player.id };
  }

  // Dribble toward the goal, curving away from the nearest opponent.
  let dx = goalX - player.x;
  let dy = goalY - player.y;
  if (pressed && dist(player.x, player.y, pressed.x, pressed.y) < 90) {
    dx += (player.x - pressed.x) * 1.2;
    dy += (player.y - pressed.y) * 1.2;
  }
  return { action: 'dribble', dx, dy, sprint: pressureDist < 120 };
}

function opposing(teamId) {
  return teamId === 'falcons' ? 'strikers' : 'falcons';
}

/** Whether an opponent stands in the shooting lane to goal, giving them a chance to block it. */
function shotBlocked(match, player, goalX, goalY) {
  const dx = goalX - player.x;
  const dy = goalY - player.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  for (const o of match.players) {
    if (o.team === player.team) continue;
    const rel = (o.x - player.x) * ux + (o.y - player.y) * uy;
    if (rel < 18 || rel > d - 6) continue;
    const perp = Math.abs((o.x - player.x) * -uy + (o.y - player.y) * ux);
    if (perp < 18) return true;
  }
  return false;
}

/** Score candidate teammates as pass targets: open, forward, and not too far. */
function bestPass(match, player) {
  const ball = match.ball;
  let best = null;
  for (const mate of match.players) {
    if (mate.team !== player.team || mate.id === player.id || mate.role === ROLE_KEEPER) continue;
    const d = dist(player.x, player.y, mate.x, mate.y);
    if (d < 60 || d > 420) continue;
    const forward = TEAMS[player.team].attack * (mate.x - player.x);
    const lane = passLaneClear(match, player.x, player.y, mate.x, mate.y);
    if (!lane) continue;
    const openness = nearestTo(match.players, opposing(player.team), mate.x, mate.y);
    const openDist = openness ? dist(mate.x, mate.y, openness.x, openness.y) : 999;
    const score = forward / 140 + openDist / 90 + (mate.role === ROLE_FORWARD ? 0.4 : 0) - d / 400;
    if (best === null || score > best.score) best = { player: mate, score };
  }
  return best;
}

function passLaneClear(match, x0, y0, x1, y1) {
  const team = match.players.find((p) => p.x === x0)?.team;
  for (const o of match.players) {
    if (o.team === team) continue;
    const t = clampToSeg(x0, y0, x1, y1, o.x, o.y);
    if (t > 0.1 && t < 0.9 && dist(o.x, o.y, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) < 26) return false;
  }
  return true;
}

function clampToSeg(x0, y0, x1, y1, px, py) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy || 1;
  return Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l2));
}

/** The AI decision for one player, off the ball: press the carrier or hold shape and make a run. */
export function decideOffBall(match, player, ballOwner) {
  const { ball } = match;
  if (player.role === ROLE_KEEPER) {
    return { action: 'goalkeep', ...keeperSpot(player, ball) };
  }

  const sameTeamOwner = ballOwner !== null && ballOwner.team === player.team;
  const opponentOwner = ballOwner !== null && ballOwner.team !== player.team;

  if (sameTeamOwner && ballOwner.id === player.id) return null;

  if (opponentOwner) {
    const d = dist(player.x, player.y, ballOwner.x, ballOwner.y);
    const isClosest = nearestTo(match.players, player.team, ballOwner.x, ballOwner.y)?.id === player.id;
    if (isClosest && d < 320) {
      // Press the carrier, screening the goal side.
      const goalX = ownGoalX(player.team);
      const tx = ballOwner.x + (goalX > ballOwner.x ? -16 : 16);
      const ty = ballOwner.y + (ballOwner.y < PITCH.top + PITCH.height / 2 ? 10 : -10);
      return { action: 'press', x: tx, y: ty, sprint: d > 120 || player.stamina > 50 };
    }
    if (isClosest && d < 470) {
      const lead = 22;
      return { action: 'press', x: ball.x + ball.vx * 0.12, y: ball.y + ball.vy * 0.12, sprint: player.stamina > 40 };
    }
    const spot = formationSpot(player, ball);
    return { action: 'hold', ...spot, sprint: false };
  }

  // Loose ball: the nearest player chases, everyone else holds shape and drifts forward.
  const closest = nearestTo(match.players, player.team, ball.x, ball.y)?.id === player.id;
  if (closest) {
    const lead = 16;
    return { action: 'chase', x: ball.x + ball.vx * 0.1, y: ball.y + ball.vy * 0.1, sprint: player.stamina > 25 };
  }
  return makeRun(match, player);
}

/** An off-ball teammate's run: drift into a lane ahead of the ball, away from defenders, onside-ish. */
function makeRun(match, player) {
  const team = TEAMS[player.team];
  const ball = match.ball;
  const attackX = ATTACK_GOAL_X[player.team];
  const toward = team.attack * (attackX - ball.x);
  let tx = player.home.x;
  let ty = player.home.y;

  if (player.role === ROLE_FORWARD) {
    tx = ball.x + team.attack * Math.min(190, Math.max(70, toward * 0.6));
    ty = player.home.y + (ball.y - player.home.y) * 0.35;
    const marker = nearestTo(match.players, opposing(player.team), player.x, player.y);
    if (marker) {
      const away = player.y < marker.y ? -1 : 1;
      ty += away * 26;
    }
  } else if (player.role === ROLE_MIDFIELDER) {
    tx = ball.x + team.attack * 40;
    ty = player.home.y + (ball.y - player.home.y) * 0.25;
  } else if (player.role === ROLE_DEFENDER) {
    tx = ball.x - team.attack * 120;
    ty = player.home.y + (ball.y - player.home.y) * 0.15;
  }

  // Keep on our side of the halfway line so runs do not abandon the back.
  if (player.role === ROLE_DEFENDER) {
    tx = team.attack === 1 ? Math.min(tx, PITCH.left + PITCH.width * 0.55) : Math.max(tx, PITCH.right - PITCH.width * 0.55);
  }
  tx = Math.max(PITCH.left + 40, Math.min(PITCH.right - 40, tx));
  ty = Math.max(PITCH.top + 30, Math.min(PITCH.bottom - 30, ty));
  return { action: 'run', x: tx, y: ty, sprint: player.role === ROLE_FORWARD && player.stamina > 35 };
}

/** Turn a decision into the steer players.js consumes (or an action the match must apply). */
export function steerToward(player, target) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return { x: 0, y: 0 };
  return { x: dx / d, y: dy / d };
}
