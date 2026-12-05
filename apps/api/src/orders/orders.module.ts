import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AdhocOrdersController } from './adhoc-orders.controller';
import { AdhocOrdersService } from './adhoc-orders.service';
import { OrderManagementController } from './order-management.controller';
import { OrderManagementService } from './order-management.service';

@Module({
  controllers: [AdhocOrdersController, OrderManagementController],
  providers: [AdhocOrdersService, OrderManagementService, AuditService],
  exports: [AdhocOrdersService, OrderManagementService],
})
export class OrdersModule {}
