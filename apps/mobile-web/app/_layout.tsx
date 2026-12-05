import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { ToastProvider } from '../src/components/ui';
import { AuthProvider, getHomeRouteForUser, useAuth } from '../src/context/AuthContext';

function AuthRouteGate() {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    const rootSegment = segments[0];
    const inAuthGroup = rootSegment === '(auth)';
    const isPublicLegal = rootSegment === 'legal';

    if (isPublicLegal) {
      return;
    }

    if (!user) {
      if (!inAuthGroup) {
        router.replace('/(auth)');
      }
      return;
    }

    const target = getHomeRouteForUser(user);
    if (user.status !== 'APPROVED') {
      if (
        rootSegment !== 'status' &&
        rootSegment !== 'vendor-onboarding' &&
        rootSegment !== 'agent-onboarding'
      ) {
        router.replace('/status');
      }
      return;
    }

    if (inAuthGroup || rootSegment === 'status' || !rootSegment) {
      router.replace(target as never);
    }
  }, [user, isLoading, segments, router]);

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AuthRouteGate />
      </AuthProvider>
    </ToastProvider>
  );
}
