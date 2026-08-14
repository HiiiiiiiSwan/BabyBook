// 「AI生成」徽章水印去除（移植自 templates_v2/scripts/lib-watermark.mjs，沙盒验收定稿）
//
// 方案【逐列纵向插值修复】：
//   徽章药丸实测固定在全图 ≈(1290,2155) 起 260×110（抖动 ±15px 内）。
//   该区域上下内容天然纵向分层，把药丸矩形内每一列用 smoothstep 纵向插值重铺
//   （列顶/列底取界外干净像素），徽章结构被物理抹除，且分层内容过渡自然。
//   修复带是全平滑渐变 → 回注同强度颗粒消除「质感对比」。
// 配套前提：格子 9 prompt 已做构图规避（主体在上半部/圆柱凳遮挡），
//   徽章只落在纯色均匀区域（床单/凳面），列插值在纯色上天然无痕。

import sharp from 'sharp';
import { GRID_WIDTH, GRID_HEIGHT, PILL, WATERMARK_FEATHER } from '../pipeline.constants';

const GRAIN_REF = { x: PILL.x + 30, y: PILL.y + PILL.h + 8, w: PILL.w - 60, h: 20 }; // 下方干净条带

export interface WatermarkResult {
  output: Buffer; // 去除后的 PNG buffer（尺寸不符时为原样输入）
  removed: boolean; // false = 尺寸 ≠1602×2328 跳过（调用方记 warn）
}

export async function removeWatermark(image: Buffer): Promise<WatermarkResult> {
  const W = GRID_WIDTH,
    H = GRID_HEIGHT;
  const meta = await sharp(image).metadata();
  if (meta.width !== W || meta.height !== H) {
    return { output: image, removed: false };
  }
  const orig = await sharp(image).removeAlpha().raw().toBuffer();
  const buf = Buffer.from(orig);

  // 1) 逐列 smoothstep 纵向插值：列内徽章结构被整体重铺
  const y0 = PILL.y - 1,
    y1 = PILL.y + PILL.h; // 界外参考行
  for (let x = PILL.x; x < PILL.x + PILL.w; x++) {
    const topJ = (y0 * W + x) * 3,
      botJ = (y1 * W + x) * 3;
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
  for (let x = PILL.x; x < PILL.x + PILL.w; x++) {
    const dl = x - PILL.x,
      dr = PILL.x + PILL.w - 1 - x;
    const edge = Math.min(dl, dr);
    if (edge >= WATERMARK_FEATHER) continue;
    const keep = (edge + 1) / (WATERMARK_FEATHER + 1); // 越靠边界越多保留原图
    for (let y = PILL.y; y < PILL.y + PILL.h; y++) {
      const j = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) {
        buf[j + c] = Math.round(buf[j + c] * (1 - keep) + orig[j + c] * keep);
      }
    }
  }
  // 3) 颗粒回注：修复带是完美平滑渐变，与底层细颗粒形成质感差 → 回注 N(0,σ)
  const b15 = await sharp(buf, { raw: { width: W, height: H, channels: 3 } })
    .blur(1.5)
    .raw()
    .toBuffer();
  let gSum = 0,
    gSq = 0,
    gN = 0;
  for (let y = GRAIN_REF.y; y < Math.min(H - 1, GRAIN_REF.y + GRAIN_REF.h); y++) {
    for (let x = GRAIN_REF.x; x < GRAIN_REF.x + GRAIN_REF.w; x++) {
      const j = (y * W + x) * 3;
      const hi = buf[j] - b15[j] + (buf[j + 1] - b15[j + 1]) + (buf[j + 2] - b15[j + 2]);
      gSum += hi / 3;
      gSq += (hi / 3) * (hi / 3);
      gN++;
    }
  }
  const gMean = gSum / gN;
  const gSigma = Math.max(1.2, Math.sqrt(Math.max(0.5, gSq / gN - gMean * gMean)));
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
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
  const output = await sharp(buf, { raw: { width: W, height: H, channels: 3 } })
    .png()
    .toBuffer();
  return { output, removed: true };
}
