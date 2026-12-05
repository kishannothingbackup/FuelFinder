import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, BellOff, QrCode, Smartphone } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { Colors } from '../../src/theme/colors';
import { NotificationPromptModal } from '../../src/components/NotificationPromptModal';
import {
  disablePushNotifications,
  getPushStatusState,
  PushStatusState,
} from '../../src/utils/pushNotifications';

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, token, logout } = useAuth();
  const [pushState, setPushState] = useState<PushStatusState | null>(null);
  const [promptVisible, setPromptVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadPushState = useCallback(async () => {
    const state = await getPushStatusState(token);
    setPushState(state);
  }, [token]);

  useEffect(() => {
    loadPushState();
  }, [loadPushState]);

  const handleDisable = async (allDevices = false) => {
    if (!token) return;
    setBusy(true);
    setNotice(null);
    try {
      await disablePushNotifications(token, allDevices);
      await loadPushState();
      setNotice(
        allDevices
          ? 'Order push notifications disabled across all devices.'
          : 'Order push notifications disabled on this device.'
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to update notification preferences.');
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = !pushState
    ? 'Checking...'
    : pushState.requiresIosHomeScreen
      ? 'Home Screen Required (iOS)'
      : !pushState.supported
        ? 'Unavailable in this environment'
        : pushState.permission === 'denied'
          ? 'Blocked in browser settings'
          : pushState.isSubscribed
            ? 'Enabled on this device'
            : 'Not enabled';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Math.max(20, insets.top + 12),
          paddingBottom: Math.max(110, insets.bottom + 94),
        },
      ]}
    >
      <Text style={styles.title}>Student Profile</Text>

      <View style={styles.card}>
        <Text style={styles.name}>{user?.fullName || 'Student'}</Text>
        <Text style={styles.meta}>Mobile: {user?.phone}</Text>
        <Text style={styles.meta}>Institution: CUSAT — School of Engineering (SOE)</Text>
        <Text style={styles.meta}>Vehicle: {user?.studentProfile?.vehicleNumber || 'Not added'}</Text>

        <View style={styles.statusPill}>
          <Text style={styles.statusText}>
            Verification: {user?.studentProfile?.verificationStatus || 'APPROVED'}
          </Text>
        </View>
      </View>

      {/* Push Notification Preferences Card */}
      <View style={styles.prefCard}>
        <View style={styles.prefHeader}>
          <View style={styles.prefIcon}>
            {pushState?.isSubscribed ? (
              <Bell size={18} color={Colors.cream} />
            ) : (
              <BellOff size={18} color={Colors.taupe} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.prefTitle}>Order Push Notifications</Text>
            <Text style={styles.prefStatus}>{statusLabel}</Text>
          </View>
        </View>

        <Text style={styles.prefDesc}>
          Get real-time updates when your fuel order is received, accepted, prepared, out for delivery, completed, or cancelled.
        </Text>

        {pushState && pushState.activeSubscriptions > 0 ? (
          <Text style={styles.prefMeta}>
            Active registered devices: {pushState.activeSubscriptions}
          </Text>
        ) : null}

        {notice ? <Text style={styles.prefNotice}>{notice}</Text> : null}

        <View style={styles.prefActions}>
          {pushState?.requiresIosHomeScreen ? (
            <Pressable style={styles.prefPrimaryBtn} onPress={() => router.push('/download')}>
              <Smartphone size={16} color={Colors.espresso} />
              <Text style={styles.prefPrimaryText}>Add to Home Screen (iOS)</Text>
            </Pressable>
          ) : pushState?.isSubscribed ? (
            <Pressable
              style={styles.prefOutlineBtn}
              onPress={() => handleDisable(false)}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color={Colors.cream} />
              ) : (
                <Text style={styles.prefOutlineText}>Disable Notifications on This Device</Text>
              )}
            </Pressable>
          ) : (
            <Pressable
              style={styles.prefPrimaryBtn}
              onPress={() => setPromptVisible(true)}
              disabled={busy}
            >
              <Bell size={16} color={Colors.espresso} />
              <Text style={styles.prefPrimaryText}>Enable Order Notifications</Text>
            </Pressable>
          )}

          {pushState && pushState.activeSubscriptions > 1 ? (
            <Pressable
              style={styles.prefSubtleBtn}
              onPress={() => handleDisable(true)}
              disabled={busy}
            >
              <Text style={styles.prefSubtleText}>Disable on All Devices</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Install / Share Universal QR */}
      <Pressable style={styles.shareBtn} onPress={() => router.push('/download')}>
        <QrCode size={17} color={Colors.cream} />
        <Text style={styles.shareBtnText}>Install App & Universal QR Code</Text>
      </Pressable>

      <Pressable
        style={styles.secondaryBtn}
        onPress={async () => {
          await logout();
          router.replace('/(auth)/login');
        }}
      >
        <Text style={styles.secondaryBtnText}>Sign Out</Text>
      </Pressable>

      <NotificationPromptModal
        visible={promptVisible}
        token={token}
        statusState={pushState}
        onClose={() => setPromptVisible(false)}
        onSubscribed={() => {
          loadPushState();
          setNotice('Order push notifications enabled for this device.');
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.espresso },
  content: { padding: 20, gap: 14 },
  title: { fontSize: 24, fontWeight: '800', color: Colors.cream, marginTop: 8 },
  card: { backgroundColor: Colors.cream, borderRadius: 22, padding: 20, gap: 8 },
  name: { fontSize: 20, fontWeight: '800', color: Colors.espresso },
  meta: { fontSize: 13, color: Colors.mocha, fontWeight: '600' },
  statusPill: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.taupe,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 6,
  },
  statusText: { fontSize: 11, fontWeight: '800', color: Colors.espresso },
  prefCard: {
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.borderMocha,
    padding: 18,
    gap: 10,
  },
  prefHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  prefIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.mocha,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefTitle: { fontSize: 16, fontWeight: '800', color: Colors.cream },
  prefStatus: { fontSize: 12, fontWeight: '600', color: Colors.taupe, marginTop: 1 },
  prefDesc: { fontSize: 12, color: Colors.taupe, lineHeight: 18 },
  prefMeta: { fontSize: 12, color: Colors.cream, fontWeight: '600' },
  prefNotice: {
    fontSize: 12,
    color: Colors.cream,
    backgroundColor: Colors.mocha,
    borderRadius: 10,
    padding: 10,
  },
  prefActions: { gap: 8, marginTop: 2 },
  prefPrimaryBtn: {
    backgroundColor: Colors.cream,
    borderRadius: 12,
    minHeight: 46,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  prefPrimaryText: { fontSize: 14, fontWeight: '800', color: Colors.espresso },
  prefOutlineBtn: {
    borderWidth: 1,
    borderColor: Colors.taupe,
    borderRadius: 12,
    minHeight: 46,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefOutlineText: { fontSize: 13, fontWeight: '700', color: Colors.cream },
  prefSubtleBtn: { paddingVertical: 8, alignItems: 'center' },
  prefSubtleText: { fontSize: 12, fontWeight: '600', color: Colors.taupe },
  shareBtn: {
    backgroundColor: Colors.darkSurfaceContainer,
    borderWidth: 1,
    borderColor: Colors.borderTaupe,
    borderRadius: 14,
    minHeight: 48,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareBtnText: { color: Colors.cream, fontSize: 14, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: Colors.mocha,
    borderRadius: 14,
    minHeight: 48,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: Colors.cream, fontSize: 14, fontWeight: '800' },
});
