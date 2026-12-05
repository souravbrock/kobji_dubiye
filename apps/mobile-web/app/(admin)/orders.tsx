import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Card,
  EmptyState,
  Input,
  LoadingState,
  StatusBadge,
  Tabs,
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { adminListAllOrders } from '../../src/lib/order-management-api';
import { colors } from '../../src/theme/tokens';

export default function AdminOrdersScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [groupBy, setGroupBy] = useState<'none' | 'vendor' | 'customer'>('none');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<Awaited<ReturnType<typeof adminListAllOrders>> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await adminListAllOrders(accessToken, { groupBy, search });
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken, groupBy, search]);

  return (
    <View style={styles.container}>
      <Input
        label="Search Orders"
        value={search}
        onChangeText={setSearch}
        placeholder="Order #, customer, or vendor"
      />
      <Tabs
        items={[
          { key: 'none', label: 'All Orders' },
          { key: 'vendor', label: 'Group by Vendor' },
          { key: 'customer', label: 'Group by Customer' },
        ]}
        activeKey={groupBy}
        onChange={setGroupBy}
      />

      {loading ? (
        <LoadingState message="Loading orders..." />
      ) : data?.groups ? (
        data.groups.length === 0 ? (
          <EmptyState title="No matching orders" />
        ) : (
          data.groups.map((g) => (
            <Card key={g.key} title={g.label} subtitle={`${g.orders.length} order(s)`}>
              {g.orders.map((o) => (
                <View key={String(o.id)} style={styles.row}>
                  <Text style={styles.orderNum}>{String(o.orderNumber)}</Text>
                  <StatusBadge status={String(o.status)} />
                </View>
              ))}
            </Card>
          ))
        )
      ) : !data?.items?.length ? (
        <EmptyState title="No orders found" />
      ) : (
        data.items.map((o) => (
          <Card
            key={String(o.id)}
            title={`${String(o.orderNumber)} — ₹${(Number(o.customerTotalPaise) / 100).toFixed(0)}`}
            subtitle={`Type: ${String(o.orderType)}`}
          >
            <StatusBadge status={String(o.status)} />
          </Card>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  orderNum: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
});
