// The crowd: a band of small flat dots in the stands around the pitch that idle with a gentle
// bob, then rise, glow and wave when a goal goes in (crowd.js reacts to match.goal), followed by
// confetti falling across the pitch. Purely visual; the goal itself is match.js's business.
import { PITCH, WORLD_H, WORLD_W } from './config.js';
import { createRandom } from './math.js';

const CROWD_COLORS = {
  falcons: ['#f4b32a', '#ffd164', '#8a4b09', '#d9d2c4'],
  strikers: ['#1b8f96', '#5fe0d6', '#0a454c', '#d9d2c4'],
  neutral: ['#d9d2c4', '#b9bfae', '#8a8f82'],
};

export function createCrowd(seed) {
  const random = createRandom(seed);
  const dots = [];
  const margin = 40;
  for (let y = 12; y < WORLD_H; y += 14) {
    for (let x = 10; x < WORLD_W; x += 14) {
      const insidePitch =
        x > PITCH.left - margin && x < PITCH.right + margin && y > PITCH.top - margin && y < PITCH.bottom + margin;
      if (insidePitch) continue;
      const side = x < WORLD_W / 2 ? 'falcons' : 'strikers';
      const palette = random() < 0.55 ? CROWD_COLORS[side] : CROWD_COLORS.neutral;
      dots.push({
        x: x + (random() - 0.5) * 6,
        y: y + (random() - 0.5) * 6,
        color: palette[Math.floor(random() * palette.length)],
        phase: random() * Math.PI * 2,
        size: 2 + random() * 2.4,
      });
    }
  }

  const confetti = [];
  let excitement = 0;

  function celebrate() {
    excitement = 1;
    confetti.length = 0;
    for (let i = 0; i < 120; i += 1) {
      confetti.push({
        x: random() * WORLD_W,
        y: -20 - random() * 400,
        vx: (random() - 0.5) * 40,
        vy: 90 + random() * 160,
        rot: random() * Math.PI,
        spin: (random() - 0.5) * 8,
        color: ['#f4b32a', '#5fe0d6', '#ffffff', '#ff7a59'][Math.floor(random() * 4)],
        w: 4 + random() * 4,
        h: 7 + random() * 5,
      });
    }
  }

  function update(dt) {
    excitement = Math.max(0, excitement - dt * 0.28);
    for (const c of confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.spin * dt;
      c.vx += Math.sin(c.y * 0.02) * 12 * dt;
    }
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      if (confetti[i].y > WORLD_H + 30) confetti.splice(i, 1);
    }
  }

  function draw(ctx, time) {
    const pulse = 0.5 + 0.5 * Math.sin(excitement * 18);
    for (const c of dots) {
      const bob = Math.sin(time * 1.5 + c.phase) * 0.6;
      const rise = excitement * (2 + pulse * 2) * (0.6 + 0.4 * Math.sin(c.phase + time * 3));
      ctx.save();
      ctx.globalAlpha = 0.55 + excitement * 0.45;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y + bob - rise, c.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (excitement > 0.01) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, excitement * 1.4);
      for (const p of confetti) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      ctx.restore();
    }

    return excitement;
  }

  return {
    celebrate,
    update,
    draw,
    get excitement() {
      return excitement;
    },
  };
}
