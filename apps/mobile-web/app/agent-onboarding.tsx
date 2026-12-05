import { SafeAreaView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { AgentOnboardingForm } from '../src/components/AgentOnboardingForm';
import { Button } from '../src/components/ui';
import { colors } from '../src/theme/tokens';

export default function AgentOnboardingScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe}>
      <Button title="← Back to Status" variant="ghost" onPress={() => router.back()} />
      <AgentOnboardingForm />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background, padding: 16, gap: 8 },
});
