import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyState, Input, LoadingState, useToast } from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { listOpenPartyForVendor, placeVendorPartyBid } from '../../src/lib/party-api';
import { colors } from '../../src/theme/tokens';

export default function VendorPartyBidsScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [auctions, setAuctions] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [bidsInr, setBidsInr] = useState<Record<string, string>>({});

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await listOpenPartyForVendor(accessToken);
      setAuctions(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load open auctions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken]);

  if (loading) return <LoadingState message="Loading open Party auctions..." />;
  if (auctions.length === 0) {
    return (
      <EmptyState
        title="No matching Party auctions"
        description="Open events in your service zone that match your approved menu dishes will appear here."
      />
    );
  }

  return (
    <View style={styles.container}>
      {auctions.map((a) => {
        const id = String(a.id);
        const items = (a.items as Array<{ dishName: string }> | undefined) ?? [];
        return (
          <Card
            key={id}
            title={`${String(a.eventName)} (${String(a.guestCount)} guests)`}
            subtitle={`Area: ${String(a.area)} • Event: ${new Date(String(a.eventAt)).toLocaleDateString('en-IN')}`}
          >
            <Text style={styles.meta}>Menu: {items.map((i) => i.dishName).join(', ')}</Text>
            <Text style={styles.meta}>
              Current Lowest Bid:{' '}
              {a.currentLowestBidPaise
                ? `₹${(Number(a.currentLowestBidPaise) / 100).toFixed(0)} / guest`
                : 'No bids yet'}
            </Text>
            {a.myActiveBidPaise ? (
              <Text style={styles.myBid}>
                Your Current Bid: ₹{(Number(a.myActiveBidPaise) / 100).toFixed(0)} / guest
              </Text>
            ) : null}

            <Input
              label="Your Per-Guest Bid (INR) — can only lower existing bid"
              value={bidsInr[id] ?? ''}
              onChangeText={(txt) => setBidsInr((prev) => ({ ...prev, [id]: txt }))}
              keyboardType="numeric"
            />
            <Button
              title={a.myActiveBidPaise ? 'Lower Bid' : 'Place Bid'}
              onPress={async () => {
                if (!accessToken) return;
                const paise = Math.round(Number(bidsInr[id]) * 100);
                try {
                  await placeVendorPartyBid(accessToken, id, { perGuestVendorPaise: paise });
                  showToast('Bid submitted!', 'success');
                  await load();
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Bid rejected', 'error');
                }
              }}
            />
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  meta: { fontSize: 13, color: colors.textSecondary },
  myBid: { fontSize: 13, fontWeight: '700', color: colors.primary },
});
