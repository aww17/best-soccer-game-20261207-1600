// The single simulation step, shared by the live loop and the screenshot scenes so a staged frame
// and a played frame come from the same rules. It takes the human's input snapshot, steers every
// AI player through ai.js, moves bodies and ball, resolves goals and restarts, and advances the
// clock. The live loop and scene.js both call tickStep; neither has its own physics.
import { BALL, PLAYER, PITCH, TEAMS } from './config.js';
import { kick, stepBall, trapBall } from './ball.js';
import { challenge, nearestTo, separatePlayers, stepPlayer } from './players.js';
import { controlBall, decideOffBall, steerToward } from './ai.js';
import { dist, norm } from './math.js';
import {
  PHASE_GOAL,
  PHASE_KICKOFF,
  PHASE_LIVE,
  finishIfCapped,
  restart,
  scoreGoal,
  stepClock,
} from './match.js';

const STEP = 1 / 60;

/** The player with the ball: nearest body within reach, unless the ball is above head height. */
export function ballOwner(world) {
  const { players, ball } = world;
  if (ball.z > 18) return null;
  let best = null;
  let bestD = PLAYER.controlRadius + BALL.radius + 9;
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
 * Advance the whole match one STEP with the given input. Returns events for sound/crowd:
 * 'kick', 'shot', 'tackle', 'goal', 'fulltime', 'kickoff', 'switch'.
 */
export function tickStep(world, input) {
  const { players, ball, match } = world;
  const events = [];
  const controlled = players[match.controlledId];

  if (match.phase === PHASE_LIVE) {
    if (controlled) applyHuman(world, controlled, input, events);
    for (const p of players) {
      if (p.id === match.controlledId) continue;
      aiStep(world, p);
    }
    separatePlayers(players);
    handleBallBodies(world, events);
    const res = stepBall(ball, STEP, PITCH);
    if (res) resolveOut(world, res, events);
    const clockEvent = stepClock(match, STEP);
    if (clockEvent === 'fulltime') events.push('fulltime');
  } else if (match.phase === PHASE_KICKOFF) {
    for (const p of players) {
      p.vx *= 0.82;
      p.vy *= 0.82;
    }
    stepClock(match, STEP);
    if (match.eventTick <= 0) match.phase = PHASE_LIVE;
  } else if (match.phase === PHASE_GOAL) {
    const clockEvent = stepClock(match, STEP);
    if (clockEvent === 'fulltime') events.push('fulltime');
    if (match.phase === PHASE_KICKOFF) {
      const capped = finishIfCapped(match);
      if (capped === 'fulltime') events.push('fulltime');
      else events.push('kickoff');
    }
  }

  events.push(...tickCrowd(world));
  return events;
}

function tickCrowd(world) {
  if (world.crowd) world.crowd.update(STEP);
  return [];
}

function applyHuman(world, player, input, events) {
  const { players, ball, match } = world;
  let aimAngle = player.facing;
  if (input.hasAim) aimAngle = Math.atan2(input.aimY - player.y, input.aimX - player.x);
  const move = { x: input.ax, y: input.ay };
  if (Math.abs(move.x) + Math.abs(move.y) > 0.01) aimAngle = Math.atan2(move.y, move.x);
  stepPlayer(player, STEP, move, input.sprint, aimAngle);
  player.faceAngle = input.hasAim ? Math.atan2(input.aimY - player.y, input.aimX - player.x) : player.facing;

  const hasBall = ballOwner(world) === player;

  if (input.switch) {
    const mate = nearestTo(players, player.team, ball.x, ball.y, player.id);
    if (mate) {
      match.controlledId = mate.id;
      events.push('switch');
    }
  }

  if (hasBall && player.cool <= 0) {
    if (input.shoot) {
      const aim = input.hasAim ? aimAngle : player.facing;
      kick(ball, Math.cos(aim), Math.sin(aim), BALL.shotSpeed, 520);
      ball.lastTouch = player.id;
      player.kickAnim = 1;
      player.cool = 0.32;
      match.shots[player.team] += 1;
      events.push('shot');
    } else if (input.pass) {
      const mate = bestPassTarget(players, player);
      const aim = mate ? Math.atan2(mate.y - player.y, mate.x - player.x) : aimAngle;
      kick(ball, Math.cos(aim), Math.sin(aim), BALL.passSpeed, 70);
      ball.lastTouch = player.id;
      player.kickAnim = 1;
      player.cool = 0.22;
      events.push('kick');
    }
  }
}

function bestPassTarget(players, player) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of players) {
    if (mate.team !== player.team || mate.id === player.id || mate.role === 'keeper') continue;
    const d = dist(player.x, player.y, mate.x, mate.y);
    if (d < 40 || d > 540) continue;
    const forward = TEAMS[player.team].attack * (mate.x - player.x);
    const score = forward / 120 - d / 300;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function aiStep(world, p) {
  const { players, ball, match } = world;
  const owner = ballOwner(world);

  if (owner !== null && owner.id === p.id) {
    const decision = controlBall(match, p);
    if (decision === null) return;
    if (decision.action === 'shoot') {
      const aim = Math.atan2(decision.dy, decision.dx);
      kick(ball, Math.cos(aim), Math.sin(aim), BALL.shotSpeed * 0.92, 500);
      ball.lastTouch = p.id;
      p.kickAnim = 1;
      p.cool = 0.4;
      match.shots[p.team] += 1;
      return;
    }
    if (decision.action === 'pass') {
      const mate = players[decision.targetId];
      if (mate) {
        const aim = Math.atan2(mate.y - p.y, mate.x - p.x);
        kick(ball, Math.cos(aim), Math.sin(aim), BALL.passSpeed * 0.94, 50);
        ball.lastTouch = p.id;
        p.kickAnim = 1;
        p.cool = 0.35;
      }
      return;
    }
    const dir = norm(decision.dx, decision.dy);
    stepPlayer(p, STEP, dir, !!decision.sprint, Math.atan2(decision.dy, decision.dx));
    trapBall(ball, p);
    ball.lastTouch = p.id;
    return;
  }

  const decision = decideOffBall(world, p, owner);
  if (decision === null) return;
  const dir = steerToward(p, { x: decision.x, y: decision.y });
  stepPlayer(p, STEP, dir, !!decision.sprint, null);
}

function handleBallBodies(world, events) {
  const { players, ball, match } = world;
  if (ball.z > 18) return;
  const owner = ballOwner(world);
  for (const p of players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d > PLAYER.radius + BALL.radius + 2) continue;
    if (owner === p) {
      trapBall(ball, p);
      ball.lastTouch = p.id;
    } else if (owner !== null) {
      if (challenge(owner, p) && p.team !== owner.team) {
        ball.vx *= 0.3;
        ball.vy *= 0.3;
        ball.lastTouch = p.id;
        owner.cool = 0.45;
        events.push('tackle');
      }
    } else {
      const n = norm(ball.x - p.x, ball.y - p.y);
      ball.x = p.x + n.x * (PLAYER.radius + BALL.radius);
      ball.y = p.y + n.y * (PLAYER.radius + BALL.radius);
      ball.vx = n.x * 140 + p.vx * 0.6;
      ball.vy = n.y * 140 + p.vy * 0.6;
      ball.lastTouch = p.id;
    }
  }
  const own = owner ? owner.team : null;
  if (own) match.possession[own] += STEP;
}

function resolveOut(world, event, events) {
  const { match, crowd } = world;
  if (event === 'goal-left' || event === 'goal-right') {
    const scoringTeam = event === 'goal-left' ? 'strikers' : 'falcons';
    const result = scoreGoal(match, scoringTeam);
    events.push('goal');
    if (result === 'goal' && crowd) crowd.celebrate();
    return;
  }
  if (event === 'throw' || event === 'corner-left' || event === 'corner-right' || event === 'goal-kick-left' || event === 'goal-kick-right') {
    restart(match, event);
  }
}
