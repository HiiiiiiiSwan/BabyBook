import { Controller, Get, Param, Res, HttpStatus, UseGuards, Req, UnauthorizedException, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import type { Response } from 'express';
import { BookService } from './book.service';
import { DeviceAuthGuard } from '../common/guards/device-auth.guard';
import type { Request } from 'express';

@ApiTags('绘本')
@Controller('api/book')
export class BookController {
  constructor(private readonly bookService: BookService) {}

  @Get(':orderId/download')
  @UseGuards(DeviceAuthGuard)
  @ApiOperation({ summary: '获取绘本下载信息' })
  @ApiResponse({ status: 200, description: '获取成功' })
  @ApiResponse({ status: 404, description: '绘本不存在或未生成完成' })
  @ApiResponse({ status: 401, description: '缺少或无效的设备标识' })
  async getDownloadInfo(@Param('orderId') orderId: string, @Req() req: Request) {
    // 验证设备权限
    const deviceId = req['deviceId'];
    const order = await this.bookService.getOrder(orderId);
    if (order.deviceId !== deviceId) {
      throw new UnauthorizedException('无权访问此绘本');
    }
    return this.bookService.getBookDownloadInfo(orderId);
  }

  @Get(':orderId/image')
  @UseGuards(DeviceAuthGuard)
  @ApiOperation({ summary: '下载绘本整图（默认 grid-compat；?variant=full 为设计稿合成整图）' })
  @ApiQuery({ name: 'variant', required: false, enum: ['compat', 'full'] })
  @ApiResponse({ status: 200, description: '下载成功' })
  @ApiResponse({ status: 404, description: '图片不存在或已过保留期' })
  @ApiResponse({ status: 401, description: '缺少或无效的设备标识' })
  async downloadImage(
    @Param('orderId') orderId: string,
    @Query('variant') variant: string,
    @Res() res: Response,
    @Req() req: Request,
  ) {
    try {
      // 验证设备权限
      const deviceId = req['deviceId'];
      const order = await this.bookService.getOrder(orderId);
      if (order.deviceId !== deviceId) {
        throw new UnauthorizedException('无权访问此绘本');
      }

      const imageBuffer = await this.bookService.getBookImage(orderId, variant);
      // variant=full 返回 PNG 母版，默认 compat 返回 JPEG
      const isPng = variant === 'full';
      res.setHeader('Content-Type', isPng ? 'image/png' : 'image/jpeg');
      res.setHeader('Content-Disposition', `attachment; filename="book_${orderId}.${isPng ? 'png' : 'jpg'}"`);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(imageBuffer);
    } catch (error) {
      res.status(HttpStatus.NOT_FOUND).json({ message: error.message });
    }
  }

  @Get(':orderId/page/:n')
  @UseGuards(DeviceAuthGuard)
  @ApiOperation({ summary: '下载绘本单页图（1~9，新版客户端 PDF 用）' })
  @ApiResponse({ status: 200, description: '下载成功' })
  @ApiResponse({ status: 404, description: '页图不存在或已过保留期' })
  @ApiResponse({ status: 401, description: '缺少或无效的设备标识' })
  async downloadPage(@Param('orderId') orderId: string, @Param('n') n: string, @Res() res: Response, @Req() req: Request) {
    try {
      // 验证设备权限
      const deviceId = req['deviceId'];
      const order = await this.bookService.getOrder(orderId);
      if (order.deviceId !== deviceId) {
        throw new UnauthorizedException('无权访问此绘本');
      }

      const pageBuffer = await this.bookService.getBookPage(orderId, parseInt(n, 10));
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Disposition', `attachment; filename="book_${orderId}_page_${n}.jpg"`);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(pageBuffer);
    } catch (error) {
      res.status(HttpStatus.NOT_FOUND).json({ message: error.message });
    }
  }
}
