import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  AppModal,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingState,
  StatusBadge,
  Tabs,
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import {
  listVendorOrdersBucket,
  updateVendorOrderStatus,
} from '../../src/lib/order-management-api';
import { colors } from '../../src/theme/tokens';

const NEXT_STATUS_MAP: Record<
  string,
  { label: string; toStatus: 'PREPARING' | 'PACKING' | 'PACKED' | 'READY_FOR_PICKUP' }
> = {
  RECEIVED: { label: 'Accept -> Preparing', toStatus: 'PREPARING' },
  PREPARING: { label: 'Move to Packing', toStatus: 'PACKING' },
  PACKING: { label: 'Mark Packed', toStatus: 'PACKED' },
  PACKED: { label: 'Ready for Pickup', toStatus: 'READY_FOR_PICKUP' },
};

export default function VendorOrdersScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [bucket, setBucket] = useState<'PRESENT' | 'FUTURE' | 'PAST'>('PRESENT');
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [rejectOrderId, setRejectOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadOrders = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await listVendorOrdersBucket(accessToken, bucket);
      setOrders(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, [accessToken, bucket]);

  const handleAdvance = async (
    orderId: string,
    toStatus: 'PREPARING' | 'PACKING' | 'PACKED' | 'READY_FOR_PICKUP' | 'REJECTED',
    reason?: string,
  ) => {
    if (!accessToken) return;
    try {
      await updateVendorOrderStatus(accessToken, orderId, { toStatus, reason });
      showToast(`Order moved to ${toStatus.replace(/_/g, ' ')}`, 'success');
      setRejectOrderId(null);
      setRejectReason('');
      await loadOrders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  return (
    <View style={styles.container}>
      <Tabs
        items={[
          { key: 'PRESENT', label: 'Present' },
          { key: 'FUTURE', label: 'Future' },
          { key: 'PAST', label: 'Past' },
        ]}
        activeKey={bucket}
        onChange={setBucket}
      />

      {loading ? (
        <LoadingState message="Loading orders..." />
      ) : orders.length === 0 ? (
        <EmptyState title={`No ${bucket.toLowerCase()} orders`} />
      ) : (
        orders.map((o) => {
          const id = String(o.id);
          const status = String(o.status);
          const next = NEXT_STATUS_MAP[status];
          const items = (o.items as Array<Record<string, unknown>> | undefined) ?? [];
          return (
            <Card
              key={id}
              title={`${String(o.orderNumber)} — ₹${(Number(o.vendorSubtotalPaise) / 100).toFixed(0)}`}
              subtitle={`Customer: ${String(o.customerName)} • ${String(o.orderType)}`}
            >
              <StatusBadge status={status} />
              <Text style={styles.meta}>
                Items: {items.map((it) => `${String(it.name)} × ${String(it.quantity)}`).join(', ')}
              </Text>
              <View style={styles.actions}>
                {next ? (
                  <Button
                    title={next.label}
                    onPress={() => void handleAdvance(id, next.toStatus)}
                  />
                ) : null}
                {status === 'RECEIVED' ? (
                  <Button title="Reject" variant="danger" onPress={() => setRejectOrderId(id)} />
                ) : null}
              </View>
            </Card>
          );
        })
      )}

      <AppModal
        visible={Boolean(rejectOrderId)}
        title="Reject Order"
        onClose={() => setRejectOrderId(null)}
      >
        <Input
          label="Reason for rejection"
          value={rejectReason}
          onChangeText={setRejectReason}
          placeholder="e.g. Ingredients unavailable"
        />
        <Button
          title="Confirm Reject"
          variant="danger"
          disabled={!rejectReason.trim()}
          onPress={() => {
            if (rejectOrderId) {
              void handleAdvance(rejectOrderId, 'REJECTED', rejectReason.trim());
            }
          }}
        />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  meta: { fontSize: 13, color: colors.textSecondary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
