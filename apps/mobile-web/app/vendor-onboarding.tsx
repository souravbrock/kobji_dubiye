import { SafeAreaView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { VendorOnboardingForm } from '../src/components/VendorOnboardingForm';
import { Button } from '../src/components/ui';
import { colors } from '../src/theme/tokens';

export default function VendorOnboardingScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe}>
      <Button title="← Back to Status" variant="ghost" onPress={() => router.back()} />
      <VendorOnboardingForm />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background, padding: 16, gap: 8 },
});
