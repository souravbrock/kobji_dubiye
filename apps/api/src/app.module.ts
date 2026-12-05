import { Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { StorageController } from './storage/storage.controller';
import { StorageService } from './storage/storage.service';
import { VendorsModule } from './vendors/vendors.module';

@Module({
  imports: [PrismaModule, AuthModule, VendorsModule, AdminModule, CatalogModule],
  controllers: [HealthController, StorageController],
  providers: [StorageService],
})
export class AppModule {}
