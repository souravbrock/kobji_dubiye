import { describe, expect, it } from 'vitest';
import { applyNotRequiredExclusive, computeMealCutoffUtc } from '../index';

describe('daily plan helpers', () => {
  it('enforces exclusive Not Required logic', () => {
    const step1 = applyNotRequiredExclusive({ isNotRequired: true, dietaryTypes: [] }, 'FISH');
    expect(step1).toEqual({ isNotRequired: false, dietaryTypes: ['FISH'] });

    const step2 = applyNotRequiredExclusive(step1, 'NOT_REQUIRED');
    expect(step2).toEqual({ isNotRequired: true, dietaryTypes: [] });
  });

  it('computes 24-hour cut-off in UTC', () => {
    const cutoff = computeMealCutoffUtc('2026-12-20', 'LUNCH', 24);
    expect(cutoff.toISOString()).toBe('2026-12-19T07:00:00.000Z');
  });
});
