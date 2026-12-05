import { Slot } from 'expo-router';
import { AppShell } from '../../src/components/AppShell';
import { CUSTOMER_TABS } from '../../src/navigation/role-tabs';

export default function CustomerLayout() {
  return (
    <AppShell roleTitle="Customer" tabs={CUSTOMER_TABS}>
      <Slot />
    </AppShell>
  );
}
