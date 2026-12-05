import { z } from 'zod';
import { signupAddressSchema } from './auth';
import { MEAL_TYPES } from './catalog';

export const DAILY_DIETARY_OPTIONS = ['CHICKEN', 'MUTTON', 'FISH', 'EGG', 'VEG'] as const;
export type DailyDietaryOption = (typeof DAILY_DIETARY_OPTIONS)[number];

/**
 * Pure UI/domain helper: selecting NOT_REQUIRED clears dietary options,
 * and selecting any dietary option clears NOT_REQUIRED.
 */
export function applyNotRequiredExclusive(
  current: { isNotRequired: boolean; dietaryTypes: DailyDietaryOption[] },
  toggled: DailyDietaryOption | 'NOT_REQUIRED',
): { isNotRequired: boolean; dietaryTypes: DailyDietaryOption[] } {
  if (toggled === 'NOT_REQUIRED') {
    return { isNotRequired: !current.isNotRequired, dietaryTypes: [] };
  }
  const exists = current.dietaryTypes.includes(toggled);
  const nextTypes = exists
    ? current.dietaryTypes.filter((t) => t !== toggled)
    : [...current.dietaryTypes, toggled];
  return {
    isNotRequired: false,
    dietaryTypes: nextTypes,
  };
}

/**
 * Computes meal cut-off timestamp in UTC.
 * Default meal times in Asia/Kolkata (UTC+05:30):
 * - BREAKFAST: 08:00 IST (02:30 UTC)
 * - LUNCH:     12:30 IST (07:00 UTC)
 * - DINNER:    20:00 IST (14:30 UTC)
 */
export function computeMealCutoffUtc(
  dateIso: string,
  mealType: (typeof MEAL_TYPES)[number],
  cutoffHours = 24,
): Date {
  const timeUtcMap: Record<(typeof MEAL_TYPES)[number], string> = {
    BREAKFAST: '02:30:00.000Z',
    LUNCH: '07:00:00.000Z',
    DINNER: '14:30:00.000Z',
  };
  const mealTime = new Date(`${dateIso}T${timeUtcMap[mealType]}`);
  return new Date(mealTime.getTime() - cutoffHours * 60 * 60 * 1000);
}

export const dailyPlanCellSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  mealType: z.enum(MEAL_TYPES),
  vendorId: z.string().uuid().optional(),
  menuId: z.string().uuid().optional(),
  isNotRequired: z.boolean().default(false),
  dietaryTypes: z.array(z.enum(DAILY_DIETARY_OPTIONS)).default([]),
});

export const createDailySubscriptionSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2025).max(2100),
  deliveryAddressId: z.string().uuid().optional(),
  address: signupAddressSchema.optional(),
  cells: z.array(dailyPlanCellSchema).min(1, 'Select at least one meal'),
});

export const updateDailyCellsSchema = z.object({
  cells: z.array(dailyPlanCellSchema).min(1),
});

export const adminDailyStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'CANCELLED']),
  reason: z.string().trim().max(400).optional(),
});

export type DailyPlanCellInput = z.infer<typeof dailyPlanCellSchema>;
export type CreateDailySubscriptionInput = z.infer<typeof createDailySubscriptionSchema>;
export type UpdateDailyCellsInput = z.infer<typeof updateDailyCellsSchema>;
export type AdminDailyStatusInput = z.infer<typeof adminDailyStatusSchema>;
