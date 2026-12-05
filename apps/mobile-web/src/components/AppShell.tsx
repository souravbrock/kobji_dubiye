import React from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { en } from '@kobji/shared';
import { useAuth } from '../context/AuthContext';
import { NavTabConfig } from '../navigation/role-tabs';
import { colors, radii } from '../theme/tokens';
import { BrandLogo } from './BrandLogo';
import { StatusBadge } from './ui';

interface AppShellProps {
  roleTitle: string;
  tabs: NavTabConfig[];
  children: React.ReactNode;
}

export function AppShell({ roleTitle, tabs, children }: AppShellProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  const isActiveTab = (tab: NavTabConfig) => {
    if (tab.name === 'index') {
      return pathname === '/' || pathname === tab.href || pathname.endsWith('/index');
    }
    return pathname.endsWith(`/${tab.name}`);
  };

  if (isWide) {
    return (
      <SafeAreaView style={styles.wideContainer}>
        <View style={styles.sidebar}>
          <BrandLogo />
          <View style={styles.userBox}>
            <Text style={styles.userName} numberOfLines={1}>
              {user?.fullName ?? roleTitle}
            </Text>
            <StatusBadge status={user?.role ?? roleTitle} />
          </View>

          <ScrollView style={styles.sidebarNav} contentContainerStyle={styles.sidebarNavContent}>
            {tabs.map((tab) => {
              const active = isActiveTab(tab);
              return (
                <Pressable
                  key={tab.name}
                  style={[styles.sidebarItem, active && styles.sidebarItemActive]}
                  onPress={() => router.replace(tab.href as never)}
                >
                  <Text style={[styles.sidebarItemText, active && styles.sidebarItemTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable style={styles.logoutBtn} onPress={() => void logout()}>
            <Text style={styles.logoutText}>{en.auth.logout}</Text>
          </Pressable>
        </View>

        <View style={styles.mainWide}>
          <View style={styles.topBarWide}>
            <Text style={styles.pageTitle}>{roleTitle}</Text>
          </View>
          <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.mobileContainer}>
      <View style={styles.mobileHeader}>
        <BrandLogo compact />
        <View style={styles.mobileHeaderCenter}>
          <Text style={styles.mobileTitle} numberOfLines={1}>
            {roleTitle}
          </Text>
          <Text style={styles.mobileSubtitle} numberOfLines={1}>
            {user?.fullName}
          </Text>
        </View>
        <Pressable onPress={() => void logout()} style={styles.mobileLogout}>
          <Text style={styles.mobileLogoutText}>{en.auth.logout}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>

      <View style={styles.bottomBar}>
        <ScrollView
          horizontal={tabs.length > 5}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.bottomBarContent,
            tabs.length <= 5 && styles.bottomBarEven,
          ]}
        >
          {tabs.map((tab) => {
            const active = isActiveTab(tab);
            return (
              <Pressable
                key={tab.name}
                style={[styles.bottomTab, active && styles.bottomTabActive]}
                onPress={() => router.replace(tab.href as never)}
              >
                <Text
                  style={[styles.bottomTabText, active && styles.bottomTabTextActive]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wideContainer: { flex: 1, flexDirection: 'row', backgroundColor: colors.background },
  sidebar: {
    width: 260,
    backgroundColor: colors.surface,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    padding: 20,
    gap: 16,
  },
  userBox: {
    backgroundColor: colors.surfaceMuted,
    padding: 12,
    borderRadius: radii.md,
    gap: 6,
  },
  userName: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  sidebarNav: { flex: 1 },
  sidebarNavContent: { gap: 4 },
  sidebarItem: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: radii.md,
  },
  sidebarItemActive: { backgroundColor: colors.primaryLight },
  sidebarItemText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  sidebarItemTextActive: { color: colors.primary, fontWeight: '700' },
  logoutBtn: {
    paddingVertical: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
  },
  logoutText: { fontSize: 14, fontWeight: '600', color: colors.danger },
  mainWide: { flex: 1 },
  topBarWide: {
    height: 60,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  pageTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  content: { padding: 20, gap: 16, maxWidth: 1120, width: '100%', alignSelf: 'center' },

  mobileContainer: { flex: 1, backgroundColor: colors.background },
  mobileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },
  mobileHeaderCenter: { flex: 1 },
  mobileTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  mobileSubtitle: { fontSize: 12, color: colors.textMuted },
  mobileLogout: { paddingHorizontal: 10, paddingVertical: 6 },
  mobileLogoutText: { fontSize: 13, fontWeight: '600', color: colors.danger },
  bottomBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  bottomBarContent: { gap: 6, alignItems: 'center' },
  bottomBarEven: { flex: 1, justifyContent: 'space-around' },
  bottomTab: {
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomTabActive: { backgroundColor: colors.primaryLight },
  bottomTabText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  bottomTabTextActive: { color: colors.primary, fontWeight: '700' },
});
