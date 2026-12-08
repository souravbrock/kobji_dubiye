import { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { HealthResponse, en } from '@kobji/shared';
import { fetchApiHealth, getApiBaseUrl } from '../src/lib/api';

export default function HomeScreen() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const checkHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchApiHealth();
      setHealth(result);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : en.health.unreachable);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void checkHealth();
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>{en.brand.name}</Text>
        <Text style={styles.nativeTitle}>{en.brand.nativeName}</Text>
        <Text style={styles.tagline}>{en.brand.tagline}</Text>

        <View style={styles.statusBox}>
          <Text style={styles.statusLabel}>
            {en.common.status}:{' '}
            {loading ? en.health.checking : health ? en.health.connected : en.health.unreachable}
          </Text>
          <Text style={styles.meta}>API: {getApiBaseUrl()}</Text>
          {health ? (
            <Text style={styles.meta}>
              {health.service} ({health.timezone}) — {health.timestamp}
            </Text>
          ) : null}
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </View>

        <Pressable
          style={styles.button}
          onPress={() => void checkHealth()}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{en.common.retry}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8EC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#EADFD5',
    gap: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#2A1D14',
  },
  nativeTitle: {
    fontSize: 22,
    fontWeight: '600',
    color: '#D1381F',
  },
  tagline: {
    fontSize: 15,
    color: '#6B5547',
    lineHeight: 22,
  },
  statusBox: {
    backgroundColor: '#FAF4EE',
    borderRadius: 12,
    padding: 14,
    gap: 4,
    marginTop: 8,
  },
  statusLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2A1D14',
  },
  meta: {
    fontSize: 12,
    color: '#6E5A4F',
  },
  errorText: {
    fontSize: 12,
    color: '#B42318',
    marginTop: 4,
  },
  button: {
    marginTop: 8,
    backgroundColor: '#D1381F',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
