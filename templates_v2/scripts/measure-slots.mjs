// 测量模板 PNG 中 9 个红色占位区的精确几何数据 → 生成 slots.json
// 用法：node scripts/measure-slots.mjs <模板路径> [输出slots.json路径]
// 输出：每格红色区域的 x/y/w/h/宽高比，以及汇总统计
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = process.argv[2];
const OUT = process.argv[3];
if (!TEMPLATE || !fs.existsSync(TEMPLATE)) {
  console.error('用法：node scripts/measure-slots.mjs <模板路径> [输出slots.json路径]');
  process.exit(1);
}

// 先去掉 alpha 通道，保证 raw 数据是 RGB 三通道（否则带透明通道时像素偏移会算错）
const { data, info } = await sharp(TEMPLATE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
console.log(`模板: ${path.basename(TEMPLATE)}，尺寸 ${W}×${H}`);

const CELL_W = W / 3, CELL_H = H / 3;
// 严格匹配纯红占位区 (255,0,0)：阈值收紧以排除编号徽章、中文标题等偏红元素的干扰
const isRed = (r, g, b) => r > 245 && g < 30 && b < 30;

// 占位区是实心大矩形，文字/徽章/图标是细线条：
// 先按列统计红色像素数，取"接近全高"列的【最长连续区间】（排除文字区细红线、
// 以及被奶油卡片盖住的红矩形露出的窄边——dream_job 中列实测存在 4px 红边），
// 再在保留列内按行统计取最长连续区间，得到精确的【可见】占位区 bbox。
function longestRun(flags) {
  let best = null, start = -1;
  for (let i = 0; i <= flags.length; i++) {
    const on = i < flags.length && flags[i];
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      if (!best || i - start > best.end - best.start) best = { start, end: i };
      start = -1;
    }
  }
  return best; // end 为开区间
}

function measureCell(colStart, colEnd, rowStart, rowEnd) {
  const cellW = colEnd - colStart, cellH = rowEnd - rowStart;
  const colCount = new Array(cellW).fill(0);
  for (let x = 0; x < cellW; x++) {
    for (let y = 0; y < cellH; y++) {
      const i = ((rowStart + y) * W + (colStart + x)) * 3;
      if (isRed(data[i], data[i + 1], data[i + 2])) colCount[x]++;
    }
  }
  const colTh = cellH * 0.5; // 占位区列应有约 400 个红像素
  const colRun = longestRun(colCount.map((c) => c >= colTh));
  if (!colRun) return null;

  const rowCount = new Array(cellH).fill(0);
  for (let y = 0; y < cellH; y++) {
    for (let x = colRun.start; x < colRun.end; x++) {
      const i = ((rowStart + y) * W + (colStart + x)) * 3;
      if (isRed(data[i], data[i + 1], data[i + 2])) rowCount[y]++;
    }
  }
  const rowTh = (colRun.end - colRun.start) * 0.5;
  const rowRun = longestRun(rowCount.map((c) => c >= rowTh));
  if (!rowRun) return null;
  return {
    x: colStart + colRun.start,
    y: rowStart + rowRun.start,
    w: colRun.end - colRun.start,
    h: rowRun.end - rowRun.start,
  };
}

const slots = [];
const EXPAND = 24; // 搜索范围向外扩 24px：红区可能跨过 1/3 格边界（dream_job 左列实测跨 8px），
                   // 硬按 1/3 截断会把槽位宽度测小；相邻红区间隔 >300px，外扩不会误触
for (let row = 0; row < 3; row++) {
  for (let col = 0; col < 3; col++) {
    const rect = measureCell(
      Math.max(0, Math.floor(col * CELL_W) - EXPAND), Math.min(W, Math.floor((col + 1) * CELL_W) + EXPAND),
      Math.max(0, Math.floor(row * CELL_H) - EXPAND), Math.min(H, Math.floor((row + 1) * CELL_H) + EXPAND),
    );
    if (!rect) { console.log(`格子${row * 3 + col + 1}: 未找到红色区域`); continue; }
    slots.push({ cell: row * 3 + col + 1, ...rect, ratio: +(rect.w / rect.h).toFixed(4) });
  }
}

console.table(slots);
if (slots.length) {
  const avgRatio = slots.reduce((s, v) => s + v.ratio, 0) / slots.length;
  const avgW = Math.round(slots.reduce((s, v) => s + v.w, 0) / slots.length);
  const avgH = Math.round(slots.reduce((s, v) => s + v.h, 0) / slots.length);
  console.log(`平均槽位: ${avgW}×${avgH}，宽高比 ${avgRatio.toFixed(4)}`);
  if (OUT) {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({
      template: path.basename(TEMPLATE),
      templateSize: { w: W, h: H },
      avgSlot: { w: avgW, h: avgH, ratio: +avgRatio.toFixed(4) },
      slots,
    }, null, 2));
    console.log(`💾 slots.json 已保存: ${OUT}`);
  }
}
