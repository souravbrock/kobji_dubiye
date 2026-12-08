import { useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { en, forgotPasswordSchema, resetPasswordSchema } from '@kobji/shared';
import { forgotPassword, resetPassword } from '../../src/lib/auth-api';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canRequest = forgotPasswordSchema.safeParse({ email }).success;
  const canReset = resetPasswordSchema.safeParse({ email, otp, newPassword }).success;

  const handleRequest = async () => {
    setError(null);
    try {
      const res = await forgotPassword({ email });
      setMessage(res.message);
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset OTP');
    }
  };

  const handleReset = async () => {
    setError(null);
    try {
      const res = await resetPassword({ email, otp, newPassword });
      setMessage(res.message);
      router.replace('/(auth)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <Text style={styles.title}>{en.auth.forgotPasswordTitle}</Text>
        {message ? <Text style={styles.info}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder={en.auth.email}
        />

        {step === 'email' ? (
          <Pressable
            style={[styles.button, !canRequest && styles.buttonDisabled]}
            disabled={!canRequest}
            onPress={() => void handleRequest()}
          >
            <Text style={styles.buttonText}>{en.auth.sendOtp}</Text>
          </Pressable>
        ) : (
          <>
            <TextInput
              style={styles.input}
              value={otp}
              onChangeText={setOtp}
              keyboardType="number-pad"
              maxLength={6}
              placeholder={en.auth.otpPlaceholder}
            />
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="New password"
            />
            <Pressable
              style={[styles.button, !canReset && styles.buttonDisabled]}
              disabled={!canReset}
              onPress={() => void handleReset()}
            >
              <Text style={styles.buttonText}>{en.auth.resetPasswordButton}</Text>
            </Pressable>
          </>
        )}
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
  info: {
    backgroundColor: '#ECFDF3',
    color: '#2F7D4B',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
  },
});
