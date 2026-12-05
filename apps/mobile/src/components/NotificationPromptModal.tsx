import React, { useState } from 'react';
import { View, Text, Pressable, Modal, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell, CheckCircle2, Smartphone, X } from 'lucide-react-native';
import { Colors } from '../theme/colors';
import {
  enablePushNotifications,
  PushStatusState,
  setPushPromptDismissed,
} from '../utils/pushNotifications';

interface NotificationPromptModalProps {
  visible: boolean;
  token: string | null;
  statusState: PushStatusState | null;
  onClose: () => void;
  onSubscribed: () => void;
}

const ORDER_EVENT_HIGHLIGHTS = [
  'Order received & accepted by campus admin',
  'Order preparation & delivery dispatch started',
  'Order completed or cancelled updates',
];

export const NotificationPromptModal: React.FC<NotificationPromptModalProps> = ({
  visible,
  token,
  statusState,
  onClose,
  onSubscribed,
}) => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleEnable = async () => {
    if (!token) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await enablePushNotifications(token);
      if (res.ok) {
        onSubscribed();
        onClose();
      } else {
        setFeedback(res.message || 'Could not enable notifications.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMaybeLater = () => {
    setPushPromptDismissed(true);
    setFeedback(null);
    onClose();
  };

  const requiresIosInstall = Boolean(statusState?.requiresIosHomeScreen);
  const permissionDenied = statusState?.permission === 'denied';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleMaybeLater}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Pressable
            style={styles.closeBtn}
            onPress={handleMaybeLater}
            accessibilityLabel="Close notification prompt"
          >
            <X size={18} color={Colors.taupe} />
          </Pressable>

          <View style={styles.iconBadge}>
            <Bell size={26} color={Colors.cream} />
          </View>

          <Text style={styles.heading}>Stay updated with your fuel delivery.</Text>
          <Text style={styles.description}>
            Receive important updates about your Petro orders.
          </Text>

          <View style={styles.eventList}>
            {ORDER_EVENT_HIGHLIGHTS.map((item) => (
              <View key={item} style={styles.eventRow}>
                <CheckCircle2 size={15} color={Colors.taupe} />
                <Text style={styles.eventText}>{item}</Text>
              </View>
            ))}
          </View>

          {requiresIosInstall ? (
            <View style={styles.iosNotice}>
              <View style={styles.iosNoticeHeader}>
                <Smartphone size={15} color={Colors.cream} />
                <Text style={styles.iosNoticeTitle}>Home Screen Required on iOS</Text>
              </View>
              <Text style={styles.iosNoticeBody}>
                On iPhone and iPad (iOS 16.4+), add Petro to your Home Screen first, then open it from your Home Screen icon to enable push alerts.
              </Text>
            </View>
          ) : null}

          {permissionDenied ? (
            <View style={styles.iosNotice}>
              <Text style={styles.iosNoticeBody}>
                Notifications are currently blocked in your browser settings. Allow notifications for Petro in site settings, then try again.
              </Text>
            </View>
          ) : null}

          {feedback ? (
            <View style={styles.feedbackBox}>
              <Text style={styles.feedbackText}>{feedback}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            {requiresIosInstall ? (
              <Pressable
                style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.92 }]}
                onPress={() => {
                  onClose();
                  router.push('/download');
                }}
              >
                <Text style={styles.primaryBtnText}>View Home Screen Guide</Text>
              </Pressable>
            ) : (
              <Pressable
                style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.92 }]}
                onPress={handleEnable}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color={Colors.espresso} />
                ) : (
                  <Text style={styles.primaryBtnText}>Enable Notifications</Text>
                )}
              </Pressable>
            )}

            <Pressable
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
              onPress={handleMaybeLater}
              disabled={busy}
            >
              <Text style={styles.secondaryBtnText}>Maybe Later</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 19, 15, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: Colors.espresso,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: Colors.borderTaupe,
    padding: 24,
    gap: 12,
    position: 'relative',
  },
  closeBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: Colors.mocha,
    borderWidth: 1,
    borderColor: Colors.glassBorderCream,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 4,
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.cream,
    textAlign: 'center',
    lineHeight: 28,
  },
  description: {
    fontSize: 14,
    color: Colors.taupe,
    textAlign: 'center',
    lineHeight: 20,
  },
  eventList: {
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderMochaSoft,
    padding: 14,
    gap: 8,
  },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eventText: { fontSize: 12, color: Colors.cream, fontWeight: '600', flex: 1 },
  iosNotice: {
    backgroundColor: Colors.darkSurfaceContainerLow,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderMocha,
    padding: 12,
    gap: 4,
  },
  iosNoticeHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iosNoticeTitle: { fontSize: 12, fontWeight: '800', color: Colors.cream },
  iosNoticeBody: { fontSize: 12, color: Colors.taupe, lineHeight: 17 },
  feedbackBox: {
    backgroundColor: Colors.mocha,
    borderRadius: 12,
    padding: 12,
  },
  feedbackText: { fontSize: 12, color: Colors.cream, fontWeight: '600', lineHeight: 17 },
  actions: { gap: 8, marginTop: 4 },
  primaryBtn: {
    backgroundColor: Colors.cream,
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '800', color: Colors.espresso },
  secondaryBtn: {
    borderRadius: 14,
    minHeight: 44,
    borderWidth: 1,
    borderColor: Colors.borderTaupe,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '700', color: Colors.taupe },
});
