import { useState } from 'react';
import { Image, ImageStyle, StyleSheet, Text, View } from 'react-native';
import { colors, radii } from '../../theme/tokens';

interface OptimizedImageProps {
  uri?: string | null;
  alt: string;
  width?: number;
  height?: number;
  style?: ImageStyle;
}

export function OptimizedImage({ uri, alt, width = 88, height = 88, style }: OptimizedImageProps) {
  const [failed, setFailed] = useState(false);

  if (!uri || failed) {
    return (
      <View
        style={[styles.fallback, { width, height }, style]}
        accessibilityLabel={alt}
        accessibilityRole="image"
      >
        <Text style={styles.fallbackText}>{alt.slice(0, 2).toUpperCase()}</Text>
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      accessibilityLabel={alt}
      resizeMode="cover"
      onError={() => setFailed(true)}
      style={[{ width, height, borderRadius: radii.md }, style]}
    />
  );
}

const styles = StyleSheet.create({
  fallback: {
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  fallbackText: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
});
