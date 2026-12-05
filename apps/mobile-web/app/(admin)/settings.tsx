import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  AppModal,
  Button,
  Card,
  Input,
  LoadingState,
  StatusBadge,
  useToast,
} from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import {
  adminCreateServiceZone,
  adminGetSettings,
  adminUpdateConfig,
} from '../../src/lib/vendor-admin-api';
import { colors } from '../../src/theme/tokens';

export default function AdminSettingsScreen() {
  const { accessToken } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [upiId, setUpiId] = useState('kobjidubiye@upi');
  const [marginPercent, setMarginPercent] = useState('10');
  const [dailyFeeInr, setDailyFeeInr] = useState('15');
  const [adhocFeeInr, setAdhocFeeInr] = useState('25');
  const [dailyCutoffHours, setDailyCutoffHours] = useState('24');
  const [partyBiddingHours, setPartyBiddingHours] = useState('48');

  const [zones, setZones] = useState<Array<Record<string, unknown>>>([]);
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [zoneName, setZoneName] = useState('');
  const [zoneLat, setZoneLat] = useState('22.5744');
  const [zoneLng, setZoneLng] = useState('88.4904');
  const [zoneRadius, setZoneRadius] = useState('3000');

  const loadSettings = async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await adminGetSettings(accessToken);
      if (res.config) {
        setUpiId(String(res.config.businessUpiId ?? 'kobjidubiye@upi'));
        setMarginPercent(String(res.config.platformMarginPercent ?? 10));
        setDailyFeeInr(String(Number(res.config.dailyDeliveryFeePaise ?? 1500) / 100));
        setAdhocFeeInr(String(Number(res.config.adhocDeliveryFeePaise ?? 2500) / 100));
        setDailyCutoffHours(String(res.config.dailyCutoffHours ?? 24));
        setPartyBiddingHours(String(res.config.partyBiddingWindowHours ?? 48));
      }
      setZones(res.serviceZones);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load settings', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, [accessToken]);

  const handleSaveConfig = async () => {
    if (!accessToken) return;
    try {
      await adminUpdateConfig(accessToken, {
        businessUpiId: upiId.trim(),
        platformMarginPercent: Number(marginPercent),
        dailyDeliveryFeePaise: Math.round(Number(dailyFeeInr) * 100),
        adhocDeliveryFeePaise: Math.round(Number(adhocFeeInr) * 100),
        dailyCutoffHours: Number(dailyCutoffHours),
        partyBiddingWindowHours: Number(partyBiddingHours),
      });
      showToast('Platform settings saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    }
  };

  const handleCreateZone = async () => {
    if (!accessToken || !zoneName.trim()) return;
    try {
      await adminCreateServiceZone(accessToken, {
        name: zoneName.trim(),
        type: 'RADIUS',
        centerLat: Number(zoneLat),
        centerLng: Number(zoneLng),
        radiusMeters: Number(zoneRadius),
        isActive: true,
      });
      showToast('Service zone created', 'success');
      setZoneModalOpen(false);
      setZoneName('');
      await loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create zone', 'error');
    }
  };

  if (loading) return <LoadingState message="Loading settings..." />;

  return (
    <View style={styles.container}>
      <Card
        title="Platform Settings"
        subtitle="Platform margin is applied silently to customer prices; delivery fees are itemised separately."
      >
        <Input label="Business UPI ID" value={upiId} onChangeText={setUpiId} />
        <Input
          label="Platform Margin (%)"
          value={marginPercent}
          onChangeText={setMarginPercent}
          keyboardType="numeric"
        />
        <Input
          label="Daily Flat Delivery Fee (INR)"
          value={dailyFeeInr}
          onChangeText={setDailyFeeInr}
          keyboardType="numeric"
        />
        <Input
          label="Ad-hoc Flat Delivery Fee (INR)"
          value={adhocFeeInr}
          onChangeText={setAdhocFeeInr}
          keyboardType="numeric"
        />
        <Input
          label="Daily Cut-off Window (hours before meal)"
          value={dailyCutoffHours}
          onChangeText={setDailyCutoffHours}
          keyboardType="numeric"
        />
        <Input
          label="Party Bidding Window (hours)"
          value={partyBiddingHours}
          onChangeText={setPartyBiddingHours}
          keyboardType="numeric"
        />
        <Button title="Save Settings" onPress={() => void handleSaveConfig()} />
      </Card>

      <Card title="Active Service Zones">
        {zones.map((z) => (
          <View key={String(z.id)} style={styles.zoneRow}>
            <Text style={styles.zoneName}>{String(z.name)}</Text>
            <StatusBadge status={z.isActive ? 'ACTIVE' : 'PAUSED'} />
          </View>
        ))}
        <Button title="Add Service Zone" variant="outline" onPress={() => setZoneModalOpen(true)} />
      </Card>

      <AppModal
        visible={zoneModalOpen}
        title="Add Service Zone"
        onClose={() => setZoneModalOpen(false)}
      >
        <Input label="Zone Name" value={zoneName} onChangeText={setZoneName} />
        <Input
          label="Center Latitude"
          value={zoneLat}
          onChangeText={setZoneLat}
          keyboardType="numeric"
        />
        <Input
          label="Center Longitude"
          value={zoneLng}
          onChangeText={setZoneLng}
          keyboardType="numeric"
        />
        <Input
          label="Radius (meters)"
          value={zoneRadius}
          onChangeText={setZoneRadius}
          keyboardType="numeric"
        />
        <Button title="Create Zone" onPress={() => void handleCreateZone()} />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  zoneRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  zoneName: { fontSize: 14, fontWeight: '600', color: colors.textPrimary, flex: 1 },
});
