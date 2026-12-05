import { z } from 'zod';

export const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'DINNER'] as const;
export type MealTypeValue = (typeof MEAL_TYPES)[number];

export const MENU_SECTION_TYPES = ['GENERAL', 'STARTER', 'MAIN_COURSE', 'DESSERT'] as const;
export type MenuSectionTypeValue = (typeof MENU_SECTION_TYPES)[number];

export const DIETARY_TYPES = ['VEG', 'EGG', 'FISH', 'CHICKEN', 'MUTTON', 'OTHER'] as const;
export type DietaryTypeValue = (typeof DIETARY_TYPES)[number];

export const createCatalogCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase kebab-case'),
  mealType: z.enum(MEAL_TYPES).optional(),
  sectionType: z.enum(MENU_SECTION_TYPES).default('GENERAL'),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const createCatalogDishSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional(),
  dietaryType: z.enum(DIETARY_TYPES),
  imageUrl: z.string().trim().url().optional().or(z.literal('')),
});

export const menuItemInputSchema = z.object({
  catalogDishId: z.string().uuid(),
  sectionType: z.enum(MENU_SECTION_TYPES).default('GENERAL'),
  quantityNote: z.string().trim().max(80).optional(),
});

export const upsertVendorMenuSchema = z
  .object({
    mealType: z.enum(MEAL_TYPES),
    label: z.string().trim().max(60).optional(),
    vendorPricePaise: z.coerce.number().int().min(100, 'Price must be at least ₹1').max(5000000),
    isAvailableForDaily: z.boolean().default(false),
    items: z.array(menuItemInputSchema).min(1, 'Select at least one dish'),
  })
  .superRefine((val, ctx) => {
    const seen = new Set<string>();
    for (const item of val.items) {
      const key = `${item.sectionType}:${item.catalogDishId}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items'],
          message: 'Duplicate dishes are not allowed in the same menu section',
        });
        break;
      }
      seen.add(key);

      if (val.mealType === 'BREAKFAST' && item.sectionType !== 'GENERAL') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items'],
          message: 'Breakfast menus use a single GENERAL item list',
        });
        break;
      }
    }
  });

export const setDailyAvailabilitySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  availableQty: z.coerce.number().int().min(0).max(5000),
});

export const newDishRequestSchema = z.object({
  dishName: z.string().trim().min(2).max(120),
  mealType: z.enum(MEAL_TYPES),
  sectionType: z.enum(MENU_SECTION_TYPES).default('GENERAL'),
  dietaryType: z.enum(DIETARY_TYPES),
  notes: z.string().trim().max(400).optional(),
});

export const foodApprovalDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'PAUSE', 'RESUME']),
  reason: z.string().trim().max(400).optional(),
});

/**
 * Applies platform margin silently to a vendor price in paise.
 */
export function applyPlatformMarginPaise(vendorPricePaise: number, marginPercent: number): number {
  return Math.round(vendorPricePaise * (1 + marginPercent / 100));
}

/**
 * Formats a menu's price-based display name and disambiguates collisions
 * when a vendor has multiple menus at the same price for a meal.
 */
export function formatMenuDisplayName(
  target: { id: string; mealType: string; vendorPricePaise: number; label?: string | null },
  allMenusInMeal: Array<{
    id: string;
    mealType: string;
    vendorPricePaise: number;
    label?: string | null;
  }>,
): string {
  const inr = `₹${(target.vendorPricePaise / 100).toFixed(target.vendorPricePaise % 100 === 0 ? 0 : 2)}`;
  const collisions = allMenusInMeal.filter(
    (m) => m.mealType === target.mealType && m.vendorPricePaise === target.vendorPricePaise,
  );
  if (collisions.length <= 1) {
    return target.label?.trim() ? `${inr} (${target.label.trim()})` : inr;
  }
  if (target.label?.trim()) {
    return `${inr} (${target.label.trim()})`;
  }
  const index = collisions.findIndex((m) => m.id === target.id) + 1;
  return `${inr} (#${index > 0 ? index : 1})`;
}

export type CreateCatalogCategoryInput = z.infer<typeof createCatalogCategorySchema>;
export type CreateCatalogDishInput = z.infer<typeof createCatalogDishSchema>;
export type UpsertVendorMenuInput = z.infer<typeof upsertVendorMenuSchema>;
export type SetDailyAvailabilityInput = z.infer<typeof setDailyAvailabilitySchema>;
export type NewDishRequestInput = z.infer<typeof newDishRequestSchema>;
export type FoodApprovalDecisionInput = z.infer<typeof foodApprovalDecisionSchema>;
