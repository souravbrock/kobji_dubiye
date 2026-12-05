import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { UNABLE_TO_DELIVER_REASONS } from '@kobji/shared';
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
import { advanceDelivery, initiateMaskedCall, listMyAssignments } from '../../src/lib/delivery-api';
import { colors } from '../../src/theme/tokens';

const NEXT_STEP: Record<
  string,
  {
    label: string;
    toStatus:
      'REACHED_PICKUP' | 'PICKED_UP' | 'OUT_FOR_DELIVERY' | 'REACHED_DESTINATION' | 'DELIVERED';
    needsCode?: boolean;
  }
> = {
  ACCEPTED: { label: 'Reached Pickup', toStatus: 'REACHED_PICKUP' },
  REACHED_PICKUP: { label: 'Confirm Picked Up', toStatus: 'PICKED_UP', needsCode: true },
  PICKED_UP: { label: 'Out for Delivery', toStatus: 'OUT_FOR_DELIVERY' },
  OUT_FOR_DELIVERY: { label: 'Reached Destination', toStatus: 'REACHED_DESTINATION' },
  REACHED_DESTINATION: { label: 'Mark Delivered', toStatus: 'DELIVERED', needsCode: true },
};

export default function DeliveryActiveScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [assignments, setAssignments] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [unableId, setUnableId] = useState<string | null>(null);
  const [unableReason, setUnableReason] =
    useState<(typeof UNABLE_TO_DELIVER_REASONS)[number]>('CUSTOMER_UNREACHABLE');
  const [unableNote, setUnableNote] = useState('');

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await listMyAssignments(accessToken);
      setAssignments(res.filter((a) => a.status !== 'OFFERED'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load deliveries', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [accessToken]);

  if (loading) return <LoadingState message="Loading active deliveries..." />;
  if (assignments.length === 0) return <EmptyState title="No active deliveries" />;

  return (
    <View style={styles.container}>
      {assignments.map((a) => {
        const id = String(a.id);
        const status = String(a.status);
        const order = a.order as Record<string, unknown>;
        const next = NEXT_STEP[status];
        const addr = order.deliveryAddress as Record<string, unknown> | undefined;

        return (
          <Card
            key={id}
            title={String(order.orderNumber)}
            subtitle={`Vendor: ${String(order.vendorName)} • Customer: ${String(order.customerFirstName)}`}
          >
            <StatusBadge status={status} />
            <Text style={styles.meta}>
              Drop: {String(addr?.line1 ?? '')} ({String(order.customerMaskedPhone)})
            </Text>

            {next?.needsCode ? (
              <Input
                label={
                  next.toStatus === 'PICKED_UP' ? 'Vendor Pickup Code' : 'Customer Delivery Code'
                }
                value={codes[id] ?? ''}
                onChangeText={(txt) => setCodes((prev) => ({ ...prev, [id]: txt }))}
                keyboardType="number-pad"
              />
            ) : null}

            <View style={styles.actions}>
              {next ? (
                <Button
                  title={next.label}
                  onPress={async () => {
                    if (!accessToken) return;
                    try {
                      await advanceDelivery(accessToken, id, {
                        toStatus: next.toStatus,
                        verificationCode: next.needsCode ? codes[id] : undefined,
                      });
                      showToast(`Updated to ${next.toStatus}`, 'success');
                      await load();
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Step failed', 'error');
                    }
                  }}
                />
              ) : null}

              {addr?.latitude && addr?.longitude ? (
                <Button
                  title="Navigate"
                  variant="outline"
                  onPress={() =>
                    void Linking.openURL(
                      `https://www.google.com/maps/dir/?api=1&destination=${addr.latitude},${addr.longitude}`,
                    )
                  }
                />
              ) : null}

              <Button
                title="Call Customer"
                variant="ghost"
                onPress={async () => {
                  if (!accessToken) return;
                  const res = await initiateMaskedCall(accessToken, id, 'CUSTOMER');
                  showToast(`Masked call started to ${res.maskedDisplayNumber}`, 'info');
                }}
              />

              {status === 'REACHED_DESTINATION' ? (
                <Button
                  title="Unable to Deliver"
                  variant="danger"
                  onPress={() => setUnableId(id)}
                />
              ) : null}
            </View>
          </Card>
        );
      })}

      <AppModal
        visible={Boolean(unableId)}
        title="Unable to Deliver"
        onClose={() => setUnableId(null)}
      >
        <Dropdown
          label="Reason"
          options={UNABLE_TO_DELIVER_REASONS.map((r) => ({
            label: r.replace(/_/g, ' '),
            value: r,
          }))}
          value={unableReason}
          onChange={(v) => setUnableReason(v as (typeof UNABLE_TO_DELIVER_REASONS)[number])}
        />
        <Input label="Note" value={unableNote} onChangeText={setUnableNote} />
        <Button
          title="Submit"
          variant="danger"
          onPress={async () => {
            if (!accessToken || !unableId) return;
            await advanceDelivery(accessToken, unableId, {
              toStatus: 'UNABLE_TO_DELIVER',
              unableReason,
              unableNote,
            });
            setUnableId(null);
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
