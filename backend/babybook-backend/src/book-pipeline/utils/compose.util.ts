// 绘本合成 + 页图裁切 + 老版兼容图（移植自 templates_v2/scripts/compose-book.mjs 并扩展）
//
// composeBook：设计稿底图（2508×2508，含文字装饰）+ slots.json + 9 张 AI 格子照片
//   → cover 模式缩放贴入槽位（槽位与 AI 格子同为 0.55，几乎无裁切），文字区物理上不可能被遮挡。
// slicePages：以槽位中心居中裁 836×836 方形窗口（clamp 到图边界）——槽位 440×800 必然完整，
//   页图正方形无变形，且与 buildGridCompat 共用同一份裁切（老客户端硬切 836 恰好每格一张完整页）。
//   （voronoi 中点切分已否决：三列宽差 1023/830/655，均分拼回会拉伸变形 28%）

import sharp from 'sharp';
import { TEMPLATE_SIZE, PAGE_WINDOW } from '../pipeline.constants';

export interface Slot {
  cell: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SlotsFile {
  template: string;
  templateSize: { w: number; h: number };
  slots: Slot[];
}

export interface ComposeResult {
  full: Buffer; // 2508×2508 合成整图 PNG
  redPct: number; // 残留纯红像素占比（%），>阈值说明有槽位没贴上
}

// cells 顺序 = cell-1~9（cropCells 输出顺序），按 slot.cell 索引贴入
export async function composeBook(
  templatePath: string,
  slots: Slot[],
  cells: Buffer[],
): Promise<ComposeResult> {
  const composites: sharp.OverlayOptions[] = [];
  for (const slot of slots) {
    const cell = cells[slot.cell - 1];
    if (!cell) throw new Error(`缺少格子 ${slot.cell} 的照片`);
    // cover 模式：照片缩放到恰好填满槽位（宽高比一致时等于纯缩放，无裁切）
    const buf = await sharp(cell).resize(slot.w, slot.h, { fit: 'cover' }).png().toBuffer();
    composites.push({ input: buf, left: slot.x, top: slot.y });
  }
  const full = await sharp(templatePath).composite(composites).png().toBuffer();

  // 自检：合成后不应再有大面积纯红（占位区都应被照片覆盖）
  const { data } = await sharp(full).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let redCount = 0;
  for (let i = 0; i < data.length; i += 3 * 16) {
    // 抽样
    if (data[i] > 245 && data[i + 1] < 30 && data[i + 2] < 30) redCount++;
  }
  const sampled = Math.floor(data.length / (3 * 16));
  const redPct = (redCount / sampled) * 100;
  return { full, redPct };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// 9 张页图（836×836 方形窗口，中心 = 槽位中心），顺序 cell-1~9
export async function slicePages(full: Buffer, slots: Slot[]): Promise<Buffer[]> {
  const half = PAGE_WINDOW / 2;
  const max = TEMPLATE_SIZE - PAGE_WINDOW;
  const sorted = [...slots].sort((a, b) => a.cell - b.cell);
  const pages: Buffer[] = [];
  for (const slot of sorted) {
    const cx = slot.x + slot.w / 2;
    const cy = slot.y + slot.h / 2;
    const page = await sharp(full)
      .extract({
        left: clamp(Math.round(cx - half), 0, max),
        top: clamp(Math.round(cy - half), 0, max),
        width: PAGE_WINDOW,
        height: PAGE_WINDOW,
      })
      .png()
      .toBuffer();
    pages.push(page);
  }
  return pages;
}

// 老版客户端兼容图：9 张页图按 3×3 顺序拼回 2508×2508
// （老客户端对整图硬切 836 后，每格恰好是一张完整设计页，零感知）
export async function buildGridCompat(pages: Buffer[]): Promise<Buffer> {
  if (pages.length !== 9) throw new Error(`页图数量应为 9，实际 ${pages.length}`);
  const composites: sharp.OverlayOptions[] = pages.map((buf, i) => ({
    input: buf,
    left: (i % 3) * PAGE_WINDOW,
    top: Math.floor(i / 3) * PAGE_WINDOW,
  }));
  return sharp({
    create: {
      width: TEMPLATE_SIZE,
      height: TEMPLATE_SIZE,
      channels: 3,
      background: '#FFF9F2',
    },
  })
    .composite(composites)
    .png()
    .toBuffer();
}
