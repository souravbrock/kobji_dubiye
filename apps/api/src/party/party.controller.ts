import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AdminPartyBoundsInput,
  CreatePartyEventInput,
  EditPartyEventInput,
  PlacePartyBidInput,
  adminPartyBoundsSchema,
  createPartyEventSchema,
  editPartyEventSchema,
  placePartyBidSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PartyService } from './party.service';

@ApiTags('Party Catering & Auctions')
@ApiBearerAuth()
@Controller()
export class PartyController {
  constructor(private readonly partyService: PartyService) {}

  @Post('party/events')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiOperation({ summary: 'Create a Party catering event and open reverse auction' })
  createEvent(
    @CurrentUser('id') customerId: string,
    @Body(new ZodValidationPipe(createPartyEventSchema)) body: CreatePartyEventInput,
  ) {
    return this.partyService.createEvent(customerId, body);
  }

  @Patch('party/events/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiOperation({ summary: 'Edit Party event (clears bids & restarts bidding; locked <= 7 days)' })
  editEvent(
    @CurrentUser('id') customerId: string,
    @Param('id') eventId: string,
    @Body(new ZodValidationPipe(editPartyEventSchema)) body: EditPartyEventInput,
  ) {
    return this.partyService.editEvent(customerId, eventId, body);
  }

  @Get('party/events/my')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  listMyEvents(@CurrentUser('id') customerId: string) {
    return this.partyService.listMyEvents(customerId);
  }

  @Get('vendor/party/open')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  listOpenForVendor(@CurrentUser('id') userId: string) {
    return this.partyService.listOpenAuctionsForVendor(userId);
  }

  @Post('vendor/party/:id/bid')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  placeBid(
    @CurrentUser('id') userId: string,
    @Param('id') eventId: string,
    @Body(new ZodValidationPipe(placePartyBidSchema)) body: PlacePartyBidInput,
  ) {
    return this.partyService.placeBid(userId, eventId, body);
  }

  @Get('admin/party/events')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  adminListEvents() {
    return this.partyService.adminListEvents();
  }

  @Post('admin/party/:id/close')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  closeAuction(@Param('id') eventId: string, @CurrentUser('id') adminId: string) {
    return this.partyService.closeAndAwardAuction(eventId, adminId);
  }

  @Post('admin/party/:id/award-next')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  awardNext(@Param('id') eventId: string, @CurrentUser('id') adminId: string) {
    return this.partyService.awardNextLowestBidder(eventId, adminId);
  }

  @Patch('admin/party/:id/bounds')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  updateBounds(
    @Param('id') eventId: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(adminPartyBoundsSchema)) body: AdminPartyBoundsInput,
  ) {
    return this.partyService.adminUpdateBounds(eventId, adminId, body);
  }

  @Post('admin/party/:id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  cancelEvent(@Param('id') eventId: string, @CurrentUser('id') adminId: string) {
    return this.partyService.adminCancelEvent(eventId, adminId);
  }
}
