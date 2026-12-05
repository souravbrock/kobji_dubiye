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
import {
  adminAwardNextParty,
  adminCancelParty,
  adminClosePartyAuction,
  adminListPartyEvents,
} from '../../src/lib/party-api';
import { colors } from '../../src/theme/tokens';

export default function AdminPartyScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [events, setEvents] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await adminListPartyEvents(accessToken);
      setEvents(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load Party auctions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken]);

  if (loading) return <LoadingState message="Loading Party auctions..." />;
  if (events.length === 0) return <EmptyState title="No Party events yet" />;

  return (
    <View style={styles.container}>
      {events.map((ev) => {
        const id = String(ev.id);
        const status = String(ev.biddingStatus);
        const bids = (ev.bids as Array<Record<string, unknown>> | undefined) ?? [];
        return (
          <Card
            key={id}
            title={`${String(ev.eventName)} (${String(ev.guestCount)} guests)`}
            subtitle={`Mode: ${String(ev.assignedMode ?? ev.recommendedMode)}`}
          >
            <StatusBadge status={status} />
            {bids.map((b) => {
              const vendor = b.vendor as Record<string, unknown> | undefined;
              return (
                <Text key={String(b.id)} style={styles.meta}>
                  • {String(vendor?.businessName ?? 'Vendor')}: ₹
                  {(Number(b.perGuestVendorPaise) / 100).toFixed(0)}/guest ({String(b.status)})
                </Text>
              );
            })}
            <View style={styles.actions}>
              {status === 'OPEN' ? (
                <Button
                  title="Close & Award"
                  onPress={async () => {
                    if (!accessToken) return;
                    await adminClosePartyAuction(accessToken, id);
                    showToast('Auction closed', 'success');
                    await load();
                  }}
                />
              ) : null}
              {status === 'AWARDED' ? (
                <Button
                  title="Award Next-Lowest"
                  variant="secondary"
                  onPress={async () => {
                    if (!accessToken) return;
                    await adminAwardNextParty(accessToken, id);
                    showToast('Awarded to next-lowest bidder', 'info');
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
                    await adminCancelParty(accessToken, id);
                    showToast('Event cancelled', 'info');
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
