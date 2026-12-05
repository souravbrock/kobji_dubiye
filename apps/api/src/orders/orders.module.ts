import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AdhocOrdersController } from './adhoc-orders.controller';
import { AdhocOrdersService } from './adhoc-orders.service';

@Module({
  controllers: [AdhocOrdersController],
  providers: [AdhocOrdersService, AuditService],
  exports: [AdhocOrdersService],
})
export class OrdersModule {}
