import { Slot } from 'expo-router';
import { AppShell } from '../../src/components/AppShell';
import { ADMIN_TABS } from '../../src/navigation/role-tabs';

export default function AdminLayout() {
  return (
    <AppShell roleTitle="Admin Console" tabs={ADMIN_TABS}>
      <Slot />
    </AppShell>
  );
}
