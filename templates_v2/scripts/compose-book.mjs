// 端到端合成 demo：模板底图 + slots.json + 9 张 AI 照片 → 最终绘本图
//
// 用法：node scripts/compose-book.mjs <模板PNG> <slots.json> <照片目录> <输出PNG>
// 示例：node scripts/compose-book.mjs design/self_intro.png design/self_intro.slots.json \
//         preview/v3-baby2/cells preview/final-self-intro-baby2.png
//
// 原理：照片按 cover 模式缩放至槽位尺寸（槽位与 AI 格子同为 0.55，几乎无裁切），
//       精确贴入槽位坐标覆盖红色占位区；文字区在槽位之外，物理上不可能被遮挡。
//
// 注意：照片目录应来自「去水印后」的裁格（validate-grid-vertical.mjs 已内置
//       α 模板逆运算去除右下角「AI生成」徽章，见 scripts/lib-watermark.mjs）。

import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [templatePath, slotsPath, cellsDir, outPath] = process.argv.slice(2);
if (!templatePath || !slotsPath || !cellsDir || !outPath) {
  console.error('用法：node scripts/compose-book.mjs <模板PNG> <slots.json> <照片目录> <输出PNG>');
  process.exit(1);
}

const slotsData = JSON.parse(fs.readFileSync(slotsPath, 'utf8'));
console.log(`📖 模板: ${templatePath}（${slotsData.templateSize.w}×${slotsData.templateSize.h}）`);
console.log(`🖼️  照片目录: ${cellsDir}`);

const composites = [];
for (const slot of slotsData.slots) {
  const cellPath = path.join(cellsDir, `cell-${slot.cell}.png`);
  if (!fs.existsSync(cellPath)) {
    console.error(`❌ 缺少照片: ${cellPath}`);
    process.exit(1);
  }
  // cover 模式：照片缩放到恰好填满槽位（宽高比一致时等于纯缩放，无裁切）
  const buf = await sharp(cellPath)
    .resize(slot.w, slot.h, { fit: 'cover' })
    .png()
    .toBuffer();
  composites.push({ input: buf, left: slot.x, top: slot.y });
  console.log(`   格子${slot.cell}: 槽位(${slot.x},${slot.y}) ${slot.w}×${slot.h} ← cell-${slot.cell}.png`);
}

const final = await sharp(templatePath)
  .composite(composites)
  .png()
  .toBuffer();

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, final);
const sizeMB = (final.length / 1024 / 1024).toFixed(2);
console.log(`\n✅ 合成完成: ${outPath}（${sizeMB} MB）`);

// 自检：合成后图中不应再有大面积纯红（说明占位区都被照片覆盖了）
const { data, info } = await sharp(outPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
let redCount = 0;
for (let i = 0; i < data.length; i += 3 * 16) { // 抽样
  if (data[i] > 245 && data[i + 1] < 30 && data[i + 2] < 30) redCount++;
}
const sampled = Math.floor(data.length / (3 * 16));
const redPct = ((redCount / sampled) * 100).toFixed(2);
console.log(`🔍 残留纯红像素占比: ${redPct}%（应接近 0%，否则有槽位没贴上）`);
