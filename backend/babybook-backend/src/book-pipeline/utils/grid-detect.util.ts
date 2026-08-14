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
    scanExtraLines(data, info.width, info.height, [CELL_W, CELL_W * 2], true, extraLineDetails);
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
