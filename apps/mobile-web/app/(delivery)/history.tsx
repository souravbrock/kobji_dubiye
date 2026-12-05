import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, EmptyState, LoadingState, StatusBadge, useToast } from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { getDeliveryHistory } from '../../src/lib/delivery-api';
import { colors } from '../../src/theme/tokens';

export default function DeliveryHistoryScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!accessToken) return;
    getDeliveryHistory(accessToken)
      .then(setItems)
      .catch((err) =>
        showToast(err instanceof Error ? err.message : 'Unable to load history', 'error'),
      )
      .finally(() => setLoading(false));
  }, [accessToken]);

  if (loading) return <LoadingState message="Loading delivery history..." />;
  if (items.length === 0) return <EmptyState title="No completed deliveries yet" />;

  return (
    <View style={styles.container}>
      {items.map((item) => {
        const order = item.order as Record<string, unknown> | undefined;
        return (
          <Card
            key={String(item.id)}
            title={String(order?.orderNumber ?? 'Order')}
            subtitle={`Distance: ${String(item.distanceKm ?? 0)} km • Fee: ₹${(Number(item.feePaise ?? 0) / 100).toFixed(0)}`}
          >
            <StatusBadge status={String(item.status)} />
            <Text style={styles.meta}>
              Updated:{' '}
              {new Date(String(item.updatedAt)).toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata',
              })}
            </Text>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  meta: { fontSize: 12, color: colors.textMuted },
});
