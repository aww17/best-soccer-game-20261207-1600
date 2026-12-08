// The players: two squads of eight in Falcon amber and Striker teal. This file owns each player's
// body (position, facing, velocity, stamina) and how it moves, turns and bumps into others; the
// decisions that steer them live in ai.js, and the drawing lives in players.js: renderPlayer, so
// the shape of a player and the shape of a kit stay together.
import {
  CONTROLLED_INDEX,
  FORMATION,
  PITCH,
  PLAYER,
  SQUAD_SIZE,
  TEAMS,
} from './config.js';
import { clamp, dist, pick } from './math.js';

export const ROLE_KEEPER = 'keeper';
export const ROLE_DEFENDER = 'defender';
export const ROLE_MIDFIELDER = 'midfielder';
export const ROLE_FORWARD = 'forward';

/** The starting formation for one team, in world coordinates (the left side mirror for a right-side team). */
function baseSlots() {
  return [
    { role: ROLE_KEEPER, x: FORMATION.keeperX, y: 0 },
    { role: ROLE_DEFENDER, x: FORMATION.backX, y: -150 },
    { role: ROLE_DEFENDER, x: FORMATION.backX, y: 150 },
    { role: ROLE_MIDFIELDER, x: FORMATION.midX, y: -FORMATION.spread },
    { role: ROLE_MIDFIELDER, x: FORMATION.midX, y: 0 },
    { role: ROLE_MIDFIELDER, x: FORMATION.midX, y: FORMATION.spread },
    { role: ROLE_FORWARD, x: FORMATION.forwardX, y: -92 },
    { role: ROLE_FORWARD, x: FORMATION.forwardX, y: 92 },
  ];
}

function homeFor(teamId, slot) {
  const team = TEAMS[teamId];
  const x = team.attack === 1 ? slot.x : PITCH.right - slot.x;
  return { x, y: PITCH.top + PITCH.height / 2 + slot.y };
}

/**
 * Build both squads. Returns the home positions (formation for kickoff) keyed by player id, which
 * match.js uses to reset after a goal or a restart. The controlled player starts as the home
 * team's striker nearest the centre spot.
 */
export function createTeams(random) {
  const players = [];
  const slots = baseSlots();
  for (const teamId of ['falcons', 'strikers']) {
    const team = TEAMS[teamId];
    for (let i = 0; i < SQUAD_SIZE; i += 1) {
      const slot = slots[i];
      const home = homeFor(teamId, slot);
      players.push({
        id: players.length,
        team: teamId,
        role: slot.role,
        number: i + 1,
        home,
        x: home.x,
        y: home.y,
        vx: 0,
        vy: 0,
        facing: team.attack === 1 ? 0 : Math.PI,
        faceAngle: team.attack === 1 ? 0 : Math.PI,
        stamina: 100,
        staminaCooldown: 0,
        sprinting: false,
        skin: pick(random, team.skin),
        cool: 0,
        kickAnim: 0,
        runPhase: random() * Math.PI * 2,
        stayHome: 0,
      });
    }
  }
  return players;
}

export function playerById(players, id) {
  return players[id];
}

export function teammatesOf(players, teamId) {
  return players.filter((p) => p.team === teamId);
}

/** The player of a team nearest a point (used for switching control to the man closest the ball). */
export function nearestTo(players, teamId, x, y, excludeId = -1) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== teamId || p.id === excludeId || p.role === ROLE_KEEPER) continue;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function nearestAnywhere(players, teamId, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== teamId) continue;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * Steer a player toward a desired velocity and update stamina. `desired` is a unit direction
 * (or zero) and `wantSprint` asks for a sprint; the effective speed and the stamina drain are
 * decided here. Facing follows the move direction unless `faceToward` is given.
 */
