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
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { getMyAgentProfile } from '../../src/lib/agent-admin-api';
import {
  getDeliveryEarnings,
  grantLocationConsent,
  listMyAssignments,
  respondToAssignment,
  toggleAgentOnline,
} from '../../src/lib/delivery-api';
import { colors } from '../../src/theme/tokens';

export default function DeliveryHomeScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(false);
  const [consentGranted, setConsentGranted] = useState(false);
  const [dailyTotalPaise, setDailyTotalPaise] = useState(0);
  const [offers, setOffers] = useState<Array<Record<string, unknown>>>([]);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const [profileRes, assignRes, earnRes] = await Promise.all([
        getMyAgentProfile(accessToken),
        listMyAssignments(accessToken),
        getDeliveryEarnings(accessToken),
      ]);
      if (profileRes.agent) {
        setIsOnline(Boolean(profileRes.agent.isOnline));
        setConsentGranted(Boolean(profileRes.agent.locationConsentGranted));
      }
      setOffers(assignRes.filter((a) => a.status === 'OFFERED'));
      setDailyTotalPaise(earnRes.dailyTotalPaise);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load home', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken]);

  const handleToggleOnline = async () => {
    if (!accessToken) return;
    if (!consentGranted && !isOnline) {
      await grantLocationConsent(accessToken);
      setConsentGranted(true);
    }
    const next = !isOnline;
    await toggleAgentOnline(accessToken, next);
    setIsOnline(next);
    showToast(next ? 'You are now Online (location tracking active)' : 'You are Offline', 'info');
  };

  if (loading) return <LoadingState message="Loading agent home..." />;

  return (
    <View style={styles.container}>
      <Card
        title={isOnline ? 'Status: Online' : 'Status: Offline'}
        subtitle="Location is shared only while Online or on an active delivery (deleted after 30 days)."
      >
        <StatusBadge status={isOnline ? 'ONLINE' : 'PAUSED'} />
        <Text style={styles.meta}>
          Today&apos;s Earnings: ₹{(dailyTotalPaise / 100).toFixed(0)}
        </Text>
        <Button
          title={isOnline ? 'Go Offline' : 'Consent & Go Online'}
          variant={isOnline ? 'outline' : 'primary'}
          onPress={() => void handleToggleOnline()}
        />
      </Card>

      {offers.length === 0 ? (
        <EmptyState
          title="No pending delivery offers"
          description="New assignments appear here with a 2-minute countdown."
        />
      ) : (
        offers.map((offer) => {
          const id = String(offer.id);
          const order = offer.order as Record<string, unknown>;
          return (
            <Card
              key={id}
              title={`New Offer: ${String(order.orderNumber)}`}
              subtitle={`Pickup: ${String(order.vendorName)} • Fee: ₹${(Number(offer.feePaise) / 100).toFixed(0)}`}
            >
              <Text style={styles.meta}>
                Accept before{' '}
                {new Date(String(offer.offerExpiresAt)).toLocaleTimeString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                })}
              </Text>
              <View style={styles.actions}>
                <Button
                  title="Accept"
                  onPress={async () => {
                    if (!accessToken) return;
                    await respondToAssignment(accessToken, id, { decision: 'ACCEPT' });
                    showToast('Delivery accepted!', 'success');
                    await load();
                  }}
                />
                <Button title="Reject" variant="danger" onPress={() => setRejectId(id)} />
              </View>
            </Card>
          );
        })
      )}

      <AppModal
        visible={Boolean(rejectId)}
        title="Reject Assignment"
        onClose={() => setRejectId(null)}
      >
        <Input label="Reason (required)" value={rejectReason} onChangeText={setRejectReason} />
        <Button
          title="Confirm Reject"
          variant="danger"
          disabled={!rejectReason.trim()}
          onPress={async () => {
            if (!accessToken || !rejectId) return;
            await respondToAssignment(accessToken, rejectId, {
              decision: 'REJECT',
              rejectReason: rejectReason.trim(),
            });
            setRejectId(null);
            setRejectReason('');
            await load();
          }}
        />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  meta: { fontSize: 13, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10 },
});
