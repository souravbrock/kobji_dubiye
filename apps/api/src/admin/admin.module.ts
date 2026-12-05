import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { StorageService } from '../storage/storage.service';
import { AdminAgentsController } from './admin-agents.controller';
import { AdminAgentsService } from './admin-agents.service';
import { AdminSettingsController } from './admin-settings.controller';
import { AdminSettingsService } from './admin-settings.service';
import { AdminVendorsController } from './admin-vendors.controller';
import { AdminVendorsService } from './admin-vendors.service';

@Module({
  controllers: [AdminVendorsController, AdminSettingsController, AdminAgentsController],
  providers: [
    AdminVendorsService,
    AdminSettingsService,
    AdminAgentsService,
    AuditService,
    StorageService,
  ],
})
export class AdminModule {}
