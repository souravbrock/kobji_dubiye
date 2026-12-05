import { Body, Controller, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MealType, MenuSectionType, UserRole } from '@prisma/client';
import {
  CreateCatalogCategoryInput,
  CreateCatalogDishInput,
  FoodApprovalDecisionInput,
  NewDishRequestInput,
  SetDailyAvailabilityInput,
  UpsertVendorMenuInput,
  createCatalogCategorySchema,
  createCatalogDishSchema,
  foodApprovalDecisionSchema,
  newDishRequestSchema,
  setDailyAvailabilitySchema,
  upsertVendorMenuSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CatalogService } from './catalog.service';

@ApiTags('Catalog & Menus')
@Controller()
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('catalog/categories')
  @ApiOperation({ summary: 'List active catalog categories' })
  listCategories() {
    return this.catalogService.listCategories();
  }

  @Get('catalog/dishes')
  @ApiOperation({ summary: 'List active master catalog dishes' })
  listDishes(
    @Query('sectionType') sectionType?: MenuSectionType,
    @Query('mealType') mealType?: MealType,
  ) {
    return this.catalogService.listDishes(sectionType, mealType);
  }

  @Get('catalog/vendor-menus')
  @ApiOperation({ summary: 'List approved vendor menus for a customer location (margin baked in)' })
  listCustomerMenus(
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('mealType') mealType?: MealType,
  ) {
    return this.catalogService.listCustomerApprovedMenus(Number(lat), Number(lng), mealType);
  }

  // Vendor Menu Builder
  @Get('vendor/menus')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiBearerAuth()
  listVendorMenus(@CurrentUser('id') userId: string) {
    return this.catalogService.listVendorMenus(userId);
  }

  @Post('vendor/menus')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiBearerAuth()
  createVendorMenu(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(upsertVendorMenuSchema)) body: UpsertVendorMenuInput,
  ) {
    return this.catalogService.createVendorMenu(userId, body);
  }

  @Patch('vendor/menus/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiBearerAuth()
  updateVendorMenu(
    @CurrentUser('id') userId: string,
    @Param('id') menuId: string,
    @Body(new ZodValidationPipe(upsertVendorMenuSchema)) body: UpsertVendorMenuInput,
  ) {
    return this.catalogService.updateVendorMenu(userId, menuId, body);
  }

  @Post('vendor/menus/:id/archive')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiBearerAuth()
  archiveVendorMenu(@CurrentUser('id') userId: string, @Param('id') menuId: string) {
    return this.catalogService.archiveVendorMenu(userId, menuId);
  }

  @Put('vendor/menus/:id/availability')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiBearerAuth()
  setMenuAvailability(
    @CurrentUser('id') userId: string,
    @Param('id') menuId: string,
    @Body(new ZodValidationPipe(setDailyAvailabilitySchema)) body: SetDailyAvailabilityInput,
  ) {
    return this.catalogService.setMenuAvailability(userId, menuId, body);
  }

  @Post('vendor/dish-requests')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiBearerAuth()
  requestNewDish(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(newDishRequestSchema)) body: NewDishRequestInput,
  ) {
    return this.catalogService.requestNewDish(userId, body);
  }

  // Admin Catalog & Food Approval
  @Post('admin/catalog/categories')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiBearerAuth()
  createCategory(
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(createCatalogCategorySchema)) body: CreateCatalogCategoryInput,
  ) {
    return this.catalogService.createCategory(adminId, body);
  }

  @Post('admin/catalog/dishes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiBearerAuth()
  createDish(
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(createCatalogDishSchema)) body: CreateCatalogDishInput,
  ) {
    return this.catalogService.createDish(adminId, body);
  }

  @Get('admin/food/menus')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiBearerAuth()
  listAllMenusGrouped(@Query('status') status?: string) {
    return this.catalogService.adminListFoodGroupedByVendor(status);
  }

  @Post('admin/food/menus/:id/decision')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiBearerAuth()
  decideMenu(
    @Param('id') menuId: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(foodApprovalDecisionSchema)) body: FoodApprovalDecisionInput,
  ) {
    return this.catalogService.adminDecideMenu(menuId, adminId, body);
  }
}
