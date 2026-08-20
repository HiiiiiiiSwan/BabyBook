import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as fs from 'fs';
import * as path from 'path';
import { AiService } from '../ai/ai.service';
import { resolveBookKey } from '../common/book-keys';
import { removeWatermark } from './utils/watermark.util';
import { checkGrid, cropCells, GridCheckResult } from './utils/grid-detect.util';
import { composeBook, slicePages, buildCompatJpeg, SlotsFile } from './utils/compose.util';
import {
  bookDesignPath,
  bookSlotsPath,
  resolveBookTemplatesDir,
  mockGridPath,
} from './utils/asset-paths.util';
import {
  MAX_STRUCT_RETRY,
  RED_WARN_PCT,
  DEFAULT_BOOKS_RETENTION_HOURS,
} from './pipeline.constants';

/**
 * 管线产物 URL 组（resultUrl 入库，pageUrls/fullImageUrl 按约定派生不入库）
 */
export interface PipelineArtifactUrls {
  resultUrl: string; // 整图（grid-compat，老客户端兼容）
  fullImageUrl: string; // 设计稿合成整图（新客户端展示）
  pageUrls: string[]; // 9 张页图（新客户端 PDF 用）
}

export interface RunPipelineParams {
  orderId: string;
  bookId: string;
  imageUrl: string;
  onProgress?: (pct: number) => Promise<void>;
}

/**
 * 绘本生成管线编排（模板 v2）
 *
 * 步骤：AI 纯人像九宫格 → 去水印 → 结构检测（缺线/多线自动重试）→ 裁 9 格
 *   → 设计稿合成 → 页图/兼容图 → 产物写盘（uploads/books/{orderId}/）
 * AI 中间产物在 finally 立即删除（隐私）；合成产物保留 BOOKS_RETENTION_HOURS 小时后由 Cron 清理。
 */
@Injectable()
export class BookPipelineService implements OnModuleInit {
  private readonly logger = new Logger(BookPipelineService.name);
  private readonly baseUrl: string;
  private readonly retentionHours: number;

  constructor(
    private readonly aiService: AiService,
    private readonly configService: ConfigService,
  ) {
    this.baseUrl = this.configService.get<string>('BASE_URL', 'http://localhost:3000');
    this.retentionHours = this.configService.get<number>(
      'BOOKS_RETENTION_HOURS',
      DEFAULT_BOOKS_RETENTION_HOURS,
    );
  }

  onModuleInit() {
    // 启动即检查模板资源（缺失时尽早暴露，而非等首单失败）
    const dir = resolveBookTemplatesDir();
    this.logger.log(`模板 v2 资源目录: ${dir}`);
    this.logger.log(`产物 BASE_URL: ${this.baseUrl}，保留时长: ${this.retentionHours}h`);
    for (const bookKey of ['self_intro', 'dream_job', 'color_recognition'] as const) {
      for (const p of [bookDesignPath(bookKey), bookSlotsPath(bookKey), mockGridPath(bookKey)]) {
        if (!fs.existsSync(p)) {
          this.logger.error(`模板资源缺失: ${p}`);
        }
      }
    }
  }

  /**
   * 按命名约定派生产物 URL（DTO 层在 COMPLETED 时调用）
   */
  buildArtifactUrls(orderId: string): PipelineArtifactUrls {
    // resultUrl 与 fullImageUrl 同指 grid-compat.jpg（2508 JPEG q88 ~2MB）：
    // 老客户端硬切 836 兼容，新客户端展示/保存相册也够用；?variant=full 的 PNG 母版仅留作调试
    const imageUrl = `${this.baseUrl}/api/book/${orderId}/image`;
    return {
      resultUrl: imageUrl,
      fullImageUrl: imageUrl,
      pageUrls: Array.from({ length: 9 }, (_, i) => `${this.baseUrl}/api/book/${orderId}/page/${i + 1}`),
    };
  }

  /**
   * 产物目录（uploads/books/{orderId}/）
   */
  artifactsDir(orderId: string): string {
    return path.join(process.cwd(), 'uploads', 'books', orderId);
  }

