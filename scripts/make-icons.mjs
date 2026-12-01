// Generates the Prime logo + app icons from one geometry.
// 24 ticks in a ring. The top-right quarter has 6 ticks; one is missing (1/6 = 17%).
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const INK = '#0E0E0E';
const RED = '#D62718';
const TICKS = 24;
const MISSING = 3; // the tick at 45 degrees

function ring({ rIn, rOut, w, color }) {
  let out = '';
  for (let i = 0; i < TICKS; i++) {
    if (i === MISSING) continue;
    const a = (i * 360) / TICKS;
    out += `<rect x="${50 - w / 2}" y="${50 - rOut}" width="${w}" height="${rOut - rIn}" fill="${color}" transform="rotate(${a} 50 50)"/>`;
  }
  return out;
}

const mark = (color) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${ring({ rIn: 30, rOut: 46, w: 4.4, color })}</svg>`;

// App icon: ink square, ring kept inside the maskable safe zone (radius 40).
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${INK}"/>${ring({ rIn: 21, rOut: 33, w: 3.3, color: RED })}</svg>`;

writeFileSync('public/icons/mark.svg', mark(RED));
writeFileSync('public/icons/icon.svg', icon);

const sizes = [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
];
for (const [name, size] of sizes) {
  await sharp(Buffer.from(icon), { density: 72 * (size / 100) * 2 })
    .resize(size, size)
    .png()
    .toFile(`public/icons/${name}`);
}
console.log('icons written');
