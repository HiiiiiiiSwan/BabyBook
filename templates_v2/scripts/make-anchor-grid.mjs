// 生成网格锚定模板（方形 + 竖版）
// 竖版由来：实测 all-none.png 红色占位区 = 451×655（宽高比 0.6882）
//   → 竖版画布 1602×2328（3×3 每格 534×776，宽高比精确 0.6882）
//   → 总像素 3,729,456 满足豆包最低 3,686,400 限制
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BG = '#FBF3E9';

const VARIANTS = [
  { name: 'anchor-grid-brown6.png',    w: 1920, h: 1920, line: '#A08B76', width: 6 },
  { name: 'anchor-grid-white12.png',   w: 1920, h: 1920, line: '#FFFFFF', width: 12 },
  { name: 'anchor-grid-v-white12.png', w: 1602, h: 2328, line: '#FFFFFF', width: 12 },
  // 新版设计稿槽位实测 220×400（宽高比 0.55）→ 画布 1440×2622（每格 480×874，0.5492）
  { name: 'anchor-grid-v2-white12.png', w: 1440, h: 2622, line: '#FFFFFF', width: 12 },
];

const outDir = path.join(ROOT, 'assets');
fs.mkdirSync(outDir, { recursive: true });

for (const v of VARIANTS) {
  const cx = v.w / 3, cy = v.h / 3;
  const lines = [
    [cx, cx * 2].map((p) => `<rect x="${p - v.width / 2}" y="0" width="${v.width}" height="${v.h}" fill="${v.line}"/>`),
    [cy, cy * 2].map((p) => `<rect x="0" y="${p - v.width / 2}" width="${v.w}" height="${v.width}" fill="${v.line}"/>`),
  ].flat();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.w}" height="${v.h}">
  <rect width="${v.w}" height="${v.h}" fill="${BG}"/>
  ${lines.join('\n  ')}
</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(outDir, v.name));
  console.log(`✅ ${v.name}：${v.w}×${v.h}，单格 ${cx}×${cy}，线 ${v.line} ${v.width}px`);
}
