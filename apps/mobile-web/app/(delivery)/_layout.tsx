import { Slot } from 'expo-router';
import { AppShell } from '../../src/components/AppShell';
import { DELIVERY_TABS } from '../../src/navigation/role-tabs';

export default function DeliveryLayout() {
  return (
    <AppShell roleTitle="Delivery Agent" tabs={DELIVERY_TABS}>
      <Slot />
    </AppShell>
  );
}
