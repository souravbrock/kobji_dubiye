import 'dotenv/config';
import { randomBytes, scryptSync } from 'node:crypto';
import {
  AccountStatus,
  ApprovalStatus,
  DeliveryPricingType,
  DietaryType,
  MealType,
  MenuSectionType,
  OrderType,
  PrismaClient,
  ServiceZoneType,
  TransportMode,
  UserRole,
} from '@prisma/client';

const prisma = new PrismaClient();

function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export async function runSeed(client: PrismaClient = prisma): Promise<void> {
  // 1. Launch Service Zone: Shukhobrishti, New Town, Kolkata
  const zone = await client.serviceZone.upsert({
    where: { name: 'Shukhobrishti, New Town, Kolkata' },
    update: {
      type: ServiceZoneType.RADIUS,
      centerLat: 22.5744,
      centerLng: 88.4904,
      radiusMeters: 3000,
      isActive: true,
    },
    create: {
      name: 'Shukhobrishti, New Town, Kolkata',
      type: ServiceZoneType.RADIUS,
      centerLat: 22.5744,
      centerLng: 88.4904,
      radiusMeters: 3000,
      isActive: true,
    },
  });

  // 2. Default System Configuration
  await client.systemConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      businessUpiId: 'kobjidubiye@upi',
      platformMarginPercent: 10,
      dailyDeliveryFeePaise: 1500,
      adhocDeliveryFeePaise: 2000,
      dailyCutoffHours: 24,
      partyLockDays: 7,
      partyBiddingWindowHours: 48,
      partyShortBiddingHours: 24,
      partyPaymentWindowHours: 24,
      autoDispatchEnabled: false,
    },
  });

  // 3. Delivery Fee Rules (idempotent check)
  const existingRules = await client.deliveryFeeRule.count({
    where: { serviceZoneId: zone.id },
  });
  if (existingRules === 0) {
    await client.deliveryFeeRule.createMany({
      data: [
        {
          serviceZoneId: zone.id,
          orderType: OrderType.DAILY,
          pricingType: DeliveryPricingType.FLAT,
          flatFeePaise: 1500,
          isActive: true,
        },
        {
          serviceZoneId: zone.id,
          orderType: OrderType.ADHOC,
          pricingType: DeliveryPricingType.FLAT,
          flatFeePaise: 2500,
          isActive: true,
        },
        {
          serviceZoneId: zone.id,
          orderType: OrderType.PARTY,
          pricingType: DeliveryPricingType.DISTANCE_MODE,
          transportMode: TransportMode.BIKE,
          baseFeePaise: 10000,
          perKmFeePaise: 1200,
          minGuests: 1,
          maxGuests: 25,
          isActive: true,
        },
        {
          serviceZoneId: zone.id,
          orderType: OrderType.PARTY,
          pricingType: DeliveryPricingType.DISTANCE_MODE,
          transportMode: TransportMode.CAR,
          baseFeePaise: 30000,
          perKmFeePaise: 2500,
          minGuests: 26,
          maxGuests: 75,
          isActive: true,
        },
        {
          serviceZoneId: zone.id,
          orderType: OrderType.PARTY,
          pricingType: DeliveryPricingType.DISTANCE_MODE,
          transportMode: TransportMode.VAN,
          baseFeePaise: 60000,
          perKmFeePaise: 4000,
          minGuests: 76,
          maxGuests: 1000,
          isActive: true,
        },
      ],
    });
  }

  // 4. Seed Admin Account
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@Kobji123!';
  await client.user.upsert({
    where: { email: 'admin@kobjidubiye.in' },
    update: {},
    create: {
      fullName: 'Kobji Dubiye Admin',
      email: 'admin@kobjidubiye.in',
      phone: '+919000000001',
      passwordHash: hashPassword(adminPassword),
      role: UserRole.ADMIN,
      status: AccountStatus.APPROVED,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
  });

  // 5. Catalog Categories & Dishes
  const categories = [
    {
      name: 'Breakfast Classics',
      slug: 'breakfast-classics',
      mealType: MealType.BREAKFAST,
      sectionType: MenuSectionType.GENERAL,
      sortOrder: 1,
    },
    {
      name: 'Starters',
      slug: 'starters',
      mealType: MealType.LUNCH,
      sectionType: MenuSectionType.STARTER,
      sortOrder: 2,
    },
    {
      name: 'Main Course',
      slug: 'main-course',
      mealType: MealType.LUNCH,
      sectionType: MenuSectionType.MAIN_COURSE,
      sortOrder: 3,
    },
    {
      name: 'Desserts',
      slug: 'desserts',
      mealType: MealType.DINNER,
      sectionType: MenuSectionType.DESSERT,
      sortOrder: 4,
    },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categories) {
    const saved = await client.catalogCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, sortOrder: cat.sortOrder },
      create: cat,
    });
    categoryMap.set(cat.slug, saved.id);
  }

  const dishes = [
    {
      categorySlug: 'breakfast-classics',
      name: 'Luchi & Aloor Dom',
      description: '4 fluffy luchis served with spiced baby potato curry',
      dietaryType: DietaryType.VEG,
    },
    {
      categorySlug: 'starters',
      name: 'Bhetki Fish Fry',
      description: 'Kolkata-style crumb-fried bhetki fillet with kasundi',
      dietaryType: DietaryType.FISH,
    },
    {
      categorySlug: 'starters',
      name: 'Beguni',
      description: 'Crispy besan-battered aubergine fritters',
      dietaryType: DietaryType.VEG,
    },
    {
      categorySlug: 'main-course',
      name: 'Steamed Basmati Rice & Sonali Moong Dal',
      description: 'Fragrant rice paired with roasted yellow moong dal',
      dietaryType: DietaryType.VEG,
    },
    {
      categorySlug: 'main-course',
      name: 'Rui Macher Kalia',
      description: 'Rohu fish simmered in rich onion-tomato gravy',
      dietaryType: DietaryType.FISH,
    },
    {
      categorySlug: 'main-course',
      name: 'Kosha Mangsho',
      description: 'Slow-cooked Bengali mutton curry',
      dietaryType: DietaryType.MUTTON,
    },
    {
      categorySlug: 'main-course',
      name: 'Chicken Dakbungalow',
      description: 'Classic homestyle chicken curry with egg and potato',
      dietaryType: DietaryType.CHICKEN,
    },
    {
      categorySlug: 'desserts',
      name: 'Chhanar Payesh',
      description: 'Slow-reduced milk pudding with fresh cottage cheese',
      dietaryType: DietaryType.VEG,
    },
  ];

  const dishMap = new Map<string, string>();
  for (const dish of dishes) {
    const categoryId = categoryMap.get(dish.categorySlug);
    if (!categoryId) continue;
    const saved = await client.catalogDish.upsert({
      where: { categoryId_name: { categoryId, name: dish.name } },
      update: { description: dish.description, dietaryType: dish.dietaryType },
      create: {
        categoryId,
        name: dish.name,
        description: dish.description,
        dietaryType: dish.dietaryType,
      },
    });
    dishMap.set(dish.name, saved.id);
  }

  // 6. Sample Approved Vendors
  const sampleVendors = [
    {
      email: 'annapurna.kitchen@kobjidubiye.in',
      phone: '+919000000101',
      fullName: 'Ananya Chatterjee',
      businessName: 'Maa Annapurna Kitchen',
      fssaiNumber: '12824000001001',
      line1: 'Tower M-12, Shukhobrishti, Action Area III',
      lat: 22.5749,
      lng: 88.4908,
      thaliName: 'Homestyle Rohu Fish Thali',
      thaliPricePaise: 18000,
      thaliItems: [
        'Steamed Basmati Rice',
        'Sonali Moong Dal',
        'Aloo Bhaja',
        'Rui Macher Kalia',
        'Chutney',
      ],
    },
    {
      email: 'newtown.tiffin@kobjidubiye.in',
      phone: '+919000000102',
      fullName: 'Subrata Mukherjee',
      businessName: 'New Town Homestyle Tiffin',
      fssaiNumber: '12824000001002',
      line1: 'Block B-04, Shukhobrishti, New Town',
      lat: 22.5738,
      lng: 88.4896,
      thaliName: 'Classic Bengali Veg Thali',
      thaliPricePaise: 13000,
      thaliItems: [
        'Steamed Basmati Rice',
        'Sonali Moong Dal',
        'Beguni',
        'Aloo Posto',
        'Chhanar Payesh',
      ],
    },
  ];

  for (const v of sampleVendors) {
    const vendorUser = await client.user.upsert({
      where: { email: v.email },
      update: {},
      create: {
        fullName: v.fullName,
        email: v.email,
        phone: v.phone,
        passwordHash: hashPassword('Vendor@Kobji123!'),
        role: UserRole.VENDOR,
        status: AccountStatus.APPROVED,
        isEmailVerified: true,
        timezone: 'Asia/Kolkata',
      },
    });

    const existingVendor = await client.vendor.findUnique({
      where: { userId: vendorUser.id },
    });

    if (!existingVendor) {
      const address = await client.address.create({
        data: {
          userId: vendorUser.id,
          serviceZoneId: zone.id,
          label: 'Kitchen Pickup',
          line1: v.line1,
          city: 'Kolkata',
          postalCode: '700135',
          latitude: v.lat,
          longitude: v.lng,
          isDefault: true,
        },
      });

      const vendor = await client.vendor.create({
        data: {
          userId: vendorUser.id,
          serviceZoneId: zone.id,
          businessName: v.businessName,
          isBusiness: false,
          govtIdName: v.fullName,
          contactPhone: v.phone,
          contactEmail: v.email,
          pickupAddressId: address.id,
          fssaiNumber: v.fssaiNumber,
          bankAccountNumber: '00010100012345',
          bankIfsc: 'SBIN0000001',
          bankAccountName: v.fullName,
          operatingHours: {
            breakfast: '07:30-10:30',
            lunch: '12:00-15:00',
            dinner: '19:30-22:30',
          },
          serviceRadiusMeters: 3000,
          approvalStatus: AccountStatus.APPROVED,
          isLocked: true,
        },
      });

      await client.thali.create({
        data: {
          vendorId: vendor.id,
          name: v.thaliName,
          itemsSummary: v.thaliItems,
          vendorPricePaise: v.thaliPricePaise,
          approvalStatus: ApprovalStatus.APPROVED,
          isActive: true,
        },
      });

      const riceDishId = dishMap.get('Steamed Basmati Rice & Sonali Moong Dal');
      const fishDishId = dishMap.get('Rui Macher Kalia');
      if (riceDishId && fishDishId) {
        await client.menu.create({
          data: {
            vendorId: vendor.id,
            label: 'Homestyle Lunch Combo',
            mealType: MealType.LUNCH,
            vendorPricePaise: v.thaliPricePaise,
            isAvailableForDaily: true,
            approvalStatus: ApprovalStatus.APPROVED,
            items: {
              create: [
                {
                  catalogDishId: riceDishId,
                  sectionType: MenuSectionType.MAIN_COURSE,
                },
                {
                  catalogDishId: fishDishId,
                  sectionType: MenuSectionType.MAIN_COURSE,
                },
              ],
            },
          },
        });
      }
    }
  }
}

if (require.main === module) {
  runSeed()
    .then(() => {
      console.log('Seed data loaded successfully.');
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
