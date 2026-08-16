// 九宫格分隔线检测 + 裁格（移植自 templates_v2/scripts/validate-grid-vertical.mjs）
//
// 背景：AI 做不到像素级对齐但能做到结构对齐——白色 12px 分隔线是裁剪的唯一可靠锚点，
// 线漂移实测 ±0~35px，禁止固定坐标硬裁。
// 多线（AI 在格内多画横贯白线）检测裁剪救不了（4 主线都对、多线留在格内），
// 必须检出后触发重新生成。

import sharp from 'sharp';
import {
  GRID_WIDTH,
  GRID_HEIGHT,
  CELL_W,
  CELL_H,
  INSET,
  SCAN_RANGE,
  LINE_TOL,
  MIN_LINE_SCORE,
  EXTRA_LINE_SCORE,
  EXTRA_LINE_MIN_RUN,
  EXTRA_LINE_MIN_DIST,
} from '../pipeline.constants';

const LINE_RGB = { r: 0xff, g: 0xff, b: 0xff };

export interface LineHit {
  pos: number;
  score: number;
}

export interface GridLines {
  v1: LineHit;
  v2: LineHit;
  h1: LineHit;
  h2: LineHit;
}

export interface GridCheckResult {
  normalized: Buffer; // 统一缩放到 1602×2328 的 PNG（裁格输入）
  lines: GridLines;
  missingLines: number; // 得分 <0.8 的线数（0 = 结构合格）
  extraLines: number; // 期望 4 线之外的横贯白线数（0 = 结构合格）
  extraLineDetails: string[]; // 多线位置描述（日志用）
}

function isWhite(data: Buffer, i: number): boolean {
  return (
    Math.abs(data[i] - LINE_RGB.r) <= LINE_TOL &&
    Math.abs(data[i + 1] - LINE_RGB.g) <= LINE_TOL &&
    Math.abs(data[i + 2] - LINE_RGB.b) <= LINE_TOL
  );
}

function detectLine(
  data: Buffer,
  imgW: number,
  imgH: number,
  expected: number,
  isVertical: boolean,
): LineHit {
  const step = 4;
  let best: LineHit = { pos: expected, score: 0 };
  for (let d = -SCAN_RANGE; d <= SCAN_RANGE; d++) {
    const p = expected + d;
    if (p < 0 || p >= (isVertical ? imgW : imgH)) continue;
    let hits = 0,
      total = 0;
    for (let q = 0; q < (isVertical ? imgH : imgW); q += step) {
      const i = isVertical ? (q * imgW + p) * 3 : (p * imgW + q) * 3;
      if (isWhite(data, i)) hits++;
      total++;
    }
    const score = hits / total;
    if (score > best.score) best = { pos: p, score };
  }
  return best;
}

// 全图扫描「多余白线」：期望线之外任何横贯/纵贯全图的白线
// （得分>0.7、连续≥3 个采样点≈6px 宽）都是 AI 多画的。
// 注 1：格内局部白线（凳面交界等）不横贯全图，得分远低于 0.7，不会误报。
// 注 2：画布边缘 20px 内不扫——AI 偶尔沿四边画边框线（v4-baby1 实测 @6/@2320），
//   必然被 INSET=18 裁格内缩裁掉、不进格子内容，不属于结构问题。
const EDGE_EXCLUDE = 20;

// ============ 格内横线扫描 ============
// 背景：cc45be6b 单实测，AI 在 6 个格子的同一相对高度（格内约 56% 处、肩颈位置）
// 各画了一条横贯单格的白色分割带——只占一格宽，全图扫描得分被稀释到 0.7 阈值以下而漏检。
// 格内带实测特征（JPEG 页图，PNG 原图只会更白更粗）：
//   page-1 带高 11px 峰值 0.86、page-2 带高 4px 峰值 0.61、page-9 带高 6px 峰值 0.68，
//   带上下 20px 处行占比均 ≤0.47（夹在内容中间）；正常格（page-5）与凳面/版式区不误报。
// 误报排除：
// - 格顶/格底 60px 不扫——浅暖棚拍背景、格9 床单/凳面留白是正常大片浅色，
//   且这些区域行上下相邻行同为浅色，「上下有内容」条件天然排除；
// - 白色衣服（白大褂/宇航服）区域内行上下同为白色，同样被上下文条件排除。
const CELL_LINE_SCORE = 0.55; // 格内白色带行占比阈值（实测最淡白线 0.61，留 0.06 余量）
const CELL_LINE_MIN_RUN = 2; // 连续≥2 个采样点（step=2 → 带高≥4px）
const CELL_LINE_CTX_GAP = 20; // 上下文采样距离（带上下 20px 处）
const CELL_LINE_CTX_MAX = 0.55; // 上下文行占比上限（低于此值视为"有内容"）
const CELL_EDGE = 60; // 格内顶/底排除区
const CELL_SIDE = 24; // 格内左/右排除区（避开分隔线）

