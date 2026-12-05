import { StyleSheet, Text, View } from 'react-native';
import { BadgeTone, colors, getStatusTone, radii } from '../../theme/tokens';

const toneMap: Record<BadgeTone, { bg: string; text: string }> = {
  success: { bg: colors.successBg, text: colors.success },
  warning: { bg: colors.warningBg, text: colors.warning },
  danger: { bg: colors.dangerBg, text: colors.danger },
  info: { bg: colors.infoBg, text: colors.info },
  neutral: { bg: colors.surfaceMuted, text: colors.textSecondary },
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = getStatusTone(status);
  const palette = toneMap[tone];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.text }]}>
        {label ?? status.replace(/_/g, ' ')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  text: { fontSize: 12, fontWeight: '700' },
});
