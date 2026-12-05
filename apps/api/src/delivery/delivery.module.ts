import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { TelephonyService } from '../notifications/telephony.service';
import { DeliveryController } from './delivery.controller';
import { DeliveryService } from './delivery.service';

@Module({
  controllers: [DeliveryController],
  providers: [DeliveryService, AuditService, TelephonyService],
  exports: [DeliveryService],
})
export class DeliveryModule {}
