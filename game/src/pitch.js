// Drawing the pitch: the striped turf, every marking (touchlines, halfway line, centre circle,
// penalty boxes, spots and arcs, corner arcs, goals with nets) and a subtle crowd terrace around
// it. Nothing here decides anything; it only paints the field of play from config.js, top-down.
import {
  CIRCLE_R,
  CENTRE_SPOT,
  CORNER_R,
  CX,
  CY,
  GOAL,
  PENALTY,
  PITCH,
  PITCH_H,
  PITCH_W,
  WORLD_H,
  WORLD_W,
} from './config.js';

const STRIPES = 14;
const TURF_A = '#3a8f45';
const TURF_B = '#348540';
const LINE = 'rgba(248, 255, 249, 0.92)';

export function createPitch() {
  // The static turf, markings and terrace are painted once to an offscreen canvas, then blitted.
  const layer = document.createElement('canvas');
  layer.width = WORLD_W;
  layer.height = WORLD_H;
  const g = layer.getContext('2d');
  paintTerrace(g);
  paintTurf(g);
  paintMarkings(g);
  paintGoals(g);
  return {
    draw(ctx) {
      ctx.drawImage(layer, 0, 0);
    },
  };
}

function paintTerrace(g) {
  // A dark ring around the pitch with faint terrace bands: the stands, seen flat from above.
  g.fillStyle = '#16281a';
  g.fillRect(0, 0, WORLD_W, WORLD_H);
  const bandA = '#20361f';
  const bandB = '#1a2d1a';
  for (let i = 0; i < 6; i += 1) {
    g.fillStyle = i % 2 === 0 ? bandA : bandB;
    g.fillRect(0, i * 9, WORLD_W, 9);
    g.fillRect(0, WORLD_H - (i + 1) * 9, WORLD_W, 9);
  }
}

function paintTurf(g) {
  const step = PITCH_W / STRIPES;
  for (let i = 0; i < STRIPES; i += 1) {
    g.fillStyle = i % 2 === 0 ? TURF_A : TURF_B;
    g.fillRect(PITCH.left + i * step, PITCH.top, step + 1, PITCH_H);
  }
  // A soft vignette so the pitch centre reads brighter than the edges.
  const grad = g.createRadialGradient(CX, CY, 100, CX, CY, PITCH_W * 0.62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.10)');
  g.fillStyle = grad;
  g.fillRect(PITCH.left, PITCH.top, PITCH_W, PITCH_H);
}

function paintMarkings(g) {
  g.strokeStyle = LINE;
  g.lineWidth = 3;
  g.lineCap = 'round';

  // Touchlines and goal lines.
  g.strokeRect(PITCH.left, PITCH.top, PITCH_W, PITCH_H);

  // Halfway line and centre circle with spot.
  line(g, CX, PITCH.top, CX, PITCH.bottom);
  circle(g, CX, CY, CIRCLE_R);
  spot(g, CX, CY, CENTRE_SPOT);

  // Penalty boxes, six-yard boxes, spots and arcs at both ends.
  box(g, PITCH.left, PENALTY.depth, PENALTY.halfHeight);
  box(g, PITCH.right, PENALTY.depth, PENALTY.halfHeight);
  box(g, PITCH.left, PENALTY.depth * 0.42, PENALTY.halfHeight * 0.62);
  box(g, PITCH.right, PENALTY.depth * 0.42, PENALTY.halfHeight * 0.62);

  const spotXLeft = PITCH.left + PENALTY.depth * 0.66;
  const spotXRight = PITCH.right - PENALTY.depth * 0.66;
  spot(g, spotXLeft, CY, 4);
  spot(g, spotXRight, CY, 4);
  arc(g, spotXLeft, CY, CIRCLE_R, -Math.PI / 2.6, Math.PI / 2.6);
  arc(g, spotXRight, CY, CIRCLE_R, Math.PI - Math.PI / 2.6, Math.PI + Math.PI / 2.6);

  // Corner arcs.
  arc(g, PITCH.left, PITCH.top, CORNER_R, 0, Math.PI / 2);
  arc(g, PITCH.right, PITCH.top, CORNER_R, Math.PI / 2, Math.PI);
  arc(g, PITCH.right, PITCH.bottom, CORNER_R, Math.PI, Math.PI * 1.5);
  arc(g, PITCH.left, PITCH.bottom, CORNER_R, Math.PI * 1.5, Math.PI * 2);
}

function paintGoals(g) {
  // Nets: a light grid inside each goal box; posts and crossbar frame drawn over them.
  drawGoal(g, PITCH.left, -1);
  drawGoal(g, PITCH.right, 1);
}

function drawGoal(g, x, side) {
  const top = CY - GOAL.half;
  const depth = GOAL.depth * side;

  g.fillStyle = 'rgba(8, 20, 12, 0.55)';
  g.fillRect(x, top, depth, GOAL.half * 2);

  g.save();
  g.beginPath();
  g.rect(x, top, depth, GOAL.half * 2);
  g.clip();
  g.strokeStyle = 'rgba(220, 235, 220, 0.45)';
  g.lineWidth = 1;
  for (let gx = x; gx <= x + depth + 12; gx += 7) line(g, gx, top, gx, top + GOAL.half * 2);
  for (let gy = top; gy <= top + GOAL.half * 2; gy += 7) line(g, x, gy, x + depth, gy);
  g.restore();

  // Posts and crossbar: white, with a dark shadow underneath for depth.
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(x, top + 2);
  g.lineTo(x, top + GOAL.half * 2 + 2);
  g.stroke();
  g.strokeStyle = '#f8fbff';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x, top);
  g.lineTo(x, top + GOAL.half * 2);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x, top);
  g.lineTo(x + depth, top);
  g.moveTo(x, top + GOAL.half * 2);
  g.lineTo(x + depth, top + GOAL.half * 2);
  g.stroke();
}

function box(g, x, depth, half) {
  const side = x < CX ? 1 : -1;
  g.strokeRect(side === 1 ? x : x - depth, CY - half, depth, half * 2);
}

function line(g, x0, y0, x1, y1) {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}

function circle(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
}

function arc(g, x, y, r, from, to) {
  g.beginPath();
  g.arc(x, y, r, from, to);
  g.stroke();
}

function spot(g, x, y, r) {
  g.save();
  g.fillStyle = LINE;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
