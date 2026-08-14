// 绘本合成 + 页图裁切 + 老版兼容图（移植自 templates_v2/scripts/compose-book.mjs 并扩展）
//
// composeBook：设计稿底图（2508×2508，含文字装饰）+ slots.json + 9 张 AI 格子照片
//   → cover 模式缩放贴入槽位（槽位与 AI 格子同为 0.55，几乎无裁切），文字区物理上不可能被遮挡。
// slicePages：按 836×836 标准网格硬切 full.png —— 设计稿每格内容自包含（左文字右照片槽 440×800
//   均在格内），硬切即得 9 张完整设计页。grid-compat 同理直接复用 full.png（老客户端硬切 836
//   恰好每格一张完整页）。
//   历史教训：「槽位中心 836 窗口」已否决——窗口以槽位（格内右半）为中心，左裁本格文字、右越界
//   伸入邻格文字区，真机验收 PDF 页与 compat 拼回双双错位重影。
//   （voronoi 中点切分更早否决：三列宽差 1023/830/655，均分拼回会拉伸变形 28%）

import sharp from 'sharp';
import {
  TEMPLATE_SIZE,
  PAGE_WINDOW,
  PAGE_JPEG_QUALITY,
  COMPAT_JPEG_QUALITY,
} from '../pipeline.constants';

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

// 按 836 标准网格硬切 9 张页图（顺序 cell-1~9，先行后列），输出 JPEG q90
// （PDF/打印质量足够，单张 ~200KB vs PNG ~900KB——服务器带宽小，下载提速 4 倍）
export async function slicePages(full: Buffer): Promise<Buffer[]> {
  const pages: Buffer[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const page = await sharp(full)
        .extract({
          left: col * PAGE_WINDOW,
          top: row * PAGE_WINDOW,
          width: PAGE_WINDOW,
          height: PAGE_WINDOW,
        })
        .jpeg({ quality: PAGE_JPEG_QUALITY })
        .toBuffer();
      pages.push(page);
    }
  }
  return pages;
}

// 老版客户端兼容图 = full.png 的 JPEG q88 重编码（2508 原尺寸，~2MB vs PNG 8.5MB）
// 老客户端硬切 836 每格恰好一张完整设计页；新客户端展示/保存相册也用它
export async function buildCompatJpeg(full: Buffer): Promise<Buffer> {
  return sharp(full).jpeg({ quality: COMPAT_JPEG_QUALITY }).toBuffer();
}
