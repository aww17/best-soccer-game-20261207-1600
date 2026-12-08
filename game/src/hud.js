// The HUD: the always-on top bar (both team names in their kit colours, the score, the match clock,
// the golden-goal / time-left state), the small controls hint during play, and the full-screen
// overlays (start screen, pause, goal banner, full-time). It only reads match state and draws.
import { MATCH_SECONDS, TEAMS } from './config.js';
import { clockText } from './match.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export function drawHud(ctx, match, width, height) {
  const time = clockText(match);
  const barW = 560;
  const barH = 66;
  const bx = (width - barW) / 2;
  const by = 12;

  // Panel with a soft shadow.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = 'rgba(10, 22, 15, 0.86)';
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 14);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 14);
  ctx.stroke();
  ctx.restore();

  // Team names and score.
  drawTeamTag(ctx, 'falcons', bx + 20, by + 16, 'left');
  drawTeamTag(ctx, 'strikers', bx + barW - 20, by + 16, 'right');

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${match.score.falcons}  -  ${match.score.strikers}`, width / 2, by + 34);
  ctx.restore();

  // Clock chip below the score.
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `bold 17px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(time, width / 2, by + 58);
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(match.clock >= MATCH_SECONDS ? 'FULL TIME' : 'MATCH CLOCK', width / 2, by + 74);
  ctx.restore();

  // Time-left progress and golden-goal reminder beneath the bar.
  const remaining = Math.max(0, 1 - match.clock / MATCH_SECONDS);
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.roundRect(bx + 20, by + barH + 16, barW - 40, 5, 3);
  ctx.fill();
  ctx.fillStyle = remaining > 0.25 ? '#7be08a' : '#ffb347';
  ctx.beginPath();
  ctx.roundRect(bx + 20, by + barH + 16, (barW - 40) * (1 - remaining), 5, 3);
  ctx.fill();
  ctx.restore();

  drawHint(ctx, width, height);

  if (match.phase === 'goal' && match.goal) drawGoalBanner(ctx, match, width, height);
}

function drawTeamTag(ctx, teamId, x, y, align) {
  const team = TEAMS[teamId];
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  // Kit swatch.
  const swatchX = align === 'left' ? x : x - 16;
  ctx.fillStyle = team.kit.shirt;
  ctx.strokeStyle = team.kit.outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(swatchX, y + 3, 16, 16, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = team.accent;
  ctx.font = `bold 19px ${FONT}`;
  const textX = align === 'left' ? x + 24 : x - 24;
  ctx.fillText(team.name, textX, y);
  ctx.restore();
}

function drawHint(ctx, width, height) {
  const hints = [
    'WASD / Arrows  move',
    'Mouse  aim',
    'J / click  pass',
    'K / right-click  shoot',
    'Shift  sprint',
    'Tab  switch',
    'P  pause   R  restart',
  ];
  const padX = 14;
  const lineH = 17;
  const boxW = 214;
  const boxH = padX * 2 + lineH * hints.length;
  const x = width - boxW - 14;
  const y = height - boxH - 14;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 22, 15, 0.7)';
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  hints.forEach((h, i) => ctx.fillText(h, x + padX, y + padX + i * lineH));
  ctx.restore();
}

function drawGoalBanner(ctx, match, width, height) {
  const team = TEAMS[match.goal.team];
  const t = 1 - match.goalTimer / 3.4;
  const pop = t < 0.18 ? t / 0.18 : 1;
  const scale = 0.7 + 0.3 * pop;

  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${0.28 * pop})`;
  ctx.fillRect(0, 0, width, height);

  ctx.translate(width / 2, height / 2 - 30);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 104px ${FONT}`;
  ctx.fillText('GOAL!', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = team.accent;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 6;
  ctx.font = `bold 34px ${FONT}`;
  ctx.strokeText(team.name, 0, 74);
  ctx.fillText(team.name, 0, 74);
  ctx.restore();
  ctx.restore();
}

/** The start screen: title, teams, controls, and the button prompt, in a bottom banner so the
 * pitch and both teams standing in formation stay fully visible above it. */
