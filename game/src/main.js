// Boot and the one fixed-step loop. It builds the world once, wires input, sound, crowd and HUD,
// and each step calls sim.tickStep with the human's input, then draws. The four screens are the
// start screen, play, pause and full time. ?shot=start|play|end&seed=N stages a deterministic
// screenshot scene through the real rules instead of running the loop.
import { TEAMS } from './config.js';
import { createBall } from './ball.js';
import { createTeams, startingControl } from './players.js';
import { createRandom } from './math.js';
import { PHASE_FULLTIME, clockText, createMatch, kickoff } from './match.js';
import { createPitch } from './pitch.js';
import { renderBall, renderPlayer } from './render-players.js';
import { createCrowd } from './crowd.js';
import { createSound } from './sound.js';
import { createInput } from './input.js';
import { drawFullTime, drawHud, drawPauseScreen, drawStartScreen } from './hud.js';
import { ballOwner, tickStep } from './sim.js';
import { stageShot } from './scene.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.2;
const W = 1280;
const H = 800;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const random = createRandom(seed);
const players = createTeams(random);
const ball = createBall();
const match = createMatch(players, ball);
match.rand = random;
const pitch = createPitch();
const crowd = createCrowd(seed ^ 0x9e3779b9);
const sound = createSound();
const world = { players, ball, match, pitch, crowd, random };

function announce(message) {
  if (status) status.textContent = message;
}

/** Draw one frame of the pitch, players and ball (no overlay). */
function drawWorld(g, elapsed, controlledId, owner) {
  g.clearRect(0, 0, W, H);
  pitch.draw(g);
  crowd.draw(g, elapsed);
  const ordered = [...players].sort((a, b) => a.y - b.y);
  for (const p of ordered) {
    renderPlayer(g, p, {
      isControlled: p.id === controlledId,
      hasBall: owner === p,
      faceAngle: p.id === controlledId ? p.faceAngle : null,
    });
  }
  renderBall(g, ball);
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    const owner = scene.owner ?? ballOwner(world);
    drawWorld(ctx, scene.clock, scene.controlledId, owner);
    drawHud(ctx, match, W, H);
    if (scene.screen === 'start') drawStartScreen(ctx, W, H);
    else if (scene.screen === 'fulltime') drawFullTime(ctx, match, W, H);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'start';
  let accumulator = 0;
  let last = performance.now();

  const unlock = () => {
    sound.unlock();
    sound.ambience();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  function startMatch() {
    for (const p of players) p.stamina = 100;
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
    match.controlledId = startingControl(players);
    kickoff(match, 'falcons');
    match.eventTick = 1.4;
    screen = 'play';
    announce('Kick off. Desert Falcons versus Nile Strikers.');
  }

  function handleActions(snap) {
    if (snap.restart && (screen === 'play' || screen === 'paused' || screen === 'fulltime')) {
      startMatch();
      return;
    }
    if (screen === 'start') {
      if (snap.confirm) {
        sound.unlock();
        startMatch();
      }
    } else if (screen === 'paused') {
      if (snap.pause || snap.confirm) {
        screen = 'play';
        announce('Play resumes.');
      }
    } else if (screen === 'fulltime') {
      if (snap.confirm) startMatch();
    } else if (screen === 'play' && snap.pause) {
      screen = 'paused';
      announce('Paused.');
    }
  }

  function playEvents(events) {
    for (const e of events) {
      if (e === 'kick') sound.kick(0.6);
      else if (e === 'shot') sound.shot();
      else if (e === 'tackle') sound.tackle();
      else if (e === 'switch') sound.kick(0.25);
      else if (e === 'goal') {
        sound.kick(1);
        sound.cheer(1.1);
        announce(`Goal for ${TEAMS[match.goal.team].name}!`);
      } else if (e === 'kickoff') {
        announce(`Kick off. ${match.score.falcons} - ${match.score.strikers}.`);
      } else if (e === 'fulltime') {
        sound.whistle(true);
        screen = 'fulltime';
        announce(
          match.winner === 'draw'
            ? `Full time. Honours shared, ${match.score.falcons} all.`
            : `Full time. ${TEAMS[match.winner].name} win ${match.score.falcons}-${match.score.strikers}.`,
        );
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') screen = 'paused';
  });

  announce('Desert Falcons vs Nile Strikers. Click or press Space to kick off.');

  function frame(now) {
    requestAnimationFrame(frame);
    const snap = input.snapshot();
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    handleActions(snap);

    if (screen === 'play') {
      while (accumulator >= STEP) {
        const events = tickStep(world, snap);
        playEvents(events);
        accumulator -= STEP;
        if (match.phase === PHASE_FULLTIME) break;
      }
    } else if (screen === 'start') {
      crowd.update(STEP);
      accumulator = 0;
    } else {
      accumulator = 0;
    }

    if (screen === 'start') {
      drawWorld(ctx, now / 1000, -1, null);
      drawStartScreen(ctx, W, H);
    } else {
      drawWorld(ctx, match.elapsed, match.controlledId, ballOwner(world));
      drawHud(ctx, match, W, H);
      if (screen === 'paused') drawPauseScreen(ctx, W, H);
      if (screen === 'fulltime') drawFullTime(ctx, match, W, H);
    }
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// A small, read-only hook for automated play-tests (headless Chrome). It exposes the live match
// state and a way to nudge the ball, never altering the rules.
window.__game = {
  world,
  get state() {
    return {
      phase: match.phase,
      clock: match.clock,
      score: { ...match.score },
      winner: match.winner,
      controlledId: match.controlledId,
      ball: { x: ball.x, y: ball.y, z: ball.z },
      playerCount: players.length,
    };
  },
  setBall(x, y, vx, vy) {
    ball.x = x;
    ball.y = y;
    ball.vx = vx ?? 0;
    ball.vy = vy ?? 0;
    ball.z = 0;
    ball.vz = 0;
  },
  setClock(seconds) {
    match.elapsed = seconds;
    match.clock = seconds;
  },
};

export { clockText };
