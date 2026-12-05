import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { RateLimitMiddleware } from './common/middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './common/middleware/security-headers.middleware';
import { DailyModule } from './daily/daily.module';
import { DeliveryModule } from './delivery/delivery.module';
import { DeliveryAgentsModule } from './delivery-agents/delivery-agents.module';
import { HealthController } from './health/health.controller';
import { NotificationsModule } from './notifications/notifications.module';
import { OrdersModule } from './orders/orders.module';
import { PartyModule } from './party/party.module';
import { PaymentsModule } from './payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';
import { StorageController } from './storage/storage.controller';
import { StorageService } from './storage/storage.service';
import { TicketsModule } from './tickets/tickets.module';
import { VendorsModule } from './vendors/vendors.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    VendorsModule,
    AdminModule,
    CatalogModule,
    PaymentsModule,
    OrdersModule,
    DeliveryAgentsModule,
    DeliveryModule,
    DailyModule,
    PartyModule,
    TicketsModule,
    NotificationsModule,
  ],
  controllers: [HealthController, StorageController],
  providers: [StorageService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(SecurityHeadersMiddleware, RateLimitMiddleware).forRoutes('*');
  }
}
