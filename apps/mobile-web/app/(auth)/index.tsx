import { useMemo, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  SELF_REGISTER_ROLES,
  SelfRegisterRole,
  en,
  loginSchema,
  sendSignupOtpSchema,
} from '@kobji/shared';
import { useAuth } from '../../src/context/AuthContext';
import { BrandLogo } from '../../src/components/BrandLogo';
import { MapPicker, PickedLocation } from '../../src/components/MapPicker';
import { loginWithPassword, sendSignupOtp } from '../../src/lib/auth-api';
import { colors, typography } from '../../src/theme/tokens';

export default function AuthEntryScreen() {
  const router = useRouter();
  const { setSession } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>('login');

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Sign-up state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<SelfRegisterRole>('CUSTOMER');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('Kolkata');
  const [postalCode, setPostalCode] = useState('700135');
  const [latitude, setLatitude] = useState('22.5744');
  const [longitude, setLongitude] = useState('88.4904');
  const [pickedLocation, setPickedLocation] = useState<PickedLocation>({
    latitude: 22.5744,
    longitude: 88.4904,
    formattedAddress: 'Shukhobrishti, Action Area III, New Town, Kolkata 700135',
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedSignup = useMemo(
    () =>
      sendSignupOtpSchema.safeParse({
        fullName,
        email,
        phone,
        role,
        address: {
          label: 'Primary',
          line1,
          city,
          postalCode,
          latitude: Number(latitude),
          longitude: Number(longitude),
        },
      }),
    [fullName, email, phone, role, line1, city, postalCode, latitude, longitude],
  );

  const parsedLogin = useMemo(
    () => loginSchema.safeParse({ email: loginEmail, password: loginPassword }),
    [loginEmail, loginPassword],
  );

  const handleSendOtp = async () => {
    if (!parsedSignup.success) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await sendSignupOtp(parsedSignup.data);
      router.push({
        pathname: '/(auth)/verify-otp',
        params: { email: res.email },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async () => {
    if (!parsedLogin.success) return;
    setSubmitting(true);
    setError(null);
    try {
      const tokens = await loginWithPassword(parsedLogin.data);
      setSession(tokens);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <BrandLogo showTagline size="lg" />
          <Text style={styles.heading}>
            {mode === 'login' ? en.auth.loginTitle : en.auth.signupTitle}
          </Text>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {mode === 'login' ? (
            <View style={styles.form}>
              <Text style={styles.label}>{en.auth.email}</Text>
              <TextInput
                style={styles.input}
                value={loginEmail}
                onChangeText={setLoginEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="you@example.com"
              />

              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={loginPassword}
                onChangeText={setLoginPassword}
                secureTextEntry
                placeholder="••••••••"
              />

              <Pressable
                style={[
                  styles.button,
                  (!parsedLogin.success || submitting) && styles.buttonDisabled,
                ]}
                disabled={!parsedLogin.success || submitting}
                onPress={() => void handleLogin()}
              >
                <Text style={styles.buttonText}>{en.auth.loginButton}</Text>
              </Pressable>

              <Pressable onPress={() => router.push('/(auth)/forgot-password')}>
                <Text style={styles.link}>{en.auth.forgotPassword}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.form}>
              <Text style={styles.label}>{en.auth.fullName}</Text>
              <TextInput style={styles.input} value={fullName} onChangeText={setFullName} />

              <Text style={styles.label}>{en.auth.email}</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              <Text style={styles.label}>{en.auth.phone}</Text>
              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="+91 9876543210"
              />

              <Text style={styles.label}>{en.auth.role}</Text>
              <View style={styles.roleRow}>
                {SELF_REGISTER_ROLES.map((r) => (
                  <Pressable
                    key={r}
                    style={[styles.roleChip, role === r && styles.roleChipActive]}
                    onPress={() => setRole(r)}
                  >
                    <Text style={[styles.roleText, role === r && styles.roleTextActive]}>
                      {r.replace('_', ' ')}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>{en.auth.addressLine1}</Text>
              <TextInput
                style={styles.input}
                value={line1}
                onChangeText={setLine1}
                placeholder="Tower M-12, Shukhobrishti"
              />

              <View style={styles.row}>
                <View style={styles.half}>
                  <Text style={styles.label}>{en.auth.city}</Text>
                  <TextInput style={styles.input} value={city} onChangeText={setCity} />
                </View>
                <View style={styles.half}>
                  <Text style={styles.label}>{en.auth.postalCode}</Text>
                  <TextInput
                    style={styles.input}
                    value={postalCode}
                    onChangeText={setPostalCode}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <MapPicker
                value={pickedLocation}
                onChange={(loc) => {
                  setPickedLocation(loc);
                  setLatitude(String(loc.latitude));
                  setLongitude(String(loc.longitude));
                  if (!line1.trim()) {
                    setLine1(loc.formattedAddress);
                  }
                }}
              />

              <Pressable
                style={[
                  styles.button,
                  (!parsedSignup.success || submitting) && styles.buttonDisabled,
                ]}
                disabled={!parsedSignup.success || submitting}
                onPress={() => void handleSendOtp()}
              >
                <Text style={styles.buttonText}>{en.auth.sendOtp}</Text>
              </Pressable>
            </View>
          )}

          <Pressable
            onPress={() => {
              setError(null);
              setMode(mode === 'login' ? 'signup' : 'login');
            }}
          >
            <Text style={styles.switchLink}>
              {mode === 'login' ? en.auth.switchToSignup : en.auth.switchToLogin}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, alignItems: 'center' },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    fontFamily: typography.fontFamily.heading,
    marginTop: 8,
  },
  form: { gap: 10, marginTop: 8 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    fontFamily: typography.fontFamily.sans,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: '#FFFDFB',
    color: colors.textPrimary,
    fontFamily: typography.fontFamily.sans,
  },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, gap: 6 },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  roleChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceMuted,
  },
  roleChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  roleText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  roleTextActive: { color: colors.textInverse },
  button: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: 10,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: {
    color: colors.textInverse,
    fontSize: 15,
    fontWeight: '700',
    fontFamily: typography.fontFamily.heading,
  },
  error: {
    backgroundColor: colors.dangerBg,
    color: colors.danger,
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
  },
  link: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
    marginTop: 4,
  },
  switchLink: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 12,
  },
});
