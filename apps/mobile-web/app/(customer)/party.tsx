import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PARTY_SECTIONS, PartySectionType } from '@kobji/shared';
import { MapPicker, PickedLocation } from '../../src/components/MapPicker';
import {
  AppModal,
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
import { markPaymentPaid } from '../../src/lib/adhoc-api';
import { listCatalogDishes } from '../../src/lib/catalog-api';
import { createPartyEvent, editPartyEvent, listMyPartyEvents } from '../../src/lib/party-api';
import { colors, radii } from '../../src/theme/tokens';

export default function CustomerPartyScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [events, setEvents] = useState<Array<Record<string, unknown>>>([]);
  const [dishes, setDishes] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eventName, setEventName] = useState('');
  const [eventIso, setEventIso] = useState(
    new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
  );
  const [guestCount, setGuestCount] = useState('30');
  const [items, setItems] = useState<
    Array<{ sectionType: PartySectionType; catalogDishId: string }>
  >([]);
  const [location, setLocation] = useState<PickedLocation>({
    latitude: 22.5744,
    longitude: 88.4904,
    formattedAddress: 'Shukhobrishti, Action Area III, New Town, Kolkata 700135',
  });

  const [payModal, setPayModal] = useState<Record<string, unknown> | null>(null);
  const [upiRef, setUpiRef] = useState('');

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const [evRes, dRes] = await Promise.all([
        listMyPartyEvents(accessToken),
        listCatalogDishes(),
      ]);
      setEvents(evRes);
      setDishes(dRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load Party events', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken]);

  const addItem = (sectionType: PartySectionType, catalogDishId: string) => {
    if (items.some((i) => i.sectionType === sectionType && i.catalogDishId === catalogDishId)) {
      return;
    }
    setItems((prev) => [...prev, { sectionType, catalogDishId }]);
  };

  const handleSubmit = async () => {
    if (!accessToken || !eventName.trim() || items.length === 0) {
      showToast('Enter event name and add at least one dish', 'error');
      return;
    }
    const iso = new Date(eventIso).toISOString();
    const payload = {
      eventName: eventName.trim(),
      eventAt: iso,
      guestCount: Number(guestCount),
      deliveryLat: location.latitude,
      deliveryLng: location.longitude,
      address: {
        label: 'Event Venue',
        line1: location.formattedAddress,
        city: 'Kolkata',
        postalCode: '700135',
        latitude: location.latitude,
        longitude: location.longitude,
      },
      items,
    };

    try {
      if (editingId) {
        await editPartyEvent(accessToken, editingId, payload);
        showToast('Event updated — bids cleared and auction restarted', 'success');
      } else {
        await createPartyEvent(accessToken, payload);
        showToast('Party catering request opened for vendor bidding!', 'success');
      }
      setFormOpen(false);
      setEditingId(null);
      setItems([]);
      setEventName('');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save event', 'error');
    }
  };

  if (loading) return <LoadingState message="Loading Party catering..." />;

  return (
    <View style={styles.container}>
      <Button
        title="+ Create Party Event"
        onPress={() => {
          setEditingId(null);
          setFormOpen(true);
        }}
      />

      {formOpen ? (
        <Card
          title={editingId ? 'Edit Party Event' : 'New Party Catering Request'}
          subtitle="Locked 7 days before the event. Editing while open clears bids and restarts bidding."
        >
          <Input label="Event Name" value={eventName} onChangeText={setEventName} />
          <Input
            label="Event Date & Time (ISO / YYYY-MM-DDTHH:mm)"
            value={eventIso}
            onChangeText={setEventIso}
          />
          <Input
            label="Number of Guests"
            value={guestCount}
            onChangeText={setGuestCount}
            keyboardType="numeric"
          />

          {PARTY_SECTIONS.map((sec) => {
            const selected = items.filter((i) => i.sectionType === sec);
            const options = dishes
              .filter((d) => !selected.some((s) => s.catalogDishId === String(d.id)))
              .map((d) => ({ label: String(d.name), value: String(d.id) }));

            return (
              <View key={sec} style={styles.sectionBox}>
                <Text style={styles.secTitle}>{sec.replace('_', ' ')}</Text>
                {selected.map((it) => {
                  const dish = dishes.find((d) => String(d.id) === it.catalogDishId);
                  return (
                    <View key={it.catalogDishId} style={styles.itemRow}>
                      <Text style={styles.meta}>{String(dish?.name ?? it.catalogDishId)}</Text>
                      <Pressable
                        onPress={() =>
                          setItems((prev) =>
                            prev.filter(
                              (x) =>
                                !(x.sectionType === sec && x.catalogDishId === it.catalogDishId),
                            ),
                          )
                        }
                      >
                        <Text style={styles.remove}>Remove</Text>
                      </Pressable>
                    </View>
                  );
                })}
                <Dropdown
                  placeholder={selected.length === 0 ? 'Add item' : 'Add more'}
                  options={options}
                  value={null}
                  onChange={(dishId) => addItem(sec, dishId)}
                />
              </View>
            );
          })}

          <MapPicker label="Venue Location" value={location} onChange={setLocation} />
          <View style={styles.actions}>
            <Button title="Submit Event" onPress={() => void handleSubmit()} />
            <Button title="Cancel" variant="outline" onPress={() => setFormOpen(false)} />
          </View>
        </Card>
      ) : null}

      {events.length === 0 ? (
        <EmptyState
          title="No Party events yet"
          description="Tap Create Party Event above to request bids."
        />
      ) : (
        events.map((ev) => {
          const id = String(ev.id);
          const payments = (ev.payments as Array<Record<string, unknown>> | undefined) ?? [];
          const pendingPayment = payments.find((p) => p.status === 'AWAITING_PAYMENT');
          return (
            <Card
              key={id}
              title={String(ev.eventName)}
              subtitle={`${String(ev.guestCount)} guests • ${new Date(String(ev.eventAt)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`}
            >
              <StatusBadge status={String(ev.biddingStatus)} />
              <Text style={styles.meta}>
                Current Lowest Bid:{' '}
                {ev.lowestCustomerPerGuestPaise
                  ? `₹${(Number(ev.lowestCustomerPerGuestPaise) / 100).toFixed(0)} / guest`
                  : 'No bids yet'}
              </Text>
              {ev.deliveryFeePaise ? (
                <Text style={styles.meta}>
                  Delivery Fee: ₹{(Number(ev.deliveryFeePaise) / 100).toFixed(0)}
                </Text>
              ) : null}
              <View style={styles.actions}>
                {!ev.isLocked && ev.biddingStatus === 'OPEN' ? (
                  <Button
                    title="Edit Event"
                    variant="outline"
                    onPress={() => {
                      setEditingId(id);
                      setEventName(String(ev.eventName));
                      setGuestCount(String(ev.guestCount));
                      setFormOpen(true);
                    }}
                  />
                ) : null}
                {pendingPayment ? (
                  <Button title="Pay Now (UPI QR)" onPress={() => setPayModal(pendingPayment)} />
                ) : null}
              </View>
            </Card>
          );
        })
      )}

      <AppModal
        visible={Boolean(payModal)}
        title="Pay Party Order via UPI"
        onClose={() => setPayModal(null)}
      >
        {payModal ? (
          <View style={styles.container}>
            <Text style={styles.secTitle}>
              Total: ₹{(Number(payModal.amountPaise) / 100).toFixed(2)}
            </Text>
            <Text style={styles.meta}>{String(payModal.upiQrPayload)}</Text>
            <Input label="UPI Reference Number" value={upiRef} onChangeText={setUpiRef} />
            <Button
              title="I Have Paid"
              disabled={upiRef.trim().length < 6}
              onPress={async () => {
                if (!accessToken) return;
                await markPaymentPaid(accessToken, String(payModal.id), {
                  upiReferenceNumber: upiRef.trim(),
                });
                showToast('Marked paid — awaiting admin verification', 'success');
                setPayModal(null);
              }}
            />
          </View>
        ) : null}
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  sectionBox: { backgroundColor: colors.surfaceMuted, borderRadius: radii.md, padding: 10, gap: 6 },
  secTitle: { fontSize: 13, fontWeight: '700', color: colors.primary },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  remove: { fontSize: 12, fontWeight: '700', color: colors.danger },
  meta: { fontSize: 13, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10 },
});
