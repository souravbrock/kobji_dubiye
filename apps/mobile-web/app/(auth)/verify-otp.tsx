import { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { en, verifySignupOtpSchema } from '@kobji/shared';
import { verifySignupOtp } from '../../src/lib/auth-api';

export default function VerifyOtpScreen() {
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const router = useRouter();
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(60);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const parsed = verifySignupOtpSchema.safeParse({ email, otp });

  const handleVerify = async () => {
    if (!parsed.success) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await verifySignupOtp(parsed.data);
      router.replace({
        pathname: '/(auth)/set-password',
        params: { setupToken: res.setupToken },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <Text style={styles.title}>{en.auth.verifyOtpTitle}</Text>
        <Text style={styles.subtitle}>{en.auth.verifyOtpSubtitle}</Text>
        <Text style={styles.email}>{email}</Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TextInput
          style={styles.input}
          value={otp}
          onChangeText={setOtp}
          keyboardType="number-pad"
          maxLength={6}
          placeholder={en.auth.otpPlaceholder}
        />

        <Pressable
          style={[styles.button, (!parsed.success || submitting) && styles.buttonDisabled]}
          disabled={!parsed.success || submitting}
          onPress={() => void handleVerify()}
        >
          <Text style={styles.buttonText}>{en.auth.verifyOtpButton}</Text>
        </Pressable>

        <Text style={styles.cooldown}>
          {cooldown > 0 ? `Resend available in ${cooldown}s` : 'Go back to Sign up to resend OTP'}
        </Text>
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
  subtitle: { fontSize: 14, color: '#6B5547' },
  email: { fontSize: 14, fontWeight: '600', color: '#D1381F' },
  input: {
    borderWidth: 1,
    borderColor: '#D6C8BC',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 20,
    letterSpacing: 6,
    textAlign: 'center',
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
  cooldown: { fontSize: 12, color: '#6E5A4F', textAlign: 'center' },
});
