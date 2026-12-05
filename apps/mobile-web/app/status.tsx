import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { en } from '@kobji/shared';
import { useAuth } from '../src/context/AuthContext';

export default function AccountStatusScreen() {
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();

  const statusText = (() => {
    switch (user?.status) {
      case 'REJECTED':
        return en.auth.rejectedMessage;
      case 'SUSPENDED':
        return en.auth.suspendedMessage;
      case 'PAUSED':
        return en.auth.pausedMessage;
      default:
        return en.auth.pendingMessage;
    }
  })();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <Text style={styles.title}>{en.auth.statusScreenTitle}</Text>
        <Text style={styles.badge}>{user?.status ?? 'PENDING'}</Text>
        <Text style={styles.body}>{statusText}</Text>
        {user?.statusReason ? <Text style={styles.reason}>Reason: {user.statusReason}</Text> : null}

        {user?.role === 'VENDOR' ? (
          <Pressable
            style={styles.secondaryButton}
            onPress={() => router.push('/vendor-onboarding')}
          >
            <Text style={styles.secondaryText}>Complete / View Vendor Onboarding Details</Text>
          </Pressable>
        ) : null}

        {user?.role === 'DELIVERY_AGENT' ? (
          <Pressable
            style={styles.secondaryButton}
            onPress={() => router.push('/agent-onboarding')}
          >
            <Text style={styles.secondaryText}>Complete / View Agent Onboarding Details</Text>
          </Pressable>
        ) : null}

        <Pressable style={styles.secondaryButton} onPress={() => void refreshUser()}>
          <Text style={styles.secondaryText}>Refresh Status</Text>
        </Pressable>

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
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#EADFD5',
    gap: 12,
  },
  title: { fontSize: 22, fontWeight: '700', color: '#2B1B12' },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#FEF0C7',
    color: '#B54708',
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    fontSize: 12,
  },
  body: { fontSize: 15, color: '#5B463B', lineHeight: 22 },
  reason: { fontSize: 13, color: '#B42318', fontWeight: '600' },
  button: {
    backgroundColor: '#A63A1E',
    borderRadius: 10,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  secondaryButton: {
    borderWidth: 1,
    borderColor: '#A63A1E',
    borderRadius: 10,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: '#A63A1E', fontSize: 14, fontWeight: '600' },
});
