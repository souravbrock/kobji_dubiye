import { StyleSheet, Text, View } from 'react-native';
import { en } from '@kobji/shared';
import { colors, typography } from '../theme/tokens';

interface BrandLogoProps {
  compact?: boolean;
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ compact = false, showTagline = false, size = 'md' }: BrandLogoProps) {
  const iconDim = size === 'lg' ? 68 : size === 'sm' ? 36 : 46;
  const scale = iconDim / 68;

  return (
    <View style={styles.row}>
      <View
        style={[
          styles.emblem,
          {
            width: iconDim,
            height: iconDim,
            borderRadius: Math.round(16 * scale),
          },
        ]}
        accessibilityLabel={en.brand.name}
      >
        {/* Three steam wisps */}
        <View
          style={[
            styles.steamRow,
            {
              gap: Math.max(3, Math.round(6 * scale)),
              marginBottom: Math.max(1, Math.round(3 * scale)),
            },
          ]}
        >
          <View
            style={[
              styles.steam,
              {
                width: Math.max(2, Math.round(3 * scale)),
                height: Math.max(4, Math.round(8 * scale)),
              },
            ]}
          />
          <View
            style={[
              styles.steam,
              {
                width: Math.max(2, Math.round(3 * scale)),
                height: Math.max(5, Math.round(9 * scale)),
              },
            ]}
          />
          <View
            style={[
              styles.steam,
              {
                width: Math.max(2, Math.round(3 * scale)),
                height: Math.max(4, Math.round(8 * scale)),
              },
            ]}
          />
        </View>

        {/* White thali plate with Haldi Gold inner ring and 3 katori bowls */}
        <View
          style={[
            styles.plate,
            {
              width: Math.round(42 * scale),
              height: Math.round(42 * scale),
              borderRadius: Math.round(21 * scale),
              padding: Math.max(2, Math.round(3.5 * scale)),
            },
          ]}
        >
          <View
            style={[
              styles.plateRing,
              {
                borderRadius: Math.round(18 * scale),
                borderWidth: Math.max(1.5, Math.round(2.5 * scale)),
              },
            ]}
          >
            <View
              style={[
                styles.katori,
                {
                  width: Math.max(5, Math.round(9 * scale)),
                  height: Math.max(5, Math.round(9 * scale)),
                  borderRadius: Math.max(3, Math.round(4.5 * scale)),
                  backgroundColor: colors.secondary,
                },
              ]}
            />
            <View style={[styles.katoriRow, { gap: Math.max(3, Math.round(6 * scale)) }]}>
              <View
                style={[
                  styles.katori,
                  {
                    width: Math.max(5, Math.round(9 * scale)),
                    height: Math.max(5, Math.round(9 * scale)),
                    borderRadius: Math.max(3, Math.round(4.5 * scale)),
                    backgroundColor: colors.success,
                  },
                ]}
              />
              <View
                style={[
                  styles.katori,
                  {
                    width: Math.max(5, Math.round(9 * scale)),
                    height: Math.max(5, Math.round(9 * scale)),
                    borderRadius: Math.max(3, Math.round(4.5 * scale)),
                    backgroundColor: '#9E2813',
                  },
                ]}
              />
            </View>
          </View>
        </View>
      </View>

      {!compact ? (
        <View style={styles.textWrap}>
          <Text style={[styles.title, size === 'lg' && styles.titleLg]}>{en.brand.name}</Text>
          <Text style={[styles.subtitle, size === 'lg' && styles.subtitleLg]}>
            {en.brand.nativeName}
          </Text>
          {showTagline ? <Text style={styles.tagline}>{en.brand.tagline}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  emblem: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  steamRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  steam: {
    backgroundColor: colors.textInverse,
    borderRadius: 99,
    opacity: 0.95,
  },
  plate: {
    backgroundColor: colors.textInverse,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plateRing: {
    width: '100%',
    height: '100%',
    borderColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  katoriRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  katori: {},
  textWrap: {
    flexShrink: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.primary,
    fontFamily: typography.fontFamily.heading,
    lineHeight: 22,
  },
  titleLg: {
    fontSize: 28,
    lineHeight: 32,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    fontFamily: typography.fontFamily.bengali,
  },
  subtitleLg: {
    fontSize: 18,
  },
  tagline: {
    fontSize: 13,
    color: colors.textSecondary,
    fontFamily: typography.fontFamily.sans,
    marginTop: 2,
  },
});
