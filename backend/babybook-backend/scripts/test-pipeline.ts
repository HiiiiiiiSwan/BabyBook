// 模板 v2 管线离线验证脚本（绕过支付/队列，直调 util 纯函数层）
//
// 用法：
//   npx ts-node scripts/test-pipeline.ts --from-image <AI原图路径> --book <bookKey> --out <输出目录>
//
// 示例：
//   # 三本验收版原图全流程（去水印→检测→裁格→合成→页图→compat）
//   npx ts-node scripts/test-pipeline.ts --from-image ../../templates_v2/preview/v4-baby1/full.png --book self_intro --out /tmp/pipeline-self
//   # 废片验证结构检测（cr6 缺线 / cr8 多线，应报 missingLines>0 或 extraLines>0）
//   npx ts-node scripts/test-pipeline.ts --from-image ../../templates_v2/preview/cr6-baby1/full.png --book color_recognition --out /tmp/pipeline-cr6

import * as fs from 'fs';
import * as path from 'path';
import { removeWatermark } from '../src/book-pipeline/utils/watermark.util';
import { checkGrid, cropCells } from '../src/book-pipeline/utils/grid-detect.util';
import {
  composeBook,
  slicePages,
  buildGridCompat,
  SlotsFile,
} from '../src/book-pipeline/utils/compose.util';
import { resolveBookKey, BookKey } from '../src/common/book-keys';
import {
  bookDesignPath,
  bookSlotsPath,
  resolveBookTemplatesDir,
} from '../src/book-pipeline/utils/asset-paths.util';
import { MIN_LINE_SCORE, CELL_W, CELL_H, RED_WARN_PCT } from '../src/book-pipeline/pipeline.constants';

function arg(name: string): string | null {
  const eq = process.argv.find((v) => v.startsWith(`--${name}=`));
  if (eq) return eq.split('=')[1];
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  return null;
}

async function main() {
  const fromImage = arg('from-image');
  const book = arg('book') || 'self_intro';
  const outDir = arg('out') || '/tmp/pipeline-test';
  if (!fromImage) {
    console.error('缺少 --from-image <AI原图路径>');
    process.exit(1);
  }

  // --book 接受 bookKey（self_intro）或 bookId（Book001）
  const bookKey: BookKey = book.startsWith('Book') ? resolveBookKey(book) : (book as BookKey);
  const templatesDir = resolveBookTemplatesDir();
  console.log(`📁 模板目录: ${templatesDir}`);
  console.log(`📖 绘本: ${bookKey}（设计稿 ${bookDesignPath(bookKey)}）`);

  const slotsData: SlotsFile = JSON.parse(fs.readFileSync(bookSlotsPath(bookKey), 'utf8'));
  console.log(`📐 槽位 ${slotsData.slots.length} 个，模板 ${slotsData.templateSize.w}×${slotsData.templateSize.h}`);

  const raw = fs.readFileSync(fromImage);
  fs.mkdirSync(outDir, { recursive: true });

  // 1) 去水印
  const wm = await removeWatermark(raw);
  console.log(`🧹 去水印: ${wm.removed ? '已执行' : '跳过（尺寸≠1602×2328）'}`);
  fs.writeFileSync(path.join(outDir, 'nowm.png'), wm.output);

  // 2) 结构检测
  const check = await checkGrid(wm.output);
  const scores = Object.fromEntries(
    Object.entries(check.lines).map(([k, v]) => [k, +v.score.toFixed(3)]),
  );
  const drift = {
    v1: check.lines.v1.score >= MIN_LINE_SCORE ? check.lines.v1.pos - CELL_W : null,
    v2: check.lines.v2.score >= MIN_LINE_SCORE ? check.lines.v2.pos - CELL_W * 2 : null,
    h1: check.lines.h1.score >= MIN_LINE_SCORE ? check.lines.h1.pos - CELL_H : null,
    h2: check.lines.h2.score >= MIN_LINE_SCORE ? check.lines.h2.pos - CELL_H * 2 : null,
  };
  console.log(`📐 线得分 ${JSON.stringify(scores)}，漂移 ${JSON.stringify(drift)}`);
  console.log(
    `🔎 结构判定: 缺线 ${check.missingLines}，多线 ${check.extraLines}` +
      (check.extraLineDetails.length ? `（${check.extraLineDetails.join('；')}）` : ''),
  );
  if (check.missingLines + check.extraLines > 0) {
    console.log('❌ 结构不合格（生产上会触发重新生成），本次仍继续走完流程仅供调参');
  }

  // 3) 裁格
  const cells = await cropCells(check.normalized, check.lines);
  const cellsDir = path.join(outDir, 'cells');
  fs.mkdirSync(cellsDir, { recursive: true });
  for (let i = 0; i < cells.length; i++) {
    fs.writeFileSync(path.join(cellsDir, `cell-${i + 1}.png`), cells[i]);
  }
  console.log(`✂️ 裁格 ${cells.length} 张 → cells/`);

  // 4) 合成整图
  const { full, redPct } = await composeBook(bookDesignPath(bookKey), slotsData.slots, cells);
  fs.writeFileSync(path.join(outDir, 'full.png'), full);
  console.log(
    `🖼️ 合成 full.png（${(full.length / 1024 / 1024).toFixed(2)} MB），残留红 ${redPct.toFixed(2)}%` +
      (redPct > RED_WARN_PCT ? ' ⚠️ 超阈值！' : ' ✓'),
  );

  // 5) 页图 + 兼容图
  const pages = await slicePages(full, slotsData.slots);
  for (let i = 0; i < pages.length; i++) {
    fs.writeFileSync(path.join(outDir, `page-${i + 1}.png`), pages[i]);
  }
  const compat = await buildGridCompat(pages);
  fs.writeFileSync(path.join(outDir, 'grid-compat.png'), compat);
  console.log(`📄 页图 ${pages.length} 张 + grid-compat.png 完成`);

  console.log(`\n✅ 全流程完成 → ${outDir}`);
}

main().catch((err) => {
  console.error('❌ 失败:', err);
  process.exit(1);
});
