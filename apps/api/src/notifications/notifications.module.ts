import { Global, Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';
import { TelephonyService } from './telephony.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [EmailService, PushService, NotificationsService, TelephonyService],
  exports: [EmailService, PushService, NotificationsService, TelephonyService],
})
export class NotificationsModule {}