export function drawStartScreen(ctx, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 12, 8, 0.12)';
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;

  // Title card at the top, centred and compact so the centre circle and forwards show beneath it.
  const titleW = 560;
  const titleH = 118;
  const tx = cx - titleW / 2;
  const ty = 104;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 16, 10, 0.86)';
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(tx, ty, titleW, titleH, 16);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 16;
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillStyle = '#ffd164';
  ctx.textAlign = 'right';
  ctx.fillText('DESERT FALCONS', cx - 30, ty + 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 18px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('v', cx, ty + 41);
  ctx.fillStyle = '#5fe0d6';
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('NILE STRIKERS', cx + 30, ty + 40);
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('A 3-minute match, or first to 3 goals  ·  Original top-down soccer', cx, ty + 78);

  // Controls banner across the bottom, two columns of key/meaning pairs.
  const barH = 108;
  const by = height - barH - 54;
  const bw = Math.min(width - 120, 760);
  const bx = cx - bw / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 16, 10, 0.9)';
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, barH, 14);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('HOW TO PLAY', cx, by + 22);

  const pairs = [
    ['WASD / Arrows', 'move'],
    ['Mouse', 'aim'],
    ['J / left-click', 'pass'],
    ['K / right-click', 'shoot'],
    ['Shift', 'sprint (stamina)'],
    ['Tab / Q', 'switch player'],
    ['P / Esc', 'pause'],
    ['R', 'restart'],
  ];
  const colW = bw / 4;
  pairs.forEach(([key, meaning], i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = bx + colW * col + colW / 2;
    const y = by + 48 + row * 40;
    ctx.fillStyle = '#ffd164';
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(key, x, y);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `12px ${FONT}`;
    ctx.fillText(meaning, x, y + 16);
  });

  drawButton(ctx, cx, height - 26, 'CLICK OR PRESS SPACE TO KICK OFF');
  ctx.restore();
}

function drawButton(ctx, x, y, label) {
  ctx.save();
  ctx.font = `bold 17px ${FONT}`;
  const w = ctx.measureText(label).width + 40;
  ctx.fillStyle = 'rgba(255, 209, 100, 0.16)';
  ctx.strokeStyle = '#ffd164';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 22, w, 44, 22);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y);
  ctx.restore();
}

export function drawPauseScreen(ctx, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 12, 8, 0.7)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 60px ${FONT}`;
  ctx.fillText('PAUSED', width / 2, height / 2 - 30);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = `17px ${FONT}`;
  ctx.fillText('Press P or Space to resume.  Press R to restart the match.', width / 2, height / 2 + 30);
  ctx.restore();
}

/** The full-time screen: final score, winner, and a restart prompt. */
export function drawFullTime(ctx, match, width, height, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 12, 8, 0.2)';
  ctx.fillRect(0, 0, width, height);

  const panelW = 700;
  const panelH = 440;
  const px = (width - panelW) / 2;
  const py = (height - panelH) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 16, 10, 0.88)';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const cx = width / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 40px ${FONT}`;
  ctx.fillText('FULL TIME', cx, py + 56);

  const winner = match.winner;
  const winText = winner === 'draw' ? 'Honours shared' : `${TEAMS[winner].name} win`;
  const winColor = winner === 'draw' ? '#e6e6e6' : TEAMS[winner].accent;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 20;
  ctx.fillStyle = winColor;
  ctx.font = `bold 36px ${FONT}`;
  ctx.fillText(winText, cx, py + 108);
  ctx.restore();

  // Final score with each team's name and kit colour either side of the number.
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillStyle = TEAMS.falcons.accent;
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS.falcons.name, cx - 120, py + 182);
  ctx.fillStyle = TEAMS.strikers.accent;
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS.strikers.name, cx + 120, py + 182);

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 72px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${match.score.falcons} - ${match.score.strikers}`, cx, py + 182);

  // Match summary: possession and shots.
  const total = Math.max(0.001, match.possession.falcons + match.possession.strikers);
  const falPct = Math.round((match.possession.falcons / total) * 100);
  const strPct = 100 - falPct;
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.fillText(
    `Possession   ${falPct}% - ${strPct}%        Shots   ${match.shots.falcons} - ${match.shots.strikers}`,
    cx,
    py + 252,
  );
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `13px ${FONT}`;
  ctx.fillText(`Played ${clockText(match)} of ${Math.round(MATCH_SECONDS / 60)}:00`, cx, py + 280);

  drawButton(ctx, cx, py + panelH - 42, 'PRESS R OR CLICK TO PLAY AGAIN');
  ctx.restore();
}
