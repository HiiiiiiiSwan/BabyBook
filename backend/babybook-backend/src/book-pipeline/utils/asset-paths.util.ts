// 模板 v2 资源目录定位（多候选探测，沿用 getTemplatePath 模式泛化）
//
// 目录结构（唯一事实源 = 仓库根 templates_v2/）：
//   design/{bookKey}.png + {bookKey}.slots.json   2508×2508 设计稿 + 槽位
//   assets/anchor-grid-v-white12.png              AI 输入锚定模板（白色 12px 网格）
//   mock/{bookKey}.jpg                            mock 模式 AI 原图（验收版 run 产物）

import * as fs from 'fs';
import * as path from 'path';
import { BookKey } from '../../common/book-keys';

let cachedDir: string | null = null;

// 按序探测模板根目录：
// 1. env BOOK_TEMPLATES_DIR（显式覆盖，运维逃生门）
// 2. {cwd}/book-templates           —— Docker 生产镜像（/app/book-templates）
// 3. {cwd}/../../templates_v2       —— 本地开发（backend/babybook-backend → 仓库根）
// 4. {__dirname}/../../../../templates_v2 —— dist 运行兜底
export function resolveBookTemplatesDir(): string {
  if (cachedDir) return cachedDir;
  const candidates = [
    process.env.BOOK_TEMPLATES_DIR,
    path.join(process.cwd(), 'book-templates'),
    path.join(process.cwd(), '..', '..', 'templates_v2'),
    path.join(__dirname, '..', '..', '..', '..', 'templates_v2'),
  ].filter((p): p is string => !!p);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'design')) && fs.existsSync(path.join(dir, 'assets'))) {
      cachedDir = dir;
      return dir;
    }
  }
  throw new Error(
    `未找到模板 v2 资源目录（探测: ${candidates.join(' | ')}），` +
      `请设置 BOOK_TEMPLATES_DIR 或确认 templates_v2 已打包`,
  );
}

export function bookDesignPath(bookKey: BookKey): string {
  return path.join(resolveBookTemplatesDir(), 'design', `${bookKey}.png`);
}

export function bookSlotsPath(bookKey: BookKey): string {
  return path.join(resolveBookTemplatesDir(), 'design', `${bookKey}.slots.json`);
}

export function anchorGridPath(): string {
  return path.join(resolveBookTemplatesDir(), 'assets', 'anchor-grid-v-white12.png');
}

export function mockGridPath(bookKey: BookKey): string {
  return path.join(resolveBookTemplatesDir(), 'mock', `${bookKey}.jpg`);
}
