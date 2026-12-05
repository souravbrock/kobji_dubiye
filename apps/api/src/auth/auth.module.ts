import { Global, Module } from '@nestjs/common';
import { EmailService } from '../notifications/email.service';
import { ServiceZoneService } from '../service-zones/service-zone.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, EmailService, ServiceZoneService, JwtAuthGuard, RolesGuard],
  exports: [AuthService, EmailService, ServiceZoneService, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
