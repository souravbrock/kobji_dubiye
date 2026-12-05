import { Slot } from 'expo-router';
import { AppShell } from '../../src/components/AppShell';
import { VENDOR_TABS } from '../../src/navigation/role-tabs';

export default function VendorLayout() {
  return (
    <AppShell roleTitle="Vendor Portal" tabs={VENDOR_TABS}>
      <Slot />
    </AppShell>
  );
}