  /**
   * 执行完整生成管线。结构校验失败会抛错（由调用方走 FAILED/Cron 重试流程）。
   */
  async run(params: RunPipelineParams): Promise<PipelineArtifactUrls> {
    const { orderId, bookId, imageUrl, onProgress } = params;
    const progress = async (pct: number) => {
      if (onProgress) await onProgress(pct);
    };

    const bookKey = resolveBookKey(bookId);
    const outDir = this.artifactsDir(orderId);
    fs.mkdirSync(outDir, { recursive: true });
    const rawPath = path.join(outDir, '_raw-grid.png'); // AI 原图（中间产物，finally 删除）
    const slotsData = JSON.parse(fs.readFileSync(bookSlotsPath(bookKey), 'utf8')) as SlotsFile;

    try {
      // ---- 阶段一：AI 生成 + 结构校验（最多 1+MAX_STRUCT_RETRY 次）----
      let check: GridCheckResult | null = null;
      for (let attempt = 0; attempt <= MAX_STRUCT_RETRY; attempt++) {
        await progress(20 + attempt * 13); // 20/33/46，单调递增不回退
        // AI 生成期间（90s+）CPU/磁盘空闲：预读设计稿进 OS 页缓存，加速阶段三合成
        const designWarmup = fs.promises.readFile(bookDesignPath(bookKey)).catch(() => null);
        await this.aiService.generateGrid({ bookId, imageUrl, outputPath: rawPath });
        await designWarmup;
        await progress(33 + attempt * 13); // 33/46/59

        const raw = await fs.promises.readFile(rawPath);
        const wm = await removeWatermark(raw);
        if (!wm.removed) {
          this.logger.warn(`[${orderId}] AI 原图尺寸 ≠1602×2328，跳过水印去除（徽章可能残留）`);
        }
        check = await checkGrid(wm.output);
        const lost = check.missingLines + check.extraLines;
        if (lost === 0) break;
        const detail = check.extraLineDetails.length ? `（${check.extraLineDetails.join('；')}）` : '';
        this.logger.warn(
          `[${orderId}] 网格结构不合格：缺线 ${check.missingLines}，多线 ${check.extraLines}${detail}` +
            `（第 ${attempt + 1}/${MAX_STRUCT_RETRY + 1} 次）`,
        );
        if (attempt === MAX_STRUCT_RETRY) {
          throw new Error(
            `网格结构校验失败（缺线${check.missingLines}、多线${check.extraLines}），已重试${MAX_STRUCT_RETRY}次`,
          );
        }
        this.logger.log(`[${orderId}] 重新生成...`);
      }

      // ---- 阶段二：裁格（内存 Buffer，不落盘）----
      if (!check) {
        // 逻辑上不可达（循环至少执行一次，失败已抛错），守卫仅为类型收窄
        throw new Error('网格结构检测未完成');
      }
      await progress(65);
      const cells = await cropCells(check.normalized, check.lines);

      // ---- 阶段三：设计稿合成 ----
      await progress(75);
      const { full, redPct } = await composeBook(bookDesignPath(bookKey), slotsData.slots, cells);
      if (redPct > RED_WARN_PCT) {
        this.logger.warn(`[${orderId}] 残留纯红 ${redPct.toFixed(2)}% 超阈值，槽位可能未贴满`);
      }
      await fs.promises.writeFile(path.join(outDir, 'full.png'), full);

      // ---- 阶段四：页图 + 老版兼容图（两者同依赖 full、彼此独立，并行）----
      await progress(85);
      const [pages, compat] = await Promise.all([slicePages(full), buildCompatJpeg(full)]);
      // compat 兼容图 = full 的 JPEG 重编码（页图即 836 格硬切，老客户端硬切恰好每格一页；
      // JPEG q88 ~2MB vs PNG 8.5MB——服务器上行 ~4.4Mbps，下载 25s→5s）
      await Promise.all([
        ...pages.map((page, i) =>
          fs.promises.writeFile(path.join(outDir, `page-${i + 1}.jpg`), page),
        ),
        fs.promises.writeFile(path.join(outDir, 'grid-compat.jpg'), compat),
      ]);

      // ---- 阶段五：产物 URL ----
      await progress(95);
      this.logger.log(
        `[${orderId}] 管线完成: full.png + ${pages.length} 页图 + grid-compat.png → ${outDir}`,
      );
      return this.buildArtifactUrls(orderId);
    } finally {
      // AI 中间产物立即删除（隐私：原图含未合成宝宝形象，不持久保存）
      await fs.promises.unlink(rawPath).catch(() => {});
    }
  }

  /**
   * 定时清理（每小时）：
   * 1. uploads/books/ 下超过保留期的产物目录（按目录 mtime，免查库，孤儿目录一并扫掉）
   * 2. uploads/temp/ 下超 24h 的孤儿照片（崩溃/取消边界覆盖不到的场景，隐私收益）
   */
  @Cron(CronExpression.EVERY_HOUR)
  async cleanupExpiredArtifacts(): Promise<void> {
    // 1) 绘本产物
    const booksDir = path.join(process.cwd(), 'uploads', 'books');
    const retentionMs = this.retentionHours * 3600 * 1000;
    if (fs.existsSync(booksDir)) {
      for (const entry of fs.readdirSync(booksDir)) {
        const dir = path.join(booksDir, entry);
        try {
          const stat = fs.statSync(dir);
          if (!stat.isDirectory()) continue;
          if (Date.now() - stat.mtimeMs > retentionMs) {
            fs.rmSync(dir, { recursive: true, force: true });
            this.logger.log(`产物过期已删除: ${dir}（保留期 ${this.retentionHours}h 到期）`);
          }
        } catch (error) {
          this.logger.error(`清理产物失败 ${dir}: ${error.message}`);
        }
      }
    }

    // 2) 孤儿照片（24h）
    const tempDir = path.join(process.cwd(), 'uploads', 'temp');
    const photoRetentionMs = 24 * 3600 * 1000;
    if (fs.existsSync(tempDir)) {
      for (const entry of fs.readdirSync(tempDir)) {
        const file = path.join(tempDir, entry);
        try {
          const stat = fs.statSync(file);
          if (!stat.isFile()) continue;
          if (Date.now() - stat.mtimeMs > photoRetentionMs) {
            fs.unlinkSync(file);
            this.logger.log(`孤儿照片已删除: ${file}（超 24h）`);
          }
        } catch (error) {
          this.logger.error(`清理孤儿照片失败 ${file}: ${error.message}`);
        }
      }
    }
  }
}
