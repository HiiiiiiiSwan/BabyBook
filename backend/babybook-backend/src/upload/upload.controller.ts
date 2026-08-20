import { Controller, Post, UseInterceptors, UploadedFile, Get, Param, Res, NotFoundException, Delete, UseGuards, Req, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiConsumes } from '@nestjs/swagger';
import type { Response } from 'express';
import { existsSync, unlinkSync } from 'fs';
import * as fs from 'fs/promises';
import { ConfigService } from '@nestjs/config';
import { DeviceAuthGuard } from '../common/guards/device-auth.guard';
import type { Request } from 'express';
import sharp from 'sharp';

/**
 * 图片上传配置
 */
const multer = require('multer');

const storage = multer.diskStorage({
  destination: './uploads/temp',
  filename: (req: any, file: any, callback: any) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = file.originalname ? file.originalname.substring(file.originalname.lastIndexOf('.')) : '.jpg';
    callback(null, `baby-${uniqueSuffix}${ext}`);
  },
});

/**
 * 文件过滤器 - 仅允许图片
 */
const imageFileFilter = (req: any, file: any, callback: any) => {
  if (!file.originalname.match(/\.(jpg|jpeg|png|gif|webp)$/i)) {
    return callback(new Error('仅支持 JPG、PNG、GIF、WebP 格式的图片'), false);
  }
  callback(null, true);
};

/**
 * 图片上传控制器
 * 处理照片的临时上传和获取
 * 生成完成后立即删除，符合数据最小化原则
 */
@ApiTags('上传')
@Controller('api/upload')
export class UploadController {
  constructor(private readonly configService: ConfigService) {}

  /**
   * 上传照片
   */
  @Post('image')
  @UseGuards(DeviceAuthGuard)
  // 上传照片是生图前置步骤，收紧限流：每 60 秒最多 10 次
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @ApiOperation({ summary: '上传照片' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: '上传成功' })
  @ApiResponse({ status: 400, description: '文件格式错误' })
  @ApiResponse({ status: 401, description: '缺少或无效的设备标识' })
  @UseInterceptors(
    FileInterceptor('image', {
      storage: storage,
      fileFilter: imageFileFilter,
      limits: {
        fileSize: 10 * 1024 * 1024, // 10MB 限制
      },
    }),
  )
  async uploadImage(@UploadedFile() file: any, @Req() req: Request) {
    if (!file) {
      throw new Error('上传文件为空');
    }

    // 照片智能优化：压缩 + 写真级美化（不改变五官）
    try {
      const filePath = file.path;

      // 使用 sharp 进行智能处理
      let image = sharp(filePath);
      const metadata = await image.metadata();

      // 1. 自适应亮度增强（解决照片偏暗问题）
      const stats = await image.stats();
      const avgBrightness = (stats.channels[0].mean + stats.channels[1].mean + stats.channels[2].mean) / 3;

      let brightnessAdjust = 1.0;
      if (avgBrightness < 100) {
        // 照片偏暗，提亮 15-25%
        brightnessAdjust = 1.2;
      } else if (avgBrightness < 130) {
        // 照片略暗，提亮 5-10%
        brightnessAdjust = 1.08;
      }

      // 2. 写真级优化处理
      const optimizedBuffer = await image
        .resize(1200, 1200, {
          fit: 'inside',
          withoutEnlargement: true,
          kernel: 'lanczos3' // 高质量缩放算法
        })
        .modulate({
          brightness: brightnessAdjust,  // 自适应亮度
          saturation: 1.05,              // 轻微提升饱和度（5%）
        })
        .sharpen({
          sigma: 0.5,      // 轻微锐化（增强清晰度）
          m1: 0.8,
          m2: 3,
        })
        .jpeg({
          quality: 88,            // 高质量 JPEG（平衡质量和体积）
          chromaSubsampling: '4:4:4' // 保留更多色彩信息
        })
        .toBuffer();

      // 3. 覆盖原文件
      await fs.writeFile(filePath, optimizedBuffer);

      // 获取优化后的文件大小
      const optimizedSize = optimizedBuffer.length;

      // 构建临时访问 URL
      const baseUrl = this.configService.get('BASE_URL', 'http://localhost:3000');
      const imageUrl = `${baseUrl}/api/upload/image/${file.filename}`;

      return {
        success: true,
        imageUrl,
        filename: file.filename,
        size: optimizedSize,
        original_size: file.size,
        optimized: true,
        brightness_adjusted: brightnessAdjust > 1.0,
      };
    } catch (error) {
      // 如果优化失败，返回原图
      const baseUrl = this.configService.get('BASE_URL', 'http://localhost:3000');
      const imageUrl = `${baseUrl}/api/upload/image/${file.filename}`;

      return {
        success: true,
        imageUrl,
        filename: file.filename,
        size: file.size,
        optimized: false,
        error: error.message,
      };
    }
  }

  /**
   * 获取上传的图片
   */
  @Get('image/:filename')
  @UseGuards(DeviceAuthGuard)
  @ApiOperation({ summary: '获取上传的图片' })
  @ApiResponse({ status: 200, description: '获取成功' })
  @ApiResponse({ status: 401, description: '缺少或无效的设备标识' })
  async getImage(@Param('filename') filename: string, @Res() res: Response) {
    const filePath = `./uploads/temp/${filename}`;

    if (!existsSync(filePath)) {
      throw new NotFoundException('图片不存在');
    }

    res.sendFile(filePath, { root: '.' });
  }

  /**
   * 删除临时图片
   * 生成完成后调用，符合数据最小化原则
   */
  @Delete('image/:filename')
  @UseGuards(DeviceAuthGuard)
  @ApiOperation({ summary: '删除临时图片' })
  @ApiResponse({ status: 200, description: '删除成功' })
  @ApiResponse({ status: 401, description: '缺少或无效的设备标识' })
  async deleteImage(@Param('filename') filename: string, @Req() req: Request) {
    const filePath = `./uploads/temp/${filename}`;

    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }

    return { success: true, message: '图片已删除' };
  }
}
