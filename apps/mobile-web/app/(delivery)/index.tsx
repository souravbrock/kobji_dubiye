import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { en } from '@kobji/shared';
import { useAuth } from '../../src/context/AuthContext';

export default function DeliveryHomeScreen() {
  const { user, logout } = useAuth();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <Text style={styles.title}>Delivery Agent Portal — {user?.fullName}</Text>
        <Text style={styles.subtitle}>
          Sections: Home | My Deliveries | History | Earnings | Profile
        </Text>
        <Pressable style={styles.button} onPress={() => void logout()}>
          <Text style={styles.buttonText}>{en.auth.logout}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFF8F1',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 24,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: '700', color: '#2B1B12' },
  subtitle: { fontSize: 14, color: '#5B463B' },
  button: {
    backgroundColor: '#A63A1E',
    borderRadius: 10,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#FFF', fontWeight: '600' },
});
