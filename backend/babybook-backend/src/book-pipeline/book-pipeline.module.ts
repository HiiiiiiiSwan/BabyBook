import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { BookPipelineService } from './book-pipeline.service';
import { AiModule } from '../ai/ai.module';

/**
 * 绘本生成管线模块（模板 v2）
 * AiModule 提供豆包薄封装（真实/Mock 工厂切换），本模块负责编排与后处理。
 */
@Module({
  imports: [AiModule, ConfigModule],
  providers: [BookPipelineService],
  exports: [BookPipelineService],
})
export class BookPipelineModule {}
