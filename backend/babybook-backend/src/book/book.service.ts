import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { Order } from '../order/entities/order.entity';
import { OrderStatus } from '../common/enums';

/**
 * 绘本服务（模板 v2）
 * 产物 = 本地文件（uploads/books/{orderId}/：full.png 母版留档 + grid-compat.jpg +
 * page-1~9.jpg），保留 BOOKS_RETENTION_HOURS 小时后由 BookPipelineService 的 Cron 清理，过期返回 404。
 */
@Injectable()
export class BookService {
  private readonly logger = new Logger(BookService.name);

  constructor(
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
  ) {}

  /**
   * 获取订单信息（供控制器验证设备权限使用）
   */
  async getOrder(orderId: string): Promise<Order> {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException('订单不存在');
    }
    return order;
  }

  /**
   * 获取绘本下载信息
   * 返回结果图 URL（grid-compat，由客户端下载后本地制作 PDF）
   */
  async getBookDownloadInfo(orderId: string): Promise<{ imageUrl: string; bookName: string; status: string }> {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException('订单不存在');
    }

    if (order.status !== OrderStatus.SUCCESS) {
      throw new NotFoundException('绘本尚未生成完成');
    }

    if (!order.resultImageUrl) {
      throw new NotFoundException('绘本图片不存在');
    }

    return {
      imageUrl: order.resultImageUrl,
      bookName: order.bookName,
      status: order.status,
    };
  }

  /**
   * 读取绘本整图
   * variant=compat（默认）：grid-compat.jpg（2508 JPEG q88，展示/保存相册/老客户端硬切）
   * variant=full：full.png（PNG 母版，调试用，客户端一般不需要）
   */
  async getBookImage(orderId: string, variant: string = 'compat'): Promise<Buffer> {
    const filename = variant === 'full' ? 'full.png' : 'grid-compat.jpg';
    return this.readArtifact(orderId, filename);
  }

  /**
   * 读取单页图（n ∈ 1..9），JPEG q90
   */
  async getBookPage(orderId: string, n: number): Promise<Buffer> {
    if (!Number.isInteger(n) || n < 1 || n > 9) {
      throw new NotFoundException('页码无效（1~9）');
    }
    return this.readArtifact(orderId, `page-${n}.jpg`);
  }

  /**
   * 按命名约定读取产物文件（要求订单 SUCCESS）
   */
  private async readArtifact(orderId: string, filename: string): Promise<Buffer> {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order || order.status !== OrderStatus.SUCCESS) {
      throw new NotFoundException('绘本不存在或尚未生成完成');
    }
    const filePath = path.join(process.cwd(), 'uploads', 'books', orderId, filename);
    try {
      return await fs.promises.readFile(filePath);
    } catch {
      this.logger.warn(`产物文件缺失（可能已过保留期清理）: ${filePath}`);
      throw new NotFoundException('绘本文件不存在或已过保留期（72 小时），如有需要请联系客服');
    }
  }
}
