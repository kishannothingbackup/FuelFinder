import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Clock, RefreshCw } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { Colors } from '../../src/theme/colors';

export default function PendingVerificationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, refreshMe, logout } = useAuth();
  const status = user?.studentProfile?.verificationStatus || 'PENDING';

  const handleCheck = async () => {
    await refreshMe();
    router.replace('/');
  };

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(20, insets.top + 12),
          paddingBottom: Math.max(20, insets.bottom + 12),
        },
      ]}
    >
      <View style={styles.card}>
        <View style={styles.badge}>
          <Clock size={24} color={Colors.cream} />
        </View>
        <Text style={styles.title}>
          {status === 'REJECTED' ? 'Verification Rejected' : 'Awaiting Campus Approval'}
        </Text>
        <Text style={styles.desc}>
          {status === 'REJECTED'
            ? user?.studentProfile?.rejectionReason || 'Your registration could not be verified.'
            : `Hi ${user?.fullName || 'Student'}, your Student ID (${user?.studentProfile?.studentIdNumber || ''}) is under administrator review.`}
        </Text>

        <Pressable style={styles.primaryBtn} onPress={handleCheck}>
          <RefreshCw size={16} color={Colors.cream} />
          <Text style={styles.primaryBtnText}>Check Approval Status</Text>
        </Pressable>

        <Pressable
          style={styles.outlinedBtn}
          onPress={async () => {
            await logout();
            router.replace('/(auth)/login');
          }}
        >
          <Text style={styles.outlinedBtnText}>Sign Out</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.espresso,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: Colors.cream,
    borderRadius: 28,
    padding: 26,
    alignItems: 'center',
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: Colors.mocha,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: { fontSize: 20, fontWeight: '800', color: Colors.espresso, textAlign: 'center' },
  desc: { fontSize: 13, color: Colors.mocha, textAlign: 'center', marginTop: 8, lineHeight: 19 },
  primaryBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Colors.espresso,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
  },
  primaryBtnText: { color: Colors.cream, fontSize: 14, fontWeight: '700' },
  outlinedBtn: {
    borderWidth: 1.5,
    borderColor: Colors.espresso,
    borderRadius: 14,
    paddingVertical: 13,
    width: '100%',
    alignItems: 'center',
    marginTop: 10,
  },
  outlinedBtnText: { color: Colors.espresso, fontSize: 14, fontWeight: '700' },
});
