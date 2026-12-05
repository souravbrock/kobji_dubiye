import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, EmptyState, LoadingState, StatusBadge, useToast } from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { getDeliveryEarnings } from '../../src/lib/delivery-api';
import { colors } from '../../src/theme/tokens';

export default function DeliveryEarningsScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<Awaited<ReturnType<typeof getDeliveryEarnings>> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!accessToken) return;
    getDeliveryEarnings(accessToken)
      .then(setData)
      .catch((err) =>
        showToast(err instanceof Error ? err.message : 'Unable to load earnings', 'error'),
      )
      .finally(() => setLoading(false));
  }, [accessToken]);

  if (loading) return <LoadingState message="Loading earnings..." />;
  if (!data) return <EmptyState title="No earnings data" />;

  return (
    <View style={styles.container}>
      <Card title="Earnings Summary" subtitle={data.note}>
        <Text style={styles.metric}>Today: ₹{(data.dailyTotalPaise / 100).toFixed(2)}</Text>
        <Text style={styles.metric}>This Week: ₹{(data.weeklyTotalPaise / 100).toFixed(2)}</Text>
        <StatusBadge status={data.employmentType} />
      </Card>

      {data.earnings.length === 0 ? (
        <EmptyState title="No delivery earnings yet" />
      ) : (
        data.earnings.map((e) => (
          <Card key={String(e.id)} title={`₹${(Number(e.totalPaise) / 100).toFixed(2)}`}>
            <StatusBadge status={String(e.payoutStatus)} />
          </Card>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  metric: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
});
