import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { DailyController } from './daily.controller';
import { DailyService } from './daily.service';

@Module({
  controllers: [DailyController],
  providers: [DailyService, AuditService],
  exports: [DailyService],
})
export class DailyModule {}
