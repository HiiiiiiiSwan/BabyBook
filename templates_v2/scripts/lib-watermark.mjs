// 「AI生成」徽章水印去除（豆包强制水印，实测固定在成图右下角同一位置）
//
// 最终方案【逐列纵向插值修复】：
//   徽章药丸（圆角矩形+文字）实测固定在全图 ≈(1290,2155) 起 260×110（抖动 ±15px 内）。
//   该区域的上下内容天然是【纵向分层】的（上方脚/阴影 → 下方床单），
//   把药丸矩形内每一列用 smoothstep 纵向插值重铺（列顶/列底取界外干净像素），
//   徽章结构被物理抹除 100%，且纵向分层内容（脚缘、阴影缝、床单）过渡自然。
//   修复带是全平滑渐变 → 回注同强度颗粒消除「质感对比」（平滑文字可读问题）。
// 弃用的前序方案（记录在 MILESTONE2-NOTES.md）：
//   跨图中位数模板（位置抖动稀释）、匹配滤波（内容假峰）、α 迭代逆运算（基线污染残影）

import sharp from 'sharp';
import path from 'node:path';

// 徽章药丸矩形（1602×2328 全图坐标）：实测 (1290,2155) 起 ≈260×110，外扩安全边距
const PILL = { x: 1288, y: 2148, w: 264, h: 122 };
const GRAIN_REF = { x: PILL.x + 30, y: PILL.y + PILL.h + 8, w: PILL.w - 60, h: 20 }; // 下方干净床单条带

// 对一张 1602×2328 全图去水印，写回 outPath
export async function removeWatermark(imgPath, outPath = imgPath) {
  const W = 1602, H = 2328;
  const meta = await sharp(imgPath).metadata();
  if (meta.width !== W || meta.height !== H) {
    console.log(`   ⚠️ ${path.basename(imgPath)} 尺寸 ${meta.width}×${meta.height} ≠ ${W}×${H}，跳过水印去除`);
    return false;
  }
  const orig = await sharp(imgPath).removeAlpha().raw().toBuffer();
  const buf = Buffer.from(orig);

  // 1) 逐列 smoothstep 纵向插值：列内徽章结构被整体重铺
  const y0 = PILL.y - 1, y1 = PILL.y + PILL.h; // 界外参考行
  for (let x = PILL.x; x < PILL.x + PILL.w; x++) {
    const topJ = (y0 * W + x) * 3, botJ = (y1 * W + x) * 3;
    for (let y = PILL.y; y < PILL.y + PILL.h; y++) {
      const t = (y - PILL.y + 1) / (PILL.h + 1);
      const ts = t * t * (3 - 2 * t); // smoothstep：两端导数为 0，接缝平滑
      const j = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) {
        buf[j + c] = Math.round(orig[topJ + c] * (1 - ts) + orig[botJ + c] * ts);
      }
    }
  }
  // 2) 左右边缘羽化：靠边界 10px 列与原图按斜坡混合，消除纵向切割感
  const FEATHER = 10;
  for (let x = PILL.x; x < PILL.x + PILL.w; x++) {
    const dl = x - PILL.x, dr = PILL.x + PILL.w - 1 - x;
    const edge = Math.min(dl, dr);
    if (edge >= FEATHER) continue;
    const keep = (edge + 1) / (FEATHER + 1); // 越靠边界越多保留原图
    for (let y = PILL.y; y < PILL.y + PILL.h; y++) {
      const j = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) {
        buf[j + c] = Math.round(buf[j + c] * (1 - keep) + orig[j + c] * keep);
      }
    }
  }
  // 3) 颗粒回注：修复带是完美平滑渐变，与床单细颗粒形成质感差 → 回注 N(0,σ)
  const b15 = await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).blur(1.5).raw().toBuffer();
  let gSum = 0, gSq = 0, gN = 0;
  for (let y = GRAIN_REF.y; y < Math.min(H - 1, GRAIN_REF.y + GRAIN_REF.h); y++) {
    for (let x = GRAIN_REF.x; x < GRAIN_REF.x + GRAIN_REF.w; x++) {
      const j = (y * W + x) * 3;
      const hi = (buf[j] - b15[j]) + (buf[j + 1] - b15[j + 1]) + (buf[j + 2] - b15[j + 2]);
      gSum += hi / 3; gSq += (hi / 3) * (hi / 3); gN++;
    }
  }
  const gMean = gSum / gN;
  const gSigma = Math.max(1.2, Math.sqrt(Math.max(0.5, gSq / gN - gMean * gMean)));
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gauss = () => (rand() + rand() + rand() + rand() - 2) * 1.732; // ≈N(0,1)
  for (let y = PILL.y; y < PILL.y + PILL.h; y++) {
    for (let x = PILL.x; x < PILL.x + PILL.w; x++) {
      const j = (y * W + x) * 3;
      const noise = gauss() * gSigma;
      for (let c = 0; c < 3; c++) {
        buf[j + c] = Math.max(0, Math.min(255, Math.round(buf[j + c] + noise)));
      }
    }
  }
  console.log(`   药丸修复 (${PILL.x},${PILL.y}) ${PILL.w}×${PILL.h}，颗粒 σ=${gSigma.toFixed(1)}`);
  await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outPath);
  return true;
}
