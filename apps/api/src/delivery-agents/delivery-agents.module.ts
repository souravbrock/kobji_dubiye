import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { DeliveryAgentsController } from './delivery-agents.controller';
import { DeliveryAgentsService } from './delivery-agents.service';

@Module({
  controllers: [DeliveryAgentsController],
  providers: [DeliveryAgentsService, AuditService],
  exports: [DeliveryAgentsService],
})
export class DeliveryAgentsModule {}
