// Deterministic screenshot scenes behind ?shot=start|play|end&seed=N. Each one sets the match up
// from the seed and then plays the real rules forward with a light autopilot (the AI's own
// decisions, plus a small scripted "hand" for the human player), so the frame is what a short
// match really looks like and the same seed always gives the same frame.
import { PITCH } from './config.js';
import { createRandom, dist } from './math.js';
import { PHASE_KICKOFF, PHASE_LIVE, endMatch, kickoff } from './match.js';
import { nearestTo } from './players.js';
import { tickStep } from './sim.js';

const SCREEN_BY_SHOT = {
  start: 'start',
  play: 'live',
  end: 'fulltime',
};

/**
 * Set the world to the named scene. `world` is the live { players, ball, match, pitch, crowd,
 * random }. Returns { screen, controlledId, owner, clock }.
 */
export function stageShot(name, world) {
  const { players, ball, match, crowd } = world;
  const scene = name === 'play' || name === 'end' ? name : 'start';

  if (scene === 'start') {
    kickoff(match, 'falcons');
    match.phase = PHASE_KICKOFF;
    match.elapsed = 0;
    match.clock = 0;
    match.controlledId = nearestTo(players, 'falcons', ball.x, ball.y)?.id ?? match.controlledId;
    return { screen: 'start', controlledId: -1, owner: null, clock: 0 };
  }

  // Play a real match forward with an autopilot for the home side. The autopilot drives the
  // controlled player the same way a human would and keeps the crowd in step. We replay from a
  // fresh kickoff so the seed alone decides the frame.
  match.score.falcons = 0;
  match.score.strikers = 0;
  match.possession.falcons = 0;
  match.possession.strikers = 0;
  match.shots.falcons = 0;
  match.shots.strikers = 0;
  match.elapsed = 0;
  match.clock = 0;
  match.fullTime = false;
  match.fullTimePending = false;
  match.winner = null;
  kickoff(match, 'falcons');
  match.eventTick = 0.6;

  const autopilot = createAutopilot(world.random);
  const seconds = scene === 'play' ? 70 : 172;
  const maxSteps = Math.round(seconds * 60);
  let bestStep = -1;
  let bestScore = -1;
  for (let i = 0; i < maxSteps; i += 1) {
    const snap = autopilot(world, i);
    tickStep(world, snap);
    if (match.phase === 'fulltime') break;

    if (scene === 'play' && match.phase === PHASE_LIVE) {
      // Look for a lively frame: ball in the middle band, both teams near it, some action, and
      // prefer a frame after a goal has gone in so the cover's scoreboard shows a real score.
      const midX = PITCH.left + PITCH.width / 2;
      const central = 1 - Math.min(1, Math.abs(ball.x - midX) / (PITCH.width * 0.35));
      const inMiddle = ball.x > PITCH.left + PITCH.width * 0.3 && ball.x < PITCH.right - PITCH.width * 0.3;
      const near = players.filter((p) => dist(p.x, p.y, ball.x, ball.y) < 280).length;
      const goals = match.score.falcons + match.score.strikers;
      const score = (inMiddle ? 6 : 0) + central * 4 + near * 1.2 + goals * 2 + (match.clock > 15 ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestStep = i;
        saveFrame(world);
      }
    }
  }

  if (scene === 'end') {
    if (match.phase !== 'fulltime') endMatch(match);
    return { screen: 'fulltime', controlledId: match.controlledId, owner: null, clock: match.clock };
  }

  // The play scene: restore the best frame we saw so the cover reads as live, central action.
  if (bestStep >= 0) restoreFrame(world);
  if (match.phase !== PHASE_LIVE && match.phase !== PHASE_KICKOFF) {
    match.phase = PHASE_LIVE;
  }
  return {
    screen: 'live',
    controlledId: match.controlledId,
    owner: findOwner(world),
    clock: match.elapsed,
  };
}

let savedFrame = null;

function saveFrame(world) {
  const { players, ball, match } = world;
  savedFrame = {
    players: players.map((p) => ({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing, faceAngle: p.faceAngle, stamina: p.stamina, sprinting: p.sprinting })),
    ball: { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, z: ball.z, vz: ball.vz, spin: ball.spin, trail: ball.trail.map((t) => ({ ...t })), lastTouch: ball.lastTouch },
    controlledId: match.controlledId,
    elapsed: match.elapsed,
    score: { ...match.score },
    possession: { ...match.possession },
    shots: { ...match.shots },
  };
}

function restoreFrame(world) {
  if (!savedFrame) return;
  const { players, ball, match } = world;
  savedFrame.players.forEach((s, i) => Object.assign(players[i], s));
  Object.assign(ball, savedFrame.ball);
  match.controlledId = savedFrame.controlledId;
  match.elapsed = savedFrame.elapsed;
  match.clock = savedFrame.elapsed;
  match.score = { ...savedFrame.score };
  match.possession = { ...savedFrame.possession };
  match.shots = { ...savedFrame.shots };
  match.winner = null;
  match.fullTime = false;
  match.fullTimePending = false;
  match.phase = 'live';
}

function findOwner(world) {
  const { players, ball } = world;
  let best = null;
  let bestD = 26;
  for (const p of players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * A simple autopilot for the home side, standing in for a human: chase the ball, and when in
 * possession, dribble toward goal, pass to an open teammate or shoot near the box. Returns an
 * input snapshot in the shape main.js's human input produces.
 */
function createAutopilot(random) {
  const rnd = createRandom(Math.floor(random() * 1e9));
  return function decide(world, stepIndex) {
    const { players, ball, match } = world;
    const me = players[match.controlledId];
    if (!me) return blankSnapshot();
    const d = dist(me.x, me.y, ball.x, ball.y);
    const teammateNearBall = nearestTo(players, me.team, ball.x, ball.y);
    const hasBall = d < 26;

    const goalX = PITCH.right;
    const goalY = PITCH.top + PITCH.height / 2;
    const towardGoal = Math.atan2(goalY - me.y, goalX - me.x);

    if (hasBall) {
      const toGoal = dist(me.x, me.y, goalX, goalY);
      if (toGoal < 240) {
        return snapshot({ shoot: stepIndex % 24 === 0, aimX: goalX, aimY: goalY, ax: 1, ay: 0 });
      }
      if (stepIndex % 40 === 0 && rnd() < 0.6) {
        return snapshot({ pass: true, aimX: goalX, aimY: goalY });
      }
      return snapshot({ ax: Math.cos(towardGoal), ay: Math.sin(towardGoal), sprint: me.stamina > 30, aimX: goalX, aimY: goalY });
    }

    // Chase the ball if near, else keep spacing toward the ball.
    const target = teammateNearBall && teammateNearBall.id === me.id ? ball : me;
    const dx = ball.x - me.x;
    const dy = ball.y - me.y;
    const m = Math.hypot(dx, dy) || 1;
    return snapshot({ ax: dx / m, ay: dy / m, sprint: m > 120, aimX: goalX, aimY: goalY });
  };
}

function snapshot(over) {
  return {
    ax: 0, ay: 0, aimX: 640, aimY: 400, hasAim: true,
    sprint: false, pass: false, shoot: false, switch: false,
    pause: false, restart: false, confirm: false, charge: false,
    chargeReleased: false, clicked: false,
    ...over,
  };
}

function blankSnapshot() {
  return snapshot({});
}
