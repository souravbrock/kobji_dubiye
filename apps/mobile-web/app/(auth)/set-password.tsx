import { useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { en, setPasswordSchema } from '@kobji/shared';
import { useAuth } from '../../src/context/AuthContext';
import { setPassword } from '../../src/lib/auth-api';

export default function SetPasswordScreen() {
  const { setupToken = '' } = useLocalSearchParams<{ setupToken?: string }>();
  const { setSession } = useAuth();
  const [password, setPasswordValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const parsed = setPasswordSchema.safeParse({ setupToken, password });

  const handleSave = async () => {
    if (!parsed.success) return;
    setSubmitting(true);
    setError(null);
    try {
      const tokens = await setPassword(parsed.data);
      setSession(tokens);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <Text style={styles.title}>{en.auth.setPasswordTitle}</Text>
        <Text style={styles.hint}>
          Minimum 8 characters, including uppercase, lowercase, number, and special character.
        </Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPasswordValue}
          secureTextEntry
          placeholder={en.auth.passwordPlaceholder}
        />

        <Pressable
          style={[styles.button, (!parsed.success || submitting) && styles.buttonDisabled]}
          disabled={!parsed.success || submitting}
          onPress={() => void handleSave()}
        >
          <Text style={styles.buttonText}>{en.auth.setPasswordButton}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFF8EC',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#EADFD5',
    gap: 12,
  },
  title: { fontSize: 22, fontWeight: '700', color: '#2A1D14' },
  hint: { fontSize: 13, color: '#6B5547', lineHeight: 19 },
  input: {
    borderWidth: 1,
    borderColor: '#D6C8BC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  button: {
    backgroundColor: '#D1381F',
    borderRadius: 10,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  error: {
    backgroundColor: '#FEF3F2',
    color: '#B42318',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
  },
});
