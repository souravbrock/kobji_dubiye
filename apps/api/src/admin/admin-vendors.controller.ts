import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  ChangeRequestDecisionInput,
  VendorDecisionInput,
  changeRequestDecisionSchema,
  vendorDecisionSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AdminVendorsService } from './admin-vendors.service';

@ApiTags('Admin - Vendors')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@RequireApproved()
@Controller('admin')
export class AdminVendorsController {
  constructor(private readonly adminVendorsService: AdminVendorsService) {}

  @Get('vendors')
  @ApiOperation({ summary: 'List vendors with status filter' })
  listVendors(@Query('status') status: string | undefined, @Query() query: PaginationQueryDto) {
    return this.adminVendorsService.listVendors(status, query);
  }

  @Get('vendors/:id')
  @ApiOperation({ summary: 'Get vendor details and documents' })
  getVendor(@Param('id') id: string) {
    return this.adminVendorsService.getVendorById(id);
  }

  @Post('vendors/:id/decision')
  @ApiOperation({ summary: 'Approve, reject, pause, or resume a vendor' })
  decideVendor(
    @Param('id') id: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(vendorDecisionSchema)) body: VendorDecisionInput,
  ) {
    return this.adminVendorsService.decideVendor(id, adminId, body);
  }

  @Get('change-requests')
  @ApiOperation({ summary: 'List vendor profile change requests' })
  listChangeRequests(@Query('status') status?: string) {
    return this.adminVendorsService.listChangeRequests(status);
  }

  @Post('change-requests/:id/decision')
  @ApiOperation({ summary: 'Approve or reject a vendor profile change request' })
  decideChangeRequest(
    @Param('id') id: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(changeRequestDecisionSchema)) body: ChangeRequestDecisionInput,
  ) {
    return this.adminVendorsService.decideChangeRequest(id, adminId, body);
  }
}
