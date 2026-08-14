import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from './entities/task.entity';
import { Order } from '../order/entities/order.entity';
import { TaskService } from './task.service';
import { TaskController } from './task.controller';
import { BookPipelineModule } from '../book-pipeline/book-pipeline.module';

@Module({
  imports: [TypeOrmModule.forFeature([Task, Order]), BookPipelineModule],
  controllers: [TaskController],
  providers: [TaskService],
  exports: [TaskService],
})
export class TaskModule {}
