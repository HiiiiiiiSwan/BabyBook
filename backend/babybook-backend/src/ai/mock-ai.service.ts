import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { resolveBookKey } from '../common/book-keys';
import { mockGridPath } from '../book-pipeline/utils/asset-paths.util';
import { GenerateGridParams, GenerateGridResult } from './ai.service';

/**
 * Mock AI 生成服务（模板 v2 版）
 * 不调用真实 AI API，直接复制打包的验收版九宫格原图（templates_v2/mock/{bookKey}.jpg），
 * 让管线后半段（去水印/检测/裁格/合成）在 mock 模式也能完整跑通。
 */
@Injectable()
export class MockAiService {
  private readonly logger = new Logger(MockAiService.name);

  constructor(private configService: ConfigService) {}

  async generateGrid(params: GenerateGridParams): Promise<GenerateGridResult> {
    const { bookId, outputPath } = params;
    const bookKey = resolveBookKey(bookId);
    const mockPath = mockGridPath(bookKey);
    if (!fs.existsSync(mockPath)) {
      throw new Error(`Mock 图不存在: ${mockPath}`);
    }

    // 模拟生成延迟
    await this.delay(3000);

    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.copyFileSync(mockPath, outputPath);
    this.logger.log(`Mock 九宫格已复制: ${mockPath} → ${outputPath}`);
    return { seconds: 3 };
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
