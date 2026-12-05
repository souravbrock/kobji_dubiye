import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NotificationCentre } from '../../src/components/NotificationCentre';
import { SupportTicketsPanel } from '../../src/components/SupportTicketsPanel';
import {
  AppModal,
  Button,
  Card,
  EmptyState,
  LoadingState,
  StatusBadge,
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import {
  cancelMyOrder,
  getMyOrderTracking,
  listMyOrders,
} from '../../src/lib/order-management-api';
import { colors } from '../../src/theme/tokens';

export default function CustomerOrdersProfileScreen() {
  const { accessToken, user, logout } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [tracking, setTracking] = useState<Record<string, unknown> | null>(null);

  const loadOrders = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await listMyOrders(accessToken);
      setOrders(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, [accessToken]);

  const openTracking = async (orderId: string) => {
    if (!accessToken) return;
    try {
      const res = await getMyOrderTracking(accessToken, orderId);
      setTracking(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load tracking', 'error');
    }
  };

  return (
    <View style={styles.container}>
      <Card
        title={user?.fullName ?? 'Profile'}
        subtitle={`${user?.email ?? ''} • ${user?.phone ?? ''}`}
      >
        <Button title="Log Out" variant="outline" onPress={() => void logout()} />
      </Card>

      {loading ? (
        <LoadingState message="Loading your orders..." />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Your Ad-hoc, Daily, and Party orders will appear here."
        />
      ) : (
        orders.map((o) => {
          const id = String(o.id);
          const status = String(o.status);
          return (
            <Card
              key={id}
              title={`${String(o.orderNumber)} — ₹${(Number(o.customerTotalPaise) / 100).toFixed(0)}`}
              subtitle={`Type: ${String(o.orderType)}`}
            >
              <StatusBadge status={status} />
              <View style={styles.actions}>
                <Button
                  title="Track Order"
                  variant="outline"
                  onPress={() => void openTracking(id)}
                />
                {status === 'AWAITING_PAYMENT' || status === 'RECEIVED' ? (
                  <Button
                    title="Cancel"
                    variant="danger"
                    onPress={async () => {
                      if (!accessToken) return;
                      await cancelMyOrder(accessToken, id);
                      showToast('Order cancelled', 'info');
                      await loadOrders();
                    }}
                  />
                ) : null}
              </View>
            </Card>
          );
        })
      )}

      <AppModal
        visible={Boolean(tracking)}
        title="Live Order Tracking"
        onClose={() => setTracking(null)}
      >
        {tracking ? (
          <View style={styles.container}>
            <StatusBadge status={String(tracking.status)} />
            {((tracking.statusHistory as Array<Record<string, unknown>> | undefined) ?? []).map(
              (h) => (
                <Text key={String(h.id)} style={styles.timeline}>
                  • {String(h.toStatus).replace(/_/g, ' ')} (
                  {new Date(String(h.createdAt)).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                  })}
                  )
                </Text>
              ),
            )}
          </View>
        ) : null}
      </AppModal>

      <NotificationCentre />
      <SupportTicketsPanel />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  actions: { flexDirection: 'row', gap: 10 },
  timeline: { fontSize: 13, color: colors.textSecondary },
});
