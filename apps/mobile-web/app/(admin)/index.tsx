import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ADMIN_MONITORING_STATUSES } from '@kobji/shared';
import {
  Button,
  Card,
  Dropdown,
  EmptyState,
  Input,
  LoadingState,
  StatusBadge,
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import {
  adminListOrderMonitoring,
  adminUpdateOrderStatus,
} from '../../src/lib/order-management-api';
import { colors } from '../../src/theme/tokens';

export default function AdminMonitoringScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await adminListOrderMonitoring(accessToken);
      setOrders(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load monitoring queue', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken]);

  const handleUpdate = async (orderId: string, currentStatus: string) => {
    if (!accessToken) return;
    const next = (selectedStatus[orderId] ??
      currentStatus) as (typeof ADMIN_MONITORING_STATUSES)[number];
    try {
      await adminUpdateOrderStatus(accessToken, orderId, {
        toStatus: next,
        reason: reasons[orderId]?.trim() || undefined,
      });
      showToast(`Order updated to ${next}`, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  if (loading) return <LoadingState message="Loading active orders..." />;
  if (orders.length === 0) return <EmptyState title="No active orders in progress" />;

  return (
    <View style={styles.container}>
      {orders.map((o) => {
        const id = String(o.id);
        const status = String(o.status);
        const vendor = o.vendor as Record<string, unknown> | undefined;
        const customer = o.customer as Record<string, unknown> | undefined;
        return (
          <Card
            key={id}
            title={String(o.orderNumber)}
            subtitle={`Vendor: ${String(vendor?.businessName ?? 'N/A')} • Customer: ${String(customer?.fullName ?? '')}`}
          >
            <StatusBadge status={status} />
            <Dropdown
              label="Change Status (reversals require reason & are audit-logged)"
              options={ADMIN_MONITORING_STATUSES.map((s) => ({
                label: s.replace(/_/g, ' '),
                value: s,
              }))}
              value={selectedStatus[id] ?? status}
              onChange={(val) => setSelectedStatus((prev) => ({ ...prev, [id]: val }))}
            />
            <Input
              label="Reason (required for status reversal)"
              value={reasons[id] ?? ''}
              onChangeText={(txt) => setReasons((prev) => ({ ...prev, [id]: txt }))}
            />
            <Button title="Apply Status" onPress={() => void handleUpdate(id, status)} />
            <Text style={styles.meta}>
              History entries: {((o.statusHistory as unknown[] | undefined) ?? []).length}
            </Text>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  meta: { fontSize: 12, color: colors.textMuted },
});
