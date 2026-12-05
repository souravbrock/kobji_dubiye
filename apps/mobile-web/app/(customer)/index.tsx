import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { MapPicker, PickedLocation } from '../../src/components/MapPicker';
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
import {
  ThaliGroup,
  addToCart,
  checkoutAdhoc,
  getCart,
  listGroupedThalis,
  markPaymentPaid,
} from '../../src/lib/adhoc-api';
import { colors, radii } from '../../src/theme/tokens';

export default function CustomerAdhocScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [location, setLocation] = useState<PickedLocation>({
    latitude: 22.5744,
    longitude: 88.4904,
    formattedAddress: 'Shukhobrishti, Action Area III, New Town, Kolkata 700135',
  });
  const [groups, setGroups] = useState<ThaliGroup[]>([]);
  const [cart, setCart] = useState<Awaited<ReturnType<typeof getCart>> | null>(null);
  const [loading, setLoading] = useState(true);

  const [activePayment, setActivePayment] = useState<Record<string, unknown> | null>(null);
  const [upiRef, setUpiRef] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const thaliGroups = await listGroupedThalis(location.latitude, location.longitude);
      setGroups(thaliGroups);
      if (accessToken) {
        const c = await getCart(accessToken);
        setCart(c);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load thalis', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [accessToken, location.latitude, location.longitude]);

  const handleAdd = async (thaliId: string) => {
    if (!accessToken) return;
    try {
      await addToCart(accessToken, { thaliId, quantity: 1 });
      const c = await getCart(accessToken);
      setCart(c);
      showToast('Added thali to cart', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add thali', 'error');
    }
  };

  const handleCheckout = async () => {
    if (!accessToken) return;
    try {
      const res = await checkoutAdhoc(accessToken, {
        address: {
          label: 'Delivery',
          line1: location.formattedAddress,
          city: 'Kolkata',
          postalCode: '700135',
          latitude: location.latitude,
          longitude: location.longitude,
        },
      });
      setActivePayment(res.payment);
      const c = await getCart(accessToken);
      setCart(c);
      await loadData();
      showToast('Order placed! Complete UPI payment to confirm.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Checkout failed', 'error');
    }
  };

  const handleMarkPaid = async () => {
    if (!accessToken || !activePayment || !upiRef.trim()) return;
    try {
      await markPaymentPaid(accessToken, String(activePayment.id), {
        upiReferenceNumber: upiRef.trim(),
      });
      showToast('Payment marked paid — awaiting admin verification', 'success');
      setActivePayment(null);
      setUpiRef('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit reference', 'error');
    }
  };

  return (
    <View style={styles.container}>
      <MapPicker label="Delivering to" value={location} onChange={setLocation} />

      {cart && cart.items.length > 0 ? (
        <Card title="Your Cart" subtitle={`From ${cart.items[0]?.vendorName}`}>
          {cart.items.map((item) => (
            <View key={item.id} style={styles.cartRow}>
              <Text style={styles.itemText}>
                {item.thaliName} × {item.quantity}
              </Text>
              <Text style={styles.priceText}>₹{(item.lineTotalPaise / 100).toFixed(0)}</Text>
            </View>
          ))}
          <View style={styles.cartRow}>
            <Text style={styles.meta}>Delivery Charge</Text>
            <Text style={styles.meta}>₹{(cart.deliveryFeePaise / 100).toFixed(0)}</Text>
          </View>
          <View style={styles.cartRow}>
            <Text style={styles.totalLabel}>Total Payable</Text>
            <Text style={styles.totalValue}>₹{(cart.totalPaise / 100).toFixed(0)}</Text>
          </View>
          <Button title="Place Order & Get UPI QR" onPress={() => void handleCheckout()} />
        </Card>
      ) : null}

      {loading ? (
        <LoadingState message="Loading fresh thalis..." />
      ) : groups.length === 0 ? (
        <EmptyState
          title="No thalis available here yet"
          description="Approved vendors serving your selected location will appear here."
        />
      ) : (
        groups.map((group) => (
          <Card key={group.vendorId}>
            {group.thalis.map((thali) => (
              <View key={thali.id} style={styles.thaliRow}>
                <View style={styles.thaliPhotoBox}>
                  {thali.photoUrl ? (
                    <Image source={{ uri: thali.photoUrl }} style={styles.thaliPhoto} />
                  ) : (
                    <Text style={styles.photoPlaceholder}>Thali</Text>
                  )}
                </View>
                <View style={styles.thaliInfo}>
                  <Text style={styles.thaliName}>{thali.name}</Text>
                  <Text style={styles.itemsList}>
                    {Array.isArray(thali.itemsSummary) ? thali.itemsSummary.join(', ') : ''}
                  </Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceText}>
                      ₹{(thali.customerPricePaise / 100).toFixed(0)}
                    </Text>
                    <Button
                      title={thali.availableQty > 0 ? 'Add' : 'Sold out'}
                      disabled={thali.availableQty <= 0}
                      onPress={() => void handleAdd(thali.id)}
                    />
                  </View>
                </View>
              </View>
            ))}
            <View style={styles.vendorFooter}>
              <View style={styles.vendorAvatar}>
                <Text style={styles.vendorAvatarText}>{group.vendorName.slice(0, 1)}</Text>
              </View>
              <View>
                <Text style={styles.vendorName}>{group.vendorName}</Text>
                <Text style={styles.meta}>{group.availableThaliCount} thalis available today</Text>
              </View>
            </View>
          </Card>
        ))
      )}

      <AppModal
        visible={Boolean(activePayment)}
        title="Pay via UPI QR"
        onClose={() => setActivePayment(null)}
      >
        {activePayment ? (
          <View style={styles.qrBox}>
            <StatusBadge status={String(activePayment.status)} />
            <Text style={styles.totalValue}>
              Amount: ₹{(Number(activePayment.amountPaise) / 100).toFixed(2)}
            </Text>
            <Text style={styles.meta}>Payee UPI ID: {String(activePayment.payeeUpiId)}</Text>
            <Text style={styles.qrPayload} selectable>
              {String(activePayment.upiQrPayload)}
            </Text>
            <Input
              label="Enter UPI Reference / UTR Number"
              value={upiRef}
              onChangeText={setUpiRef}
              placeholder="e.g. 432198765432"
            />
            <Button
              title="I Have Paid"
              disabled={upiRef.trim().length < 6}
              onPress={() => void handleMarkPaid()}
            />
          </View>
        ) : null}
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  cartRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemText: { fontSize: 14, color: colors.textPrimary, fontWeight: '600' },
  priceText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  totalLabel: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  totalValue: { fontSize: 18, fontWeight: '700', color: colors.primary },
  meta: { fontSize: 13, color: colors.textSecondary },
  thaliRow: {
    flexDirection: 'row',
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  thaliPhotoBox: {
    width: 88,
    height: 88,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thaliPhoto: { width: 88, height: 88 },
  photoPlaceholder: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  thaliInfo: { flex: 1, gap: 6 },
  thaliName: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  itemsList: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  vendorFooter: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 },
  vendorAvatar: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vendorAvatarText: { fontSize: 15, fontWeight: '700', color: colors.primary },
  vendorName: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  qrBox: { gap: 10 },
  qrPayload: {
    fontSize: 12,
    backgroundColor: colors.surfaceMuted,
    padding: 10,
    borderRadius: radii.sm,
    color: colors.textPrimary,
  },
});
