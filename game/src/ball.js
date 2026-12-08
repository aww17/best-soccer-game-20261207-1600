// The ball: its physics (friction, bounce, a rising shot that lifts over defenders and drops),
// its motion trail, and its interaction with the two goals and the touchlines. Goal detection is
// reported here; match.js turns the reports into a goal celebration or a restart.
import { BALL, GOAL, PITCH, CX, CY } from './config.js';
import { dist, len, norm } from './math.js';

const GOAL_TOP = CY - GOAL.half;
const GOAL_BOTTOM = CY + GOAL.half;
const POST_RADIUS = 5;

export function createBall() {
  return {
    x: CX,
    y: CY,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    lift: 0,
    trail: [],
    spin: 0,
    lastTouch: null,
  };
}

export function resetBall(ball) {
  ball.x = CX;
  ball.y = CY;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.lift = 0;
  ball.trail.length = 0;
}

export function placeBall(ball, x, y) {
  resetBall(ball);
  ball.x = x;
  ball.y = y;
}

export function ballSpeed(ball) {
  return len(ball.vx, ball.vy);
}

/** Kick the ball toward (dx, dy) at `speed`, with an optional vertical lift in units/s. */
export function kick(ball, dx, dy, speed, lift = 0) {
  const n = norm(dx, dy);
  ball.vx = n.x * speed;
  ball.vy = n.y * speed;
  if (lift > 0) {
    ball.vz = lift;
    ball.lift = lift;
    ball.z = Math.max(ball.z, 0.5);
  }
}

/**
 * Advance the ball by `dt`. Returns a resolution string when the ball has fully crossed a line:
 * 'goal-left', 'goal-right', 'throw', 'corner-left', 'corner-right', 'goal-kick-left',
 * 'goal-kick-right', or null. The caller (match.js) handles scoring and restarts.
 */
export function stepBall(ball, dt, pitch) {
  // A shot that is in the air: it climbs, gravity brings it down, and while airborne it flies over
  // players (players.js reads ball.z for that).
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= BALL.liftGravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  const decay = Math.exp(-BALL.friction * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  const speed = len(ball.vx, ball.vy);
  if (speed < 4) {
    ball.vx = 0;
    ball.vy = 0;
  } else if (speed > BALL.maxSpeed) {
    const n = norm(ball.vx, ball.vy);
    ball.vx = n.x * BALL.maxSpeed;
    ball.vy = n.y * BALL.maxSpeed;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += speed * dt * 0.05;

  addTrailPoint(ball);

  return collision(ball);
}

function addTrailPoint(ball) {
  const last = ball.trail[ball.trail.length - 1];
  if (last === undefined || dist(last.x, last.y, ball.x, ball.y) > 5) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 14) ball.trail.shift();
  }
}

function collision(ball) {
  const r = BALL.radius;
  const { left, right, top, bottom } = PITCH;

  // Inside a goal mouth? Count a goal once the whole ball is past the line.
  const inMouth = ball.y > GOAL_TOP + POST_RADIUS && ball.y < GOAL_BOTTOM - POST_RADIUS;
  if (ball.z < 26 && inMouth) {
    if (ball.x < left - r - 2) return 'goal-left';
    if (ball.x > right + r + 2) return 'goal-right';
  }

  // Goal frames: hit the posts and the crossbar's posts as solid circles, and stop the ball in
  // the net if it went in off-target but is not a goal.
  bouncePost(ball, left, GOAL_TOP);
  bouncePost(ball, left, GOAL_BOTTOM);
  bouncePost(ball, right, GOAL_TOP);
  bouncePost(ball, right, GOAL_BOTTOM);

  // Touchlines: a throw-in, unless it crossed the goal line, which is a corner or a goal kick.
  if (ball.x < left - r) {
    if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) return 'goal-left';
    const atTop = ball.y < CY;
    ball.x = left + r;
    return atTop ? 'corner-left' : 'corner-right';
  }
  if (ball.x > right + r) {
    if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) return 'goal-right';
    const atTop = ball.y < CY;
    ball.x = right - r;
    return atTop ? 'corner-right' : 'corner-left';
  }
  if (ball.y < top - r) {
    ball.y = top + r;
    return 'throw';
  }
  if (ball.y > bottom + r) {
    ball.y = bottom + r;
    return 'throw';
  }
  return null;
}

function bouncePost(ball, px, py) {
  const r = BALL.radius + POST_RADIUS;
  const d = dist(ball.x, ball.y, px, py);
  if (d < r && d > 1e-4) {
    const nx = (ball.x - px) / d;
    const ny = (ball.y - py) / d;
    ball.x = px + nx * r;
    ball.y = py + ny * r;
    const dot = ball.vx * nx + ball.vy * ny;
    ball.vx = (ball.vx - 2 * dot * nx) * BALL.bounce;
    ball.vy = (ball.vy - 2 * dot * ny) * BALL.bounce;
    return true;
  }
  return false;
}

/**
 * The ball is near a player's feet: roll it gently ahead of their run so it sticks to them, unless
 * it is in the air over their head.
 */
export function trapBall(ball, player) {
  if (ball.z > 6) return;
  const d = dist(ball.x, ball.y, player.x, player.y);
  if (d > 26) return;
  const ahead = 15;
  const tx = player.x + Math.cos(player.facing) * ahead;
  const ty = player.y + Math.sin(player.facing) * ahead;
  ball.x = ball.x + (tx - ball.x) * 0.18;
  ball.y = ball.y + (ty - ball.y) * 0.18;
  ball.vx *= 0.55;
  ball.vy *= 0.55;
  if (Math.abs(ball.vx) + Math.abs(ball.vy) < 40) {
    ball.vx = player.vx * 0.9;
    ball.vy = player.vy * 0.9;
  }
}

export { GOAL_TOP, GOAL_BOTTOM, POST_RADIUS };
