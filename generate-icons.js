/**
 * generate-icons.js
 *
 * Run this script ONCE with Node.js to generate the PNG icon files
 * required by manifest.json. It uses the `canvas` npm package.
 *
 * Usage:
 *   npm install canvas   (or: node --experimental-vm-modules)
 *   node generate-icons.js
 *
 * Alternatively, just use any 16x16, 48x48, 128x128 PNG images
 * and name them icons/icon16.png, icons/icon48.png, icons/icon128.png
 *
 * ------- QUICKSTART WITHOUT NODE ----------------------------------------
 * 1. Open icons/draw-icons.html in Chrome (file://)
 * 2. It will download the three PNG files automatically
 * 3. Move them into the icons/ folder
 * ------------------------------------------------------------------------
 */

const { createCanvas } = require('canvas');
const fs = require('fs');
const path = require('path');

const SIZES = [16, 48, 128];

SIZES.forEach(size => {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  drawIcon(ctx, size);
  const buffer = canvas.toBuffer('image/png');
  const outPath = path.join(__dirname, 'icons', `icon${size}.png`);
  fs.writeFileSync(outPath, buffer);
  console.log(`Created ${outPath}`);
});

function drawIcon(ctx, size) {
  const s = size;
  const bg = '#0b0f19';
  const teal = '#14b8a6';

  // Background
  ctx.fillStyle = bg;
  roundRect(ctx, 0, 0, s, s, s * 0.18);
  ctx.fill();

  // Envelope body
  ctx.strokeStyle = teal;
  ctx.lineWidth = Math.max(1, s * 0.085);
  ctx.lineJoin = 'round';
  const pad = s * 0.15;
  roundRect(ctx, pad, s * 0.25, s - pad * 2, s * 0.5, s * 0.08);
  ctx.stroke();

  // Envelope flap / V shape
  ctx.beginPath();
  ctx.moveTo(pad, s * 0.27);
  ctx.lineTo(s / 2, s * 0.52);
  ctx.lineTo(s - pad, s * 0.27);
  ctx.strokeStyle = teal;
  ctx.lineWidth = Math.max(1, s * 0.08);
  ctx.stroke();

  if (size >= 48) {
    // Checkmark badge (bottom right)
    const cx = s * 0.72, cy = s * 0.70, r = s * 0.18;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = teal;
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.stroke();

    // Check
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.45, cy);
    ctx.lineTo(cx - r * 0.1, cy + r * 0.4);
    ctx.lineTo(cx + r * 0.5, cy - r * 0.35);
    ctx.strokeStyle = teal;
    ctx.lineWidth = Math.max(1, s * 0.07);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
