// The match: the clock, the score, the phases (kickoff, live, goal celebration, half-time, full
// time), and the restarts (kickoff, throw-in, corner, goal kick). It owns what happened; main.js
// asks it to step, and hud.js/crowd.js/sound.js read its state to show and play the reaction.
import {
  GOAL_PAUSE,
  GOLDEN_GOAL_CAP,
  MATCH_SECONDS,
  PITCH,
  TEAMS,
} from './config.js';
import { placeBall, resetBall } from './ball.js';
import { resetToFormation, startingControl } from './players.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_LIVE = 'live';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

export function createMatch(players, ball) {
  return {
    players,
    ball,
    phase: PHASE_KICKOFF,
    clock: 0,
    elapsed: 0,
    score: { falcons: 0, strikers: 0 },
    kickoffTeam: 'falcons',
    controlledId: startingControl(players),
    goal: null,
    goalTimer: 0,
    fullTime: false,
    winner: null,
    lastEvent: null,
    eventTick: 0,
    possession: { falcons: 0, strikers: 0 },
    shots: { falcons: 0, strikers: 0 },
  };
}

export function clockText(match) {
  const total = Math.max(0, Math.min(MATCH_SECONDS, match.clock));
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function goalOpen(match) {
  return match.score.falcons + match.score.strikers;
}

/** Whose goal is on the left, i.e. who is defending the -x goal: the home team. */
export function defendingLeft(teamId) {
  return TEAMS[teamId].attack === 1;
}

export function kickoff(match, teamId) {
  match.kickoffTeam = teamId ?? match.kickoffTeam;
  match.phase = PHASE_KICKOFF;
  match.goal = null;
  match.goalTimer = 0;
  resetToFormation(match.players, match.kickoffTeam);
  resetBall(match.ball);
  match.controlledId = startingControl(match.players);
}

/** Restart after the ball went out: put the ball where the rules send it and freeze for a moment. */
export function restart(match, event) {
  const { ball } = match;
  match.phase = PHASE_KICKOFF;
  match.goal = null;
  match.goalTimer = 0;
  for (const p of match.players) {
    p.vx = 0;
    p.vy = 0;
  }

  if (event === 'throw') {
    const y = ball.y < PITCH.top + PITCH.height / 2 ? PITCH.top + 14 : PITCH.bottom - 14;
    placeBall(ball, Math.max(PITCH.left + 30, Math.min(PITCH.right - 30, ball.x)), y);
    match.kickoffTeam = nearestTeamToBall(match, ball.x, y);
  } else if (event === 'corner-left' || event === 'corner-right') {
    const leftSide = event === 'corner-left';
    const atTop = ball.y < PITCH.top + PITCH.height / 2;
    const x = leftSide ? PITCH.left + 12 : PITCH.right - 12;
    const y = atTop ? PITCH.top + 12 : PITCH.bottom - 12;
    placeBall(ball, x, y);
    // The attack that wins the corner is the side attacking that goal line.
    match.kickoffTeam = leftSide ? 'falcons' : 'strikers';
    match.restartKind = 'corner';
  } else if (event === 'goal-kick-left' || event === 'goal-kick-right') {
    const leftSide = event === 'goal-kick-left';
    const x = leftSide ? PITCH.left + 60 : PITCH.right - 60;
    const y = PITCH.top + PITCH.height / 2;
    placeBall(ball, x, y);
    // The keeper of the side defending that goal takes it.
    match.kickoffTeam = leftSide ? 'falcons' : 'strikers';
    match.restartKind = 'goal-kick';
  } else {
    kickoff(match, match.kickoffTeam);
  }
  match.lastEvent = event;
  match.eventTick = 0.8;
  match.controlledId = startingControl(match.players);
}

function nearestTeamToBall(match, x, y) {
  let best = 'falcons';
  let bestD = Infinity;
  for (const teamId of ['falcons', 'strikers']) {
    const p = match.players
      .filter((q) => q.team === teamId)
      .reduce((acc, q) => {
        const d = (q.x - x) ** 2 + (q.y - y) ** 2;
        return d < acc.d ? { d, p: q } : acc;
      }, { d: Infinity, p: null });
    if (p.d < bestD) {
      bestD = p.d;
      best = teamId;
    }
  }
  return best;
}

/**
 * Advance the clock and the phase timers by `dt`. Returns 'goal' the frame a goal lands (match.goal
 * set), 'fulltime' the frame the whistle blows, or null.
 */
export function stepClock(match, dt) {
  if (match.phase === PHASE_FULLTIME) return null;
  if (match.phase === PHASE_GOAL) {
    match.goalTimer -= dt;
    if (match.goalTimer <= 0) {
      kickoff(match, match.goal.concededBy);
      return null;
    }
    return null;
  }

  match.elapsed += dt;
  match.clock = Math.min(MATCH_SECONDS, match.elapsed);
  if (match.eventTick > 0) match.eventTick = Math.max(0, match.eventTick - dt);

  if (match.clock >= MATCH_SECONDS) {
    return endMatch(match);
  }
  return null;
}

/** A goal was scored by `scoringTeam` (who attacked the goal it crossed). */
export function scoreGoal(match, scoringTeam) {
  if (match.phase === PHASE_FULLTIME) return 'fulltime';
  match.score[scoringTeam] += 1;
  const concededBy = scoringTeam === 'falcons' ? 'strikers' : 'falcons';
  match.goal = {
    team: scoringTeam,
    concededBy,
    scoredAt: match.clock,
    scorer: match.ball.lastTouch,
  };
  match.phase = PHASE_GOAL;
  match.goalTimer = GOAL_PAUSE;
  const { x, y } = match.ball;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.x = x;
  match.ball.y = y;
  if (match.score.falcons >= GOLDEN_GOAL_CAP || match.score.strikers >= GOLDEN_GOAL_CAP) {
    // First to three ends it once the celebration plays out.
    match.fullTimePending = true;
  }
  return 'goal';
}

export function endMatch(match) {
  if (match.phase === PHASE_FULLTIME) return null;
  match.phase = PHASE_FULLTIME;
  match.fullTime = true;
  match.clock = MATCH_SECONDS;
  if (match.score.falcons > match.score.strikers) match.winner = 'falcons';
  else if (match.score.strikers > match.score.falcons) match.winner = 'strikers';
  else match.winner = 'draw';
  return 'fulltime';
}

/** Called after a goal celebration timer expires when the score has reached the golden-goal cap. */
export function finishIfCapped(match) {
  if (match.fullTimePending) {
    match.fullTimePending = false;
    return endMatch(match);
  }
  return null;
}

export function possessionTick(match, teamId, dt) {
  if (teamId) match.possession[teamId] += dt;
}
