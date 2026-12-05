import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AdminSettingsController } from './admin-settings.controller';
import { AdminSettingsService } from './admin-settings.service';
import { AdminVendorsController } from './admin-vendors.controller';
import { AdminVendorsService } from './admin-vendors.service';

@Module({
  controllers: [AdminVendorsController, AdminSettingsController],
  providers: [AdminVendorsService, AdminSettingsService, AuditService],
})
export class AdminModule {}
