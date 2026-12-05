import { SafeAreaView, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card } from '../../src/components/ui';
import { colors } from '../../src/theme/tokens';

export default function PrivacyPolicyScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Button title="← Back" variant="ghost" onPress={() => router.back()} />
        <Card title="Privacy Policy — Kobji Dubiye (কব্জি ডুবিয়ে)">
          <Text style={styles.text}>
            1. Data We Collect: Name, email, Indian phone number, delivery/pickup addresses (with
            coordinates inside active service zones), order history, and UPI reference numbers. We
            never store bank-card or debit/credit card numbers.
          </Text>
          <Text style={styles.text}>
            2. Delivery Agent Privacy & Location: Location is collected only after explicit consent,
            only while the agent is Online or on an active delivery, and is automatically deleted
            after 30 days.
          </Text>
          <Text style={styles.text}>
            3. Masked Contact & Order Safety: Delivery agents see only the customer&apos;s first
            name, delivery address, and a masked phone number. KYC documents (FSSAI, Govt ID,
            Driving Licence, RC, Insurance) are stored privately and accessed only via short-lived
            signed URLs.
          </Text>
          <Text style={styles.text}>
            4. Contact: For data deletion or privacy requests, raise a support ticket in the app or
            email support@kobjidubiye.in.
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  text: { fontSize: 14, color: colors.textSecondary, lineHeight: 21 },
});
