import { Module } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PartyController } from './party.controller';
import { PartyService } from './party.service';

@Module({
  controllers: [PartyController],
  providers: [PartyService, AuditService],
  exports: [PartyService],
})
export class PartyModule {}