export function stepPlayer(player, dt, desired, wantSprint, faceToward) {
  const ux = desired.x;
  const uy = desired.y;
  const moving = Math.abs(ux) + Math.abs(uy) > 0.01;

  player.staminaCooldown = Math.max(0, player.staminaCooldown - dt);
  const canSprint = wantSprint && moving && player.stamina > 6;
  player.sprinting = canSprint;

  if (canSprint) {
    player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    if (player.stamina < 1) player.staminaCooldown = PLAYER.staminaRecoverDelay;
  } else if (player.staminaCooldown <= 0) {
    player.stamina = Math.min(100, player.stamina + PLAYER.staminaRecovered * dt);
  }

  const baseSpeed = canSprint ? PLAYER.sprintSpeed : PLAYER.runSpeed;
  const staminaScale = canSprint ? 1 : 0.72 + 0.28 * (player.stamina / 100);
  const speed = baseSpeed * staminaScale;
  const tx = ux * speed;
  const ty = uy * speed;

  // Smooth acceleration toward the desired velocity: no teleporting, and a sense of weight.
  const accel = moving ? PLAYER.turnRate : 14;
  const blend = 1 - Math.exp(-accel * dt);
  player.vx += (tx - player.vx) * blend;
  player.vy += (ty - player.vy) * blend;

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  if (faceToward !== null && faceToward !== undefined) {
    player.facing = faceToward;
  } else if (moving) {
    player.facing = Math.atan2(uy, ux);
  }

  player.runPhase += Math.hypot(player.vx, player.vy) * dt * 0.09;
  player.cool = Math.max(0, player.cool - dt);
  player.kickAnim = Math.max(0, player.kickAnim - dt * 3.2);
  if (player.stayHome > 0) player.stayHome -= dt;

  clampToPitch(player);
}

function clampToPitch(player) {
  const m = PLAYER.radius + 2;
  player.x = clamp(player.x, PITCH.left + m, PITCH.right - m);
  player.y = clamp(player.y, PITCH.top + m, PITCH.bottom - m);
}

/** Push overlapping players apart so bodies never stack, with heavier resistance on the slower one. */
export function separatePlayers(players) {
  const minD = PLAYER.radius * 2 + 1;
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      if (d < 1e-4) {
        dx = 1;
        dy = 0;
        d = 1;
      }
      const push = (minD - d) * 0.5;
      const nx = dx / d;
      const ny = dy / d;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
    }
  }
}

/**
 * A shoulder-to-shoulder challenge: if a defender (the player without the ball) is close and moving
 * toward the carrier, the carrier is slowed and their hold loosened. Returns true when a challenge
 * happened (used by match.js to log a tackle sound).
 */
export function challenge(carrier, opponent) {
  if (carrier === null || opponent === null) return false;
  if (dist(carrier.x, carrier.y, opponent.x, opponent.y) > PLAYER.radius * 2 + 8) return false;
  const toward = (opponent.vx * (carrier.x - opponent.x) + opponent.vy * (carrier.y - opponent.y));
  if (toward <= 0) return false;
  carrier.vx *= 0.72;
  carrier.vy *= 0.72;
  return carrier.cool <= 0;
}

export function resetToFormation(players, kickoffTeam) {
  for (const p of players) {
    p.x = p.home.x;
    p.y = p.home.y;
    p.vx = 0;
    p.vy = 0;
    p.stamina = Math.max(p.stamina, 60);
    p.cool = 0;
    p.kickAnim = 0;
    p.sprinting = false;
    p.stayHome = 0;
    p.facing = TEAMS[p.team].attack === 1 ? 0 : Math.PI;
    p.faceAngle = p.facing;
  }
  // The kicking-off side pushes one forward into the centre circle to take the ball.
  if (kickoffTeam) {
    const striker = players.find((p) => p.team === kickoffTeam && p.role === ROLE_FORWARD);
    const team = TEAMS[kickoffTeam];
    if (striker) {
      striker.x = team.attack === 1 ? PITCH.left + PITCH.width / 2 - 34 : PITCH.right - PITCH.width / 2 + 34;
      striker.y = PITCH.top + PITCH.height / 2;
    }
  }
}

/** The starting controlled player: the home side's forward nearest the centre. */
export function startingControl(players) {
  const team = TEAMS.falcons;
  const striker = players.find((p) => p.team === team.id && p.role === ROLE_FORWARD);
  return striker ? striker.id : CONTROLLED_INDEX;
}