function scanCellInnerLines(
  data: Buffer,
  imgW: number,
  imgH: number,
  details: string[],
): number {
  let extra = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const x0 = Math.round(c * CELL_W) + CELL_SIDE;
      const x1 = Math.round((c + 1) * CELL_W) - CELL_SIDE;
      const y0 = Math.round(r * CELL_H) + CELL_EDGE;
      const y1 = Math.round((r + 1) * CELL_H) - CELL_EDGE;

      const ratioAt = (y: number): number => {
        let hits = 0,
          total = 0;
        for (let x = x0; x < x1; x += 2) {
          const i = (y * imgW + x) * 3;
          if (isWhite(data, i)) hits++;
          total++;
        }
        return hits / total;
      };

      // 收集格内逐行白色占比，找「夹在内容中间的连续白色带」
      const whiteRows: { y: number; white: boolean }[] = [];
      for (let y = y0; y <= y1; y += 2) {
        whiteRows.push({ y, white: ratioAt(y) > CELL_LINE_SCORE });
      }
      let run: number[] = [];
      for (let k = 0; k <= whiteRows.length; k++) {
        if (k < whiteRows.length && whiteRows[k].white) {
          run.push(whiteRows[k].y);
          continue;
        }
        if (run.length >= CELL_LINE_MIN_RUN) {
          const bandTop = run[0];
          const bandBottom = run[run.length - 1];
          const above = ratioAt(Math.max(y0, bandTop - CELL_LINE_CTX_GAP));
          const below = ratioAt(Math.min(y1, bandBottom + CELL_LINE_CTX_GAP));
          if (above < CELL_LINE_CTX_MAX && below < CELL_LINE_CTX_MAX) {
            extra++;
            details.push(
              `格${r * 3 + c + 1}内横线 @y${Math.round((bandTop + bandBottom) / 2)}（高 ${bandBottom - bandTop + 2}px）`,
            );
          }
        }
        run = [];
      }
    }
  }
  return extra;
}
function scanExtraLines(
  data: Buffer,
  imgW: number,
  imgH: number,
  expectedPositions: number[],
  isVertical: boolean,
  details: string[],
): number {
  const span = isVertical ? imgW : imgH; // 线方向上的扫描范围
  const length = isVertical ? imgH : imgW; // 线的长度
  const on: { p: number; white: boolean }[] = [];
  for (let p = EDGE_EXCLUDE; p < span - EDGE_EXCLUDE; p += 2) {
    let hits = 0,
      total = 0;
    for (let q = 0; q < length; q += 4) {
      const i = isVertical ? (q * imgW + p) * 3 : (p * imgW + q) * 3;
      if (isWhite(data, i)) hits++;
      total++;
    }
    on.push({ p, white: hits / total > EXTRA_LINE_SCORE });
  }
  let extra = 0;
  let run: number[] = [];
  for (let k = 0; k <= on.length; k++) {
    if (k < on.length && on[k].white) {
      run.push(on[k].p);
      continue;
    }
    if (run.length >= EXTRA_LINE_MIN_RUN) {
      const center = run[Math.floor(run.length / 2)];
      if (expectedPositions.every((e) => Math.abs(center - e) > EXTRA_LINE_MIN_DIST)) {
        extra++;
        details.push(
          `多余${isVertical ? '竖' : '横'}线 @${center}（宽 ${run[run.length - 1] - run[0]}px）`,
        );
      }
    }
    run = [];
  }
  return extra;
}

// 检测 4 条分隔线 + 多线扫描。输入任意尺寸的 AI 原图（内部统一缩放到 1602×2328）。
export async function checkGrid(image: Buffer): Promise<GridCheckResult> {
  const normalized = await sharp(image)
    .resize(GRID_WIDTH, GRID_HEIGHT, { fit: 'fill' })
    .removeAlpha()
    .png()
    .toBuffer();
  const { data, info } = await sharp(normalized)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lines: GridLines = {
    v1: detectLine(data, info.width, info.height, CELL_W, true),
    v2: detectLine(data, info.width, info.height, CELL_W * 2, true),
    h1: detectLine(data, info.width, info.height, CELL_H, false),
    h2: detectLine(data, info.width, info.height, CELL_H * 2, false),
  };
  const extraLineDetails: string[] = [];
  const extraLines =
    scanExtraLines(data, info.width, info.height, [CELL_H, CELL_H * 2], false, extraLineDetails) +
    scanExtraLines(data, info.width, info.height, [CELL_W, CELL_W * 2], true, extraLineDetails) +
    scanCellInnerLines(data, info.width, info.height, extraLineDetails);
  const missingLines = Object.values(lines).filter((l) => l.score < MIN_LINE_SCORE).length;

  return { normalized, lines, missingLines, extraLines, extraLineDetails };
}

// 按检测线位裁 9 格（INSET 内缩），返回 9 张 PNG buffer（顺序 cell-1~9，先行后列）。
// 得分不足的线回退默认位置（仅在不触发重试的放行策略下才会用到）。
export async function cropCells(normalized: Buffer, lines: GridLines): Promise<Buffer[]> {
  const xs = [
    0,
    lines.v1.score >= MIN_LINE_SCORE ? lines.v1.pos : CELL_W,
    lines.v2.score >= MIN_LINE_SCORE ? lines.v2.pos : CELL_W * 2,
    GRID_WIDTH,
  ];
  const ys = [
    0,
    lines.h1.score >= MIN_LINE_SCORE ? lines.h1.pos : CELL_H,
    lines.h2.score >= MIN_LINE_SCORE ? lines.h2.pos : CELL_H * 2,
    GRID_HEIGHT,
  ];
  const cells: Buffer[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cell = await sharp(normalized)
        .extract({
          left: Math.round(xs[c]) + INSET,
          top: Math.round(ys[r]) + INSET,
          width: Math.round(xs[c + 1] - xs[c]) - INSET * 2,
          height: Math.round(ys[r + 1] - ys[r]) - INSET * 2,
        })
        .png()
        .toBuffer();
      cells.push(cell);
    }
  }
  return cells;
}
