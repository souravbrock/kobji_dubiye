import { describe, expect, it } from 'vitest';
import { ADMIN_TABS, CUSTOMER_TABS, DELIVERY_TABS, VENDOR_TABS } from '../../navigation/role-tabs';
import { getStatusTone } from '../../theme/tokens';

describe('Design System & Role Navigation', () => {
  it('defines required tabs for each role', () => {
    expect(CUSTOMER_TABS.map((t) => t.label)).toEqual([
      'Ad-hoc',
      'Daily',
      'Party',
      'Orders & Profile',
    ]);
    expect(VENDOR_TABS.map((t) => t.label)).toEqual([
      'Orders',
      'Food Details',
      'Party Bids',
      'Profile & Support',
    ]);
    expect(DELIVERY_TABS.map((t) => t.label)).toEqual([
      'Home',
      'My Deliveries',
      'History',
      'Earnings',
      'Profile',
    ]);
    expect(ADMIN_TABS.length).toBe(10);
  });

  it('maps statuses to semantic badge tones', () => {
    expect(getStatusTone('APPROVED')).toBe('success');
    expect(getStatusTone('PENDING')).toBe('warning');
    expect(getStatusTone('REJECTED')).toBe('danger');
    expect(getStatusTone('OUT_FOR_DELIVERY')).toBe('info');
  });
});
