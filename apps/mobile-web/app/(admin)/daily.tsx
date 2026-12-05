import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Button,
  Card,
  EmptyState,
  LoadingState,
  StatusBadge,
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { adminListDailySubscriptions, adminUpdateDailyStatus } from '../../src/lib/daily-api';
import { colors } from '../../src/theme/tokens';

export default function AdminDailyScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();
  const [subs, setSubs] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await adminListDailySubscriptions(accessToken);
      setSubs(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load subscriptions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken]);

  if (loading) return <LoadingState message="Loading daily subscriptions..." />;
  if (subs.length === 0) return <EmptyState title="No Daily subscriptions yet" />;

  return (
    <View style={styles.container}>
      {subs.map((s) => {
        const id = String(s.id);
        const status = String(s.status);
        const customer = s.customer as Record<string, unknown> | undefined;
        return (
          <Card
            key={id}
            title={`${String(customer?.fullName ?? 'Customer')} — ${String(s.month)}/${String(s.year)}`}
            subtitle={`Total: ₹${(Number(s.totalPayablePaise) / 100).toFixed(0)}`}
          >
            <StatusBadge status={status} />
            <Text style={styles.meta}>
              Scheduled meals: {((s.plans as unknown[] | undefined) ?? []).length}
            </Text>
            <View style={styles.actions}>
              {status === 'ACTIVE' ? (
                <Button
                  title="Pause"
                  variant="secondary"
                  onPress={async () => {
                    if (!accessToken) return;
                    await adminUpdateDailyStatus(accessToken, id, { status: 'PAUSED' });
                    showToast('Subscription paused', 'info');
                    await load();
                  }}
                />
              ) : null}
              {status === 'PAUSED' ? (
                <Button
                  title="Resume"
                  onPress={async () => {
                    if (!accessToken) return;
                    await adminUpdateDailyStatus(accessToken, id, { status: 'ACTIVE' });
                    showToast('Subscription resumed', 'success');
                    await load();
                  }}
                />
              ) : null}
              {status !== 'CANCELLED' ? (
                <Button
                  title="Cancel"
                  variant="danger"
                  onPress={async () => {
                    if (!accessToken) return;
                    await adminUpdateDailyStatus(accessToken, id, { status: 'CANCELLED' });
                    showToast('Subscription cancelled', 'info');
                    await load();
                  }}
                />
              ) : null}
            </View>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  meta: { fontSize: 13, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10 },
});
