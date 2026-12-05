import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/tokens';

export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <View style={styles.box}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: 32, alignItems: 'center', justifyContent: 'center', gap: 12 },
  text: { fontSize: 14, color: colors.textSecondary },
});
