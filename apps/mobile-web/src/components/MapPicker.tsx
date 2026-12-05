import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii } from '../theme/tokens';
import { AppModal, Button, Input } from './ui';

export interface PickedLocation {
  latitude: number;
  longitude: number;
  formattedAddress: string;
}

const LAUNCH_PRESETS: Array<PickedLocation & { name: string }> = [
  {
    name: 'Shukhobrishti Main Gate',
    latitude: 22.5744,
    longitude: 88.4904,
    formattedAddress: 'Shukhobrishti, Action Area III, New Town, Kolkata 700135',
  },
  {
    name: 'Shukhobrishti Tower M-12',
    latitude: 22.5752,
    longitude: 88.4912,
    formattedAddress: 'Tower M-12, Shukhobrishti, New Town, Kolkata 700135',
  },
  {
    name: 'Shukhobrishti Block B-04',
    latitude: 22.5736,
    longitude: 88.4895,
    formattedAddress: 'Block B-04, Shukhobrishti, New Town, Kolkata 700135',
  },
];

export function formatCoordinatesLabel(lat: number, lng: number): string {
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

interface MapPickerProps {
  value: PickedLocation;
  onChange: (location: PickedLocation) => void;
  label?: string;
}

export function MapPicker({
  value,
  onChange,
  label = 'Delivery / Pickup Location',
}: MapPickerProps) {
  const [open, setOpen] = useState(false);
  const [latText, setLatText] = useState(String(value.latitude));
  const [lngText, setLngText] = useState(String(value.longitude));
  const [addressText, setAddressText] = useState(value.formattedAddress);

  const openModal = () => {
    setLatText(String(value.latitude));
    setLngText(String(value.longitude));
    setAddressText(value.formattedAddress);
    setOpen(true);
  };

  const applyConfirm = () => {
    const lat = Number(latText);
    const lng = Number(lngText);
    if (
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return;
    }
    onChange({
      latitude: lat,
      longitude: lng,
      formattedAddress: addressText.trim() || `Location (${formatCoordinatesLabel(lat, lng)})`,
    });
    setOpen(false);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <Pressable style={styles.previewCard} onPress={openModal} accessibilityRole="button">
        <View style={styles.previewText}>
          <Text style={styles.addressText} numberOfLines={2}>
            {value.formattedAddress}
          </Text>
          <Text style={styles.coordsText}>
            Pin: {formatCoordinatesLabel(value.latitude, value.longitude)}
          </Text>
        </View>
        <Text style={styles.pickLink}>Pick on Map</Text>
      </Pressable>

      <AppModal visible={open} title="Pick Exact Location" onClose={() => setOpen(false)}>
        <Text style={styles.sectionHint}>
          Quick presets in Shukhobrishti, New Town (or enter exact coordinates):
        </Text>
        <View style={styles.presetRow}>
          {LAUNCH_PRESETS.map((preset) => (
            <Pressable
              key={preset.name}
              style={styles.presetChip}
              onPress={() => {
                setLatText(String(preset.latitude));
                setLngText(String(preset.longitude));
                setAddressText(preset.formattedAddress);
              }}
            >
              <Text style={styles.presetText}>{preset.name}</Text>
            </Pressable>
          ))}
        </View>

        {Platform.OS === 'web' ? (
          <View style={styles.webMapHint}>
            <Text style={styles.coordsText}>
              Map Pin Preview: {latText}, {lngText}
              {process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
                ? ' (Google Maps key configured)'
                : ' (Set EXPO_PUBLIC_GOOGLE_MAPS_API_KEY for interactive Google Map)'}
            </Text>
          </View>
        ) : null}

        <Input label="Formatted Address" value={addressText} onChangeText={setAddressText} />
        <View style={styles.coordRow}>
          <View style={styles.half}>
            <Input
              label="Latitude"
              value={latText}
              onChangeText={setLatText}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.half}>
            <Input
              label="Longitude"
              value={lngText}
              onChangeText={setLngText}
              keyboardType="numeric"
            />
          </View>
        </View>

        <Button title="Confirm Location" onPress={applyConfirm} />
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  previewCard: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  previewText: { flex: 1, gap: 2 },
  addressText: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  coordsText: { fontSize: 12, color: colors.textMuted },
  pickLink: { fontSize: 13, fontWeight: '700', color: colors.primary },
  sectionHint: { fontSize: 13, color: colors.textSecondary },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
  },
  presetText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  webMapHint: {
    padding: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  coordRow: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
});
