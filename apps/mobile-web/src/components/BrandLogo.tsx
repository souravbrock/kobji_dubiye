import { StyleSheet, Text, View } from 'react-native';
import { en } from '@kobji/shared';
import { colors, radii } from '../theme/tokens';

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <View style={styles.row}>
      <View style={styles.emblem} accessibilityLabel={en.brand.name}>
        <Text style={styles.emblemText}>ক</Text>
      </View>
      {!compact ? (
        <View>
          <Text style={styles.title}>{en.brand.name}</Text>
          <Text style={styles.subtitle}>{en.brand.nativeName}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emblem: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemText: {
    color: colors.textInverse,
    fontSize: 20,
    fontWeight: '700',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
});
