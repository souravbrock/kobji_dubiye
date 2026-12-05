export interface NavTabConfig {
  name: string;
  label: string;
  href: string;
}

export const CUSTOMER_TABS: NavTabConfig[] = [
  { name: 'index', label: 'Ad-hoc', href: '/(customer)' },
  { name: 'daily', label: 'Daily', href: '/(customer)/daily' },
  { name: 'party', label: 'Party', href: '/(customer)/party' },
  { name: 'orders-profile', label: 'Orders & Profile', href: '/(customer)/orders-profile' },
];

export const VENDOR_TABS: NavTabConfig[] = [
  { name: 'index', label: 'Orders', href: '/(vendor)' },
  { name: 'food', label: 'Food Details', href: '/(vendor)/food' },
  { name: 'party-bids', label: 'Party Bids', href: '/(vendor)/party-bids' },
  { name: 'profile', label: 'Profile & Support', href: '/(vendor)/profile' },
];

export const DELIVERY_TABS: NavTabConfig[] = [
  { name: 'index', label: 'Home', href: '/(delivery)' },
  { name: 'deliveries', label: 'My Deliveries', href: '/(delivery)/deliveries' },
  { name: 'history', label: 'History', href: '/(delivery)/history' },
  { name: 'earnings', label: 'Earnings', href: '/(delivery)/earnings' },
  { name: 'profile', label: 'Profile', href: '/(delivery)/profile' },
];

export const ADMIN_TABS: NavTabConfig[] = [
  { name: 'index', label: 'Monitoring', href: '/(admin)' },
  { name: 'vendors', label: 'Vendors', href: '/(admin)/vendors' },
  { name: 'agents', label: 'Agents', href: '/(admin)/agents' },
  { name: 'food', label: 'Food', href: '/(admin)/food' },
  { name: 'orders', label: 'Orders', href: '/(admin)/orders' },
  { name: 'daily', label: 'Daily', href: '/(admin)/daily' },
  { name: 'party', label: 'Party', href: '/(admin)/party' },
  { name: 'payments', label: 'Payments', href: '/(admin)/payments' },
  { name: 'tickets', label: 'Tickets', href: '/(admin)/tickets' },
  { name: 'settings', label: 'Settings', href: '/(admin)/settings' },
];
