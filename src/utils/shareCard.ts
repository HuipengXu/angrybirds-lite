import type { LevelRunStats } from '../game/types';

/**
 * Generates a crisp 960x540 commemorative score share card data URL via offscreen canvas.
 */
export function generateShareCardDataUrl(
  stats: LevelRunStats,
  playerName: string
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Warm storybook sky-to-meadow backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, 540);
  bg.addColorStop(0, '#1e3a5f');
  bg.addColorStop(0.55, '#2b6cb0');
  bg.addColorStop(1, '#2f855a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 960, 540);

  // Decorative wood card frame
  ctx.fillStyle = '#f8e9c8';
  ctx.strokeStyle = '#593317';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(48, 42, 864, 456, 28);
  ctx.fill();
  ctx.stroke();

  // Inner subtle border
  ctx.strokeStyle = 'rgba(130, 74, 30, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(66, 60, 828, 420, 18);
  ctx.stroke();

  // Header brand title
  ctx.fillStyle = '#7c2d12';
  ctx.font = 'bold 26px "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('怒鸟弹弓 · ANGRY SLING 战绩速报', 480, 114);

  // Level title
  ctx.fillStyle = '#2b180b';
  ctx.font = '900 44px "Noto Sans SC", sans-serif';
  ctx.fillText(stats.levelName, 480, 174);

  // Draw 3 stars
  for (let i = 0; i < 3; i++) {
    const cx = 360 + i * 120;
    const cy = 248;
    const filled = i < stats.stars;
    drawCanvasStar(ctx, cx, cy, 42, 20, filled ? '#facc15' : '#d6c3a3', '#593317');
  }

  // Score hero readout
  ctx.fillStyle = '#b45309';
  ctx.font = '900 68px "JetBrains Mono", monospace';
  ctx.fillText(stats.totalScore.toLocaleString('en-US'), 480, 354);

  // Stats line
  ctx.fillStyle = '#593317';
  ctx.font = 'bold 22px "Noto Sans SC", sans-serif';
  ctx.fillText(
    `玩家：${playerName}   ·   消灭绿猪：${stats.pigsDefeated}/${stats.totalPigs}   ·   摧毁结构：${stats.blocksDestroyed} 块`,
    480,
    414
  );

  ctx.fillStyle = '#854d0e';
  ctx.font = '600 18px "Noto Sans SC", sans-serif';
  ctx.fillText('Box2D 物理弹射挑战 · 快来打破我的纪录！', 480, 456);

  return canvas.toDataURL('image/png');
}

function drawCanvasStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string,
  stroke: string
): void {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 4;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function buildShareSummaryText(stats: LevelRunStats, playerName: string): string {
  const starsText = '★'.repeat(stats.stars) + '☆'.repeat(3 - stats.stars);
  const url = typeof window !== 'undefined' ? window.location.origin : '';
  return `【怒鸟弹弓 · Angry Sling】${playerName} 在「${stats.levelName}」打出 ${stats.totalScore.toLocaleString()} 分 (${starsText})，消灭 ${stats.pigsDefeated}/${stats.totalPigs} 只绿猪，击碎 ${stats.blocksDestroyed} 块建筑！来挑战我的弹射纪录：${url}`;
}
