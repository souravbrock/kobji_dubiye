import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  VendorChangeRequestInput,
  VendorOnboardingInput,
  vendorChangeRequestSchema,
  vendorOnboardingSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { VendorsService } from './vendors.service';

@ApiTags('Vendors')
@Controller('vendors')
export class VendorsController {
  constructor(private readonly vendorsService: VendorsService) {}

  @Get('serving')
  @ApiOperation({ summary: 'List approved vendors serving a customer location' })
  listServing(@Query('lat') lat: string, @Query('lng') lng: string) {
    return this.vendorsService.listApprovedServingVendors(Number(lat), Number(lng));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current vendor onboarding profile' })
  getMe(@CurrentUser('id') userId: string) {
    return this.vendorsService.getMyVendorProfile(userId);
  }

  @Post('me/onboarding')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit vendor onboarding details (locks profile after submit)' })
  submitOnboarding(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(vendorOnboardingSchema)) body: VendorOnboardingInput,
  ) {
    return this.vendorsService.submitOnboarding(userId, body);
  }

  @Get('me/change-requests')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List vendor profile change requests' })
  listMyChangeRequests(@CurrentUser('id') userId: string) {
    return this.vendorsService.listMyChangeRequests(userId);
  }

  @Post('me/change-requests')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit a change request for a locked vendor profile' })
  submitChangeRequest(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(vendorChangeRequestSchema)) body: VendorChangeRequestInput,
  ) {
    return this.vendorsService.submitChangeRequest(userId, body);
  }
}
