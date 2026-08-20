import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { resolveBookKey } from '../common/book-keys';
import { anchorGridPath } from '../book-pipeline/utils/asset-paths.util';
import { buildGridPrompt } from './prompts';

/**
 * AI 九宫格生成请求参数（模板 v2 管线）
 */
export interface GenerateGridParams {
  bookId: string; // BookTemplate 值（Book001/002/003）
  imageUrl: string; // 宝宝照片 URL（后端 uploads/temp 目录）
  outputPath: string; // AI 原图写盘路径（调用方管理生命周期）
}

/**
 * AI 九宫格生成结果
 */
export interface GenerateGridResult {
  seconds: number; // 生成耗时（秒）
}

/**
 * 豆包 Seedream API 响应
 */
interface SeedreamResponse {
  data?: {
    url?: string;
    image_url?: string;
    images?: string[];
    b64_json?: string;
  }[];
  error?: {
    code: string;
    message: string;
  };
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly apiKey: string;
  private readonly apiUrl: string;
  private readonly modelName: string;
  private readonly timeoutMs: number;

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('DOUBAO_API_KEY', '');
    this.apiUrl = this.configService.get<string>(
      'DOUBAO_API_URL',
      'https://ark.cn-beijing.volces.com/api/v3/images/generations',
    );
    this.modelName = this.configService.get<string>('DOUBAO_MODEL', 'doubao-seedream-5-0-260128');
    // 模板 v2 实测生成 45~66s，300s 超时让单次失败更快进入结构重试/Cron 重试
    this.timeoutMs = this.configService.get<number>('AI_TIMEOUT_MS', 300000);
  }

  /**
   * 生成纯人像竖版九宫格（模板 v2 管线的第一步）
   *
   * 与旧方案的区别：AI 只画 9 格纯人像（1602×2328 竖版），不含任何文字；
   * 文字/版式由设计稿保证（book-pipeline 后续合成）。
   * 输入：锚定模板（白色 12px 网格）+ 宝宝照片，多图参考模式，一次调用出整图。
   * 输出：结果图直接写到 outputPath（豆包临时 URL 不入库、不返回）。
   */
  async generateGrid(params: GenerateGridParams): Promise<GenerateGridResult> {
    const { bookId, imageUrl, outputPath } = params;
    const totalStart = this.now();

    if (!this.apiKey) {
      throw new Error('豆包 API Key 未配置');
    }

    const bookKey = resolveBookKey(bookId);
    const templatePath = anchorGridPath();
    if (!fs.existsSync(templatePath)) {
      throw new Error(`锚定模板不存在: ${templatePath}`);
    }

    // 1. 模板图 + 宝宝照片转 Base64
    const templateBase64 = await fs.promises.readFile(templatePath).then((b) => b.toString('base64'));
    const downloadStart = this.now();
    const babyPhotoBase64 = await this.downloadImageToBase64(imageUrl);
    this.logger.log(
      `[AI 生成耗时] 下载照片完成: ${this.elapsed(downloadStart)}ms, Base64 长度: ${babyPhotoBase64.length}`,
    );

    // 2. 构建 Prompt（v2 定稿：布局约束 + 9 格内容 + 人物要求 + 禁止段）
    const prompt = buildGridPrompt(bookKey);
    this.logger.log(`开始生成九宫格: ${bookId}(${bookKey}), 模型: ${this.modelName}, 尺寸: 1602×2328`);

    try {
      // pro 版不支持 sequential_image_generation（Lite 专属参数），按模型名区分
      const isProModel = this.modelName.includes('pro');
      const requestBody: Record<string, unknown> = {
        model: this.modelName,
        prompt,
        response_format: 'b64_json', // 直返图数据，省一次 CDN 下载往返（2~4s）
        size: '1602x2328', // 竖版画布（0.6882，匹配模板槽位宽高比，实测稳定）
        stream: false,
        watermark: true, // 豆包强制徽章；位置固定，由 book-pipeline 去水印
        // 多图参考模式：图1=锚定模板，图2=宝宝照片
        image: [
          `data:image/png;base64,${templateBase64}`,
          `data:image/png;base64,${babyPhotoBase64}`,
        ],
      };
      if (!isProModel) {
        requestBody.sequential_image_generation = 'disabled';
      }

      const aiStart = this.now();
      const response = await axios.post<SeedreamResponse>(this.apiUrl, requestBody, {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        timeout: this.timeoutMs,
      });
      const seconds = (this.elapsed(aiStart) / 1000).toFixed(1);
      this.logger.log(`[AI 生成耗时] 豆包 API 返回: ${seconds}s`);

      if (response.data.error) {
        throw new Error(`AI 生成失败: ${response.data.error.message} (code: ${response.data.error.code})`);
      }

      // 3. 结果落盘：优先 b64_json（直返，省下载），回退 url（旧格式兜底）
      const first = response.data.data?.[0];
      const saveStart = this.now();
      if (first?.b64_json) {
        const dir = path.dirname(outputPath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        await fs.promises.writeFile(outputPath, Buffer.from(first.b64_json, 'base64'));
        this.logger.log(
          `[AI 生成耗时] b64_json 直返落盘: ${this.elapsed(saveStart)}ms → ${outputPath}，全流程 ${this.elapsed(totalStart)}ms`,
        );
      } else {
        const resultUrl = first?.url || first?.image_url || first?.images?.[0];
        if (!resultUrl) {
          this.logger.error(`API 响应: ${JSON.stringify(response.data).substring(0, 500)}`);
          throw new Error('AI 生成返回结果为空');
        }
        await this.saveImageToFile(resultUrl, outputPath);
        this.logger.log(
          `[AI 生成耗时] 结果图下载保存: ${this.elapsed(saveStart)}ms → ${outputPath}，全流程 ${this.elapsed(totalStart)}ms`,
        );
      }

      return { seconds: +seconds };
    } catch (error) {
      this.logger.error(`AI 生成失败: ${error.message}`);
      if (error.response) {
        this.logger.error(`API 响应状态: ${error.response.status}`);
        this.logger.error(`API 响应数据: ${JSON.stringify(error.response.data)}`);
      }
      throw new Error(`AI 生成失败: ${error.message}`);
    }
  }

  /**
   * 从 URL 下载图片并转为 Base64
   * 本服务上传的图片（URL 含 /api/upload/image/）直接读本地文件，绕开认证
   */
  private async downloadImageToBase64(imageUrl: string): Promise<string> {
    try {
      if (imageUrl.includes('/api/upload/image/')) {
        const filename = imageUrl.split('/').pop()?.split('?')[0] || '';
        if (filename) {
          const localPath = path.join(process.cwd(), 'uploads', 'temp', filename);
          if (fs.existsSync(localPath)) {
            const buffer = await fs.promises.readFile(localPath);
            return buffer.toString('base64');
          }
          this.logger.warn(`本地图片文件不存在，回退远程下载: ${localPath}`);
        }
      }

      const response = await axios.get(imageUrl, {
        responseType: 'arraybuffer',
        timeout: 30000,
      });
      return Buffer.from(response.data).toString('base64');
    } catch (error) {
      this.logger.error(`下载照片失败: ${error.message}`);
      throw new Error(`下载照片失败: ${error.message}`);
    }
  }

  /**
   * 下载生成的图片到本地保存
   */
  private async saveImageToFile(url: string, outputPath: string): Promise<void> {
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 60000,
    });
    await fs.promises.writeFile(outputPath, response.data);
  }

  private now(): number {
    return Date.now();
  }

  private elapsed(start: number): number {
    return Date.now() - start;
  }
}
