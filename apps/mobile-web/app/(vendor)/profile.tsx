import { View } from 'react-native';
import { SupportTicketsPanel } from '../../src/components/SupportTicketsPanel';
import { VendorOnboardingForm } from '../../src/components/VendorOnboardingForm';

export default function VendorProfileScreen() {
  return (
    <View style={{ gap: 20 }}>
      <VendorOnboardingForm />
      <SupportTicketsPanel />
    </View>
  );
}
