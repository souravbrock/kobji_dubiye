import { SafeAreaView, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card } from '../../src/components/ui';
import { colors } from '../../src/theme/tokens';

export default function TermsOfServiceScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Button title="← Back" variant="ghost" onPress={() => router.back()} />
        <Card title="Terms of Service — Kobji Dubiye (কব্জি ডুবিয়ে)">
          <Text style={styles.text}>
            1. Marketplace Scope: Kobji Dubiye connects customers in active service zones (launching
            in Shukhobrishti, New Town, Kolkata) with FSSAI-registered home cooks and food
            businesses, fulfilled by approved delivery agents.
          </Text>
          <Text style={styles.text}>
            2. Payments: Orders are paid via UPI QR to the platform UPI ID. Orders are sent to
            vendors only after admin verification of the UPI reference number. Delivery agents never
            collect cash from customers.
          </Text>
          <Text style={styles.text}>
            3. Daily Subscriptions & Party Catering: Daily meal edits/skips are locked 24 hours
            before the meal. Party catering orders are locked 7 days before the event; editing an
            open Party order clears existing bids and restarts the reverse auction.
          </Text>
          <Text style={styles.text}>
            4. Jurisdiction: Governed by the laws of India, with exclusive jurisdiction in Kolkata,
            West Bengal.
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
