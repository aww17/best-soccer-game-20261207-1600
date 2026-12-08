// Drawing players and the ball. A player is a top-down disc: a kit shirt with a trim collar, a
// shorts block, a small head, and a facing arrow toward the ball or the mouse, with a number badge.
// The controlled player wears a bright ring and a stamina pip. The ball is white with a dark
// outline and a fading motion trail so it reads even at speed, with a shadow that grows as it lifts.
import { BALL, PLAYER, TEAMS } from './config.js';
import { clamp } from './math.js';
import { ROLE_KEEPER } from './players.js';

const OUTLINE = 'rgba(10, 16, 10, 0.85)';

export function renderPlayer(ctx, player, options) {
  const { isControlled, hasBall, isFalcons } = options;
  const team = TEAMS[player.team];
  const kit = team.kit;
  const r = PLAYER.radius;
  const x = player.x;
  const y = player.y;

  // Selection ring for the controlled player.
  if (isControlled) {
    ctx.save();
    ctx.strokeStyle = team.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r + 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Shadow under the body.
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 4, r * 1.05, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Facing arrow (a small wedge pointing where the player aims).
  const aim = options.faceAngle ?? player.facing;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(aim);
  ctx.fillStyle = isControlled ? team.accent : 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(r + 4, 0);
  ctx.lineTo(r - 3, -5);
  ctx.lineTo(r - 3, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Shorts block (drawn first, peeking below the shirt).
  ctx.save();
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.roundRect(x - r, y + 2, r * 2, r * 0.95, 4);
  ctx.fill();
  ctx.restore();

  // Shirt.
  ctx.save();
  ctx.fillStyle = kit.shirt;
  ctx.strokeStyle = kit.outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y - 1, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Trim stripe across the chest.
  ctx.strokeStyle = kit.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.75, y - 2);
  ctx.lineTo(x + r * 0.75, y - 2);
  ctx.stroke();
  ctx.restore();

  // Keeper gets a brighter band on the shirt.
  if (player.role === ROLE_KEEPER) {
    ctx.save();
    ctx.strokeStyle = kit.accent ?? '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y - 1, r - 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Head.
  ctx.save();
  ctx.fillStyle = player.skin;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y - 3, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Number badge below the shirt, in the kit's trim colour for readability on turf and shirt alike.
  ctx.save();
  ctx.font = 'bold 10px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.strokeStyle = kit.outline;
  ctx.lineWidth = 3;
  const label = String(player.number);
  ctx.strokeText(label, x, y + r * 0.6);
  ctx.fillText(label, x, y + r * 0.6);
  ctx.restore();

  // Sprint puff behind the player when they are running hard.
  if (player.sprinting) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      const a = player.facing + Math.PI + i * 0.35;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3));
      ctx.lineTo(x + Math.cos(a) * (r + 11), y + Math.sin(a) * (r + 11));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Stamina arc under the controlled player.
  if (isControlled) {
    ctx.save();
    const frac = clamp(player.stamina / 100, 0, 1);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r + 14, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.strokeStyle = frac > 0.45 ? '#7be08a' : frac > 0.2 ? '#ffd166' : '#ff6b5e';
    ctx.beginPath();
    ctx.arc(x, y, r + 14, Math.PI * 0.15, Math.PI * (0.15 + 0.7 * frac));
    ctx.stroke();
    ctx.restore();
  }

  // The ball carrier shows a small marker above the head.
  if (hasBall) {
    ctx.save();
    ctx.fillStyle = team.accent;
    ctx.strokeStyle = kit.outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y - r - 6);
    ctx.lineTo(x - 5, y - r - 13);
    ctx.lineTo(x + 5, y - r - 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

export function renderBall(ctx, ball) {
  const r = BALL.radius;

  // Motion trail: small fading discs behind the ball, lifted with it.
  for (let i = 0; i < ball.trail.length; i += 1) {
    const t = ball.trail[i];
    const age = i / ball.trail.length;
    const fade = age * 0.5 + 0.06;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = '#eef6ff';
    ctx.beginPath();
    ctx.arc(t.x, t.y, r * (0.4 + age * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Shadow on the turf, offset and shrunk by height.
  const lift = clamp(ball.z, 0, 60);
  ctx.save();
  ctx.fillStyle = `rgba(0, 0, 0, ${0.32 - lift * 0.003})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 3 + lift * 0.12, r * (1.1 + lift * 0.01), r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const drawY = ball.y - lift * 0.9;
  const drawR = r * (1 + lift * 0.006);

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1a2622';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ball.x, drawY, drawR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // A couple of dark pentagon-ish patches that rotate with the spin, so the ball reads at speed.
  ctx.fillStyle = '#1a2622';
  for (let i = 0; i < 3; i += 1) {
    const a = ball.spin + i * 2.1;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * drawR * 0.5, drawY + Math.sin(a) * drawR * 0.5, drawR * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
