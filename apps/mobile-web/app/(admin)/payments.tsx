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
import { adminDecidePayment, adminListPayments } from '../../src/lib/adhoc-api';
import { colors } from '../../src/theme/tokens';

const PAYMENT_FILTERS = [
  'ALL',
  'MARKED_PAID',
  'AWAITING_PAYMENT',
  'VERIFIED',
  'REJECTED',
  'REFUNDED',
] as const;

export default function AdminPaymentsScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<(typeof PAYMENT_FILTERS)[number]>('MARKED_PAID');
  const [payments, setPayments] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [rejectPaymentId, setRejectPaymentId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadPayments = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await adminListPayments(accessToken, filter);
      setPayments(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load payments', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPayments();
  }, [accessToken, filter]);

  const handleDecision = async (
    paymentId: string,
    decision: 'VERIFY' | 'REJECT' | 'REFUND',
    reason?: string,
  ) => {
    if (!accessToken) return;
    try {
      await adminDecidePayment(accessToken, paymentId, { decision, reason });
      showToast(`Payment ${decision.toLowerCase()}ed`, 'success');
      setRejectPaymentId(null);
      setRejectReason('');
      await loadPayments();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  return (
    <View style={styles.container}>
      <Tabs
        items={PAYMENT_FILTERS.map((f) => ({ key: f, label: f.replace(/_/g, ' ') }))}
        activeKey={filter}
        onChange={setFilter}
      />

      {loading ? (
        <LoadingState message="Loading payments..." />
      ) : payments.length === 0 ? (
        <EmptyState title="No payments in this state" />
      ) : (
        payments.map((p) => {
          const id = String(p.id);
          const status = String(p.status);
          const order = p.order as Record<string, unknown> | undefined;
          const customer = p.customer as Record<string, unknown> | undefined;
          return (
            <Card
              key={id}
              title={`₹${(Number(p.amountPaise) / 100).toFixed(2)} — ${String(order?.orderNumber ?? 'Subscription/Party')}`}
              subtitle={`Customer: ${String(customer?.fullName ?? '')} (${String(customer?.email ?? '')})`}
            >
              <StatusBadge status={status} />
              <Text style={styles.meta}>
                UPI Ref: {p.upiReferenceNumber ? String(p.upiReferenceNumber) : 'Not submitted yet'}
              </Text>
              <View style={styles.actions}>
                {status === 'MARKED_PAID' || status === 'AWAITING_PAYMENT' ? (
                  <>
                    <Button title="Verify" onPress={() => void handleDecision(id, 'VERIFY')} />
                    <Button
                      title="Reject"
                      variant="danger"
                      onPress={() => setRejectPaymentId(id)}
                    />
                  </>
                ) : null}
                {status === 'VERIFIED' ? (
                  <Button
                    title="Record Refund"
                    variant="outline"
                    onPress={() => void handleDecision(id, 'REFUND', 'Refunded by admin')}
                  />
                ) : null}
              </View>
            </Card>
          );
        })
      )}

      <AppModal
        visible={Boolean(rejectPaymentId)}
        title="Reject Payment"
        onClose={() => setRejectPaymentId(null)}
      >
        <Input
          label="Rejection Reason"
          value={rejectReason}
          onChangeText={setRejectReason}
          placeholder="e.g. UTR not found on bank statement"
        />
        <Button
          title="Confirm Rejection"
          variant="danger"
          disabled={!rejectReason.trim()}
          onPress={() => {
            if (rejectPaymentId) {
              void handleDecision(rejectPaymentId, 'REJECT', rejectReason.trim());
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
