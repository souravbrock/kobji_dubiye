import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, AuditService],
  exports: [CatalogService],
})
export class CatalogModule {}
