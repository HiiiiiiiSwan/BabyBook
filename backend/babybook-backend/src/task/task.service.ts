import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Task } from './entities/task.entity';
import { Order } from '../order/entities/order.entity';
import { TaskStatus, OrderStatus } from '../common/enums';
import { TaskResponseDto, CreateTaskDto, UpdateTaskStatusDto } from './dto/task.dto';
import { BookPipelineService } from '../book-pipeline/book-pipeline.service';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class TaskService {
  private readonly logger = new Logger(TaskService.name);
  private readonly maxRetries = 2; // 最大重试次数

  constructor(
    @InjectRepository(Task)
    private taskRepository: Repository<Task>,
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    private bookPipelineService: BookPipelineService,
  ) {}

  /**
   * 创建生成任务
   */
  async createTask(orderId: string): Promise<Task> {
    const order = await this.orderRepository.findOne({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException('订单不存在');
    }

    // 检查是否已存在任务
    const existingTask = await this.taskRepository.findOne({
      where: { orderId },
    });
    if (existingTask) {
      this.logger.log(`订单 ${orderId} 已存在任务，跳过创建`);
      return existingTask;
    }

    const task = this.taskRepository.create({
      orderId,
      status: TaskStatus.PENDING,
      progress: 0,
    });

    const savedTask = await this.taskRepository.save(task);
    this.logger.log(`任务已创建: ${savedTask.id}, 订单: ${orderId}`);

    // 更新订单状态为生成中
    order.status = OrderStatus.GENERATING;
    await this.orderRepository.save(order);

    // 立即触发执行（异步，不阻塞响应）
    this.executeTask(savedTask.id).catch(error => {
      this.logger.error(`任务执行异常: ${error.message}`);
    });

    return savedTask;
  }

  /**
   * 查询任务状态
   */
  async findById(id: string): Promise<TaskResponseDto> {
    const task = await this.taskRepository.findOne({
      where: { id },
      relations: ['order'],
    });
    if (!task) {
      throw new NotFoundException('任务不存在');
    }
    return this.toResponseDto(task);
  }

  /**
   * 根据任务ID获取关联订单（供控制器验证设备权限使用）
   */
  async getOrderByTaskId(taskId: string): Promise<Order> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId },
      relations: ['order'],
    });
    if (!task || !task.order) {
      throw new NotFoundException('任务不存在或关联订单已删除');
    }
    return task.order;
  }

  /**
   * 根据订单ID查询任务
   */
  async findByOrderId(orderId: string): Promise<TaskResponseDto | null> {
    const task = await this.taskRepository.findOne({
      where: { orderId },
      relations: ['order'],
    });
    if (!task) {
      return null;
    }
    return this.toResponseDto(task);
  }

  /**
   * 更新任务状态
   */
  async updateStatus(id: string, dto: UpdateTaskStatusDto): Promise<Task> {
    const task = await this.taskRepository.findOne({ where: { id } });
    if (!task) {
      throw new NotFoundException('任务不存在');
    }

    task.status = dto.status;
    if (dto.progress !== undefined) {
      task.progress = dto.progress;
    }
    if (dto.resultUrl) {
      task.resultUrl = dto.resultUrl;
    }
    if (dto.errorMessage) {
      task.errorMessage = dto.errorMessage;
    }

    return await this.taskRepository.save(task);
  }

  /**
   * 取消任务
   */
  async cancelTask(id: string): Promise<Task> {
    const task = await this.taskRepository.findOne({
      where: { id },
      relations: ['order'],
    });
    if (!task) {
      throw new NotFoundException('任务不存在');
    }

    if (task.status === TaskStatus.COMPLETED) {
      throw new Error('任务已完成，无法取消');
    }

    // 用户主动取消时清理已上传的照片，符合数据最小化原则
    if (task.order) {
      await this.cleanupTempFiles(task.order);
    }

    task.status = TaskStatus.CANCELLED;
    return await this.taskRepository.save(task);
  }

  /**
   * 执行生成任务（核心逻辑）
   */
  private async executeTask(taskId: string): Promise<void> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId },
      relations: ['order'],
    });
    if (!task || task.status === TaskStatus.CANCELLED) {
      return;
    }

    // 标记为执行中
    task.status = TaskStatus.RUNNING;
    task.startedAt = new Date();
    task.progress = 10;
    await this.taskRepository.save(task);
    this.logger.log(`[任务时间线] 任务 ${taskId} 开始执行，订单 ${task.orderId}，时间 ${task.startedAt.toISOString()}`);

    try {
      this.logger.log(`开始执行任务: ${taskId}, 订单: ${task.orderId}`);

      // 获取订单信息
      const order = task.order;
      if (!order || !order.imageUrl) {
        throw new Error('订单信息不完整，缺少照片');
      }

      // 执行模板 v2 生成管线：AI 纯人像九宫格 → 去水印 → 结构检测（缺线/多线自动重试）
      // → 裁格 → 设计稿合成 → 页图/兼容图。产物落盘 uploads/books/{orderId}/
      this.logger.log(`[任务时间线] 任务 ${taskId} 开始生成管线`);
      const urls = await this.bookPipelineService.run({
        orderId: order.id,
        bookId: order.bookId,
        imageUrl: order.imageUrl,
        onProgress: async (pct) => {
          task.progress = pct;
          await this.taskRepository.save(task);
        },
      });
      this.logger.log(`[任务时间线] 任务 ${taskId} 生成管线完成`);

      // 更新任务完成状态
      task.status = TaskStatus.COMPLETED;
      task.progress = 100;
      task.resultUrl = urls.resultUrl;
      task.completedAt = new Date();
      await this.taskRepository.save(task);
      this.logger.log(`[任务时间线] 任务 ${taskId} 标记为 COMPLETED，完成时间 ${task.completedAt.toISOString()}`);

      // 更新订单状态为成功
      order.status = OrderStatus.SUCCESS;
      order.resultImageUrl = urls.resultUrl;
      order.completedAt = new Date();
      await this.orderRepository.save(order);

      // 清理临时文件：上传的照片（AI 中间产物已由管线 finally 删除）
      await this.cleanupTempFiles(order);

      this.logger.log(`任务完成: ${taskId}, 结果: ${urls.resultUrl}`);
    } catch (error) {
      this.logger.error(`任务执行失败: ${taskId}, 错误: ${error.message}`);

      task.status = TaskStatus.FAILED;
      task.errorMessage = error.message;
      task.retryCount += 1;
      await this.taskRepository.save(task);

      // 更新订单状态
      const order = task.order;
      order.retryCount = task.retryCount;
      order.errorMessage = error.message;

      // 如果重试次数未达上限，保持 GENERATING 状态等待重试
      // 如果已达上限，标记为 FAILED
      if (task.retryCount >= this.maxRetries) {
        order.status = OrderStatus.FAILED;
        this.logger.error(`任务 ${taskId} 重试次数已达上限，标记为失败`);
        // 最终失败时清理照片（本地生成的图片此时不存在）
        await this.cleanupTempFiles(order);
      }
      await this.orderRepository.save(order);
      this.logger.log(`[任务时间线] 任务 ${taskId} 标记为 FAILED，当前重试次数 ${task.retryCount}，订单状态 ${order.status}`);
    }
  }

  /**
   * 定时任务：重试失败的任务（每 2 分钟执行一次）
   */
  @Cron('*/2 * * * *')
  async retryFailedTasks(): Promise<void> {
    const failedTasks = await this.taskRepository.find({
      where: {
        status: TaskStatus.FAILED,
        retryCount: LessThan(this.maxRetries),
      },
      relations: ['order'],
    });

    if (failedTasks.length > 0) {
      this.logger.log(`[任务时间线-Cron] 发现 ${failedTasks.length} 个失败任务，开始重试`);
    }

    for (const task of failedTasks) {
      this.logger.log(`[任务时间线-Cron] 重试任务: ${task.id}, 当前重试次数: ${task.retryCount}`);
      // 重置为 PENDING 状态，重新执行
      task.status = TaskStatus.PENDING;
      task.errorMessage = undefined;
      await this.taskRepository.save(task);

      // 更新订单状态回 GENERATING
      const order = task.order;
      order.status = OrderStatus.GENERATING;
      await this.orderRepository.save(order);

      // 异步执行
      this.executeTask(task.id).catch(error => {
        this.logger.error(`重试任务执行异常: ${error.message}`);
      });
    }
  }

  /**
   * 定时任务：处理超时任务（每 5 分钟执行一次）
   * 超过 900 秒（15 分钟）仍在 RUNNING 状态的任务，视为超时
   * 注意：AI 生图（axios）超时为 300 秒，正常情况下 axios 会先抛出异常走 FAILED 流程；
   * 此 Cron 作为兜底，防止 axios 异常未被正确捕获时任务永久卡在 RUNNING 状态
   */
  @Cron('0 */5 * * * *')
  async handleTimeoutTasks(): Promise<void> {
    const timeoutThreshold = new Date(Date.now() - 900 * 1000); // 15 分钟前

    const timeoutTasks = await this.taskRepository.find({
      where: {
        status: TaskStatus.RUNNING,
        startedAt: LessThan(timeoutThreshold),
      },
      relations: ['order'],
    });

    if (timeoutTasks.length > 0) {
      this.logger.log(`[任务时间线-Cron] 发现 ${timeoutTasks.length} 个超时 RUNNING 任务`);
    }

    for (const task of timeoutTasks) {
      this.logger.warn(`[任务时间线-Cron] 任务超时: ${task.id}, 开始时间 ${task.startedAt.toISOString()}`);
      task.status = TaskStatus.FAILED;
      task.errorMessage = '任务执行超时';
      task.retryCount += 1;
      await this.taskRepository.save(task);

      const order = task.order;
      order.errorMessage = '任务执行超时';
      if (task.retryCount >= this.maxRetries) {
        order.status = OrderStatus.FAILED;
        // 最终失败时清理照片
        await this.cleanupTempFiles(order);
      }
      await this.orderRepository.save(order);
    }
  }

  /**
   * 清理临时文件：删除上传的照片（uploads/temp）
   * 符合数据最小化原则：生成完成/取消/最终失败后立即删除，不持久保存。
   * （绘本合成产物不在此清理——保留 BOOKS_RETENTION_HOURS 小时供下载，
   *   由 BookPipelineService 的过期清理 Cron 负责；AI 中间产物由管线 finally 删除）
   */
  private async cleanupTempFiles(order: Order): Promise<void> {
    if (order.imageUrl) {
      try {
        const filename = order.imageUrl.split('/').pop();
        if (filename) {
          const filePath = path.join(process.cwd(), 'uploads', 'temp', filename);
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            this.logger.log(`已删除照片: ${filePath}`);
          }
        }
      } catch (error) {
        this.logger.error(`删除照片失败: ${error.message}`);
      }
    }
  }

  /**
   * 转换为响应 DTO
   * COMPLETED 时按命名约定派生页图/整图 URL（不入库，产物文件在 uploads/books/{orderId}/）
   */
  private toResponseDto(task: Task): TaskResponseDto {
    const dto: TaskResponseDto = {
      id: task.id,
      orderId: task.orderId,
      status: task.status,
      progress: task.progress,
      resultUrl: task.resultUrl,
      errorMessage: task.errorMessage,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
    if (task.status === TaskStatus.COMPLETED) {
      const urls = this.bookPipelineService.buildArtifactUrls(task.orderId);
      dto.pageUrls = urls.pageUrls;
      dto.fullImageUrl = urls.fullImageUrl;
    }
    return dto;
  }
}
