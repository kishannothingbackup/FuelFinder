import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Truck, Check, KeyRound, Bell } from 'lucide-react-native';
import { apiRequest, PublicConfig } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { CampusMap } from '../../src/components/CampusMap';
import { NotificationPromptModal } from '../../src/components/NotificationPromptModal';
import { Colors, formatPaise } from '../../src/theme/colors';
import {
  getPushStatusState,
  isPushPromptDismissed,
  PushStatusState,
} from '../../src/utils/pushNotifications';

interface OrderDetail {
  id: string;
  orderCode: string;
  deliveryPin: string;
  deliveryLocationId?: string | null;
  deliveryLocationName: string;
  totalAmountPaise: number;
  status: string;
  paymentMethod: 'UPI' | 'CASH';
  paymentStatus: string;
  cashCollectionStatus: string;
  items: Array<{ labelSnapshot: string }>;
}

const TIMELINE_STEPS = [
  { key: 'ORDER_PLACED', label: 'Order placed' },
  { key: 'ADMIN_REVIEWING', label: 'Admin reviewing' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'DELIVERY_IN_PROGRESS', label: 'Delivery in progress' },
  { key: 'COMPLETED', label: 'Completed' },
];

export default function OrderTrackingScreen() {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const params = useLocalSearchParams<{ orderId?: string }>();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pushState, setPushState] = useState<PushStatusState | null>(null);
  const [promptVisible, setPromptVisible] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(() => isPushPromptDismissed());

  const loadOrder = useCallback(async () => {
    if (!token) return;
    try {
      const [cfg, listRes] = await Promise.all([
        apiRequest<PublicConfig>('/public/config'),
        apiRequest<{ orders: OrderDetail[] }>('/orders/my', {}, token),
      ]);
      setConfig(cfg);
      const found = params.orderId
        ? listRes.orders.find((o) => o.id === params.orderId) || listRes.orders[0]
        : listRes.orders[0];
      setOrder(found || null);
    } finally {
      setLoading(false);
    }
  }, [token, params.orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const refreshPushState = useCallback(async () => {
    const state = await getPushStatusState(token);
    setPushState(state);
  }, [token]);

  useEffect(() => {
    refreshPushState();
  }, [refreshPushState]);

  const handleSimUpi = async (outcome: 'SUCCESS' | 'FAILED') => {
    if (!order || !token) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ order: OrderDetail }>(
        '/payments/simulate-upi',
        { method: 'POST', body: JSON.stringify({ orderId: order.id, outcome }) },
        token
      );
      setOrder(res.order);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={Colors.cream} />
      </View>
    );
  }

  const stepIndex = (() => {
    if (!order) return 0;
    if (order.status === 'COMPLETED') return 4;
    if (order.status === 'DELIVERY_IN_PROGRESS') return 3;
    if (order.status === 'ACCEPTED') return 2;
    if (order.status === 'ADMIN_REVIEWING') return 1;
    return 0;
  })();

  return (
    <View style={styles.container}>
      <CampusMap
        locations={config?.locations || []}
        selectedLocationId={order?.deliveryLocationId || config?.locations[0]?.id || null}
        centerLat={config?.serviceArea?.centerLat ?? 10.0442}
        centerLng={config?.serviceArea?.centerLng ?? 76.3282}
        trackingMode
      />

      {/* Floating Header (Stitch 08_order_tracking) */}
      <View
        style={[
          styles.topHeader,
          {
            paddingTop: Math.max(16, insets.top + 8),
            paddingLeft: Math.max(16, insets.left + 12),
            paddingRight: Math.max(16, insets.right + 12),
          },
        ]}
      >
        <View style={styles.orderPill}>
          <Truck size={16} color={Colors.taupe} />
          <Text style={styles.orderCode}>{order?.orderCode || 'No Active Order'}</Text>
        </View>
        {order ? (
          <View style={styles.statusPill}>
            <Text style={styles.statusPillText}>{order.status.replace(/_/g, ' ')}</Text>
          </View>
        ) : null}
      </View>

      {/* Bottom Dark Floating Tracking Panel */}
      <View
        style={[
          styles.bottomArea,
          {
            paddingBottom: Math.max(86, insets.bottom + 78),
            paddingLeft: Math.max(14, insets.left + 10),
            paddingRight: Math.max(14, insets.right + 10),
          },
        ]}
      >
        <View style={styles.panel}>
          <View style={styles.handle} />

          {order &&
          Platform.OS === 'web' &&
          pushState &&
          !pushState.isSubscribed &&
          !promptDismissed &&
          (pushState.supported || pushState.requiresIosHomeScreen) ? (
            <Pressable style={styles.notifyBanner} onPress={() => setPromptVisible(true)}>
              <Bell size={16} color={Colors.espresso} />
              <View style={{ flex: 1 }}>
                <Text style={styles.notifyBannerTitle}>Stay updated with your fuel delivery.</Text>
                <Text style={styles.notifyBannerSub}>Tap to enable real-time order alerts</Text>
              </View>
            </Pressable>
          ) : null}

          {!order ? (
            <Text style={styles.emptyText}>Place an order from Home to track live delivery status.</Text>
          ) : (
            <>
              <View style={styles.topInfo}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.microLabel}>DROP-OFF LOCATION</Text>
                  <Text style={styles.locName}>{order.deliveryLocationName}</Text>
                  <Text style={styles.payMeta}>
                    {order.paymentMethod} · {formatPaise(order.totalAmountPaise)} ·{' '}
                    {order.paymentMethod === 'CASH' ? order.cashCollectionStatus : order.paymentStatus}
                  </Text>
                </View>
                <View style={styles.qtyBadge}>
                  <Text style={styles.qtyBadgeVal}>{order.items[0]?.labelSnapshot || 'Fuel'}</Text>
                  <Text style={styles.qtyBadgeSub}>Petrol</Text>
                </View>
              </View>

              {/* 4-Digit Delivery Verification PIN */}
              <View style={styles.pinBox}>
                <KeyRound size={18} color={Colors.cream} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.pinLabel}>4-DIGIT DELIVERY PIN</Text>
                  <Text style={styles.pinSub}>Share with admin on handover</Text>
                </View>
                <Text style={styles.pinCode}>{order.deliveryPin}</Text>
              </View>

              {/* Simulated UPI Test Controls */}
              {order.paymentMethod === 'UPI' && order.paymentStatus === 'PAYMENT_PENDING' ? (
                <View style={styles.simRow}>
                  <Pressable style={styles.simPrimary} onPress={() => handleSimUpi('SUCCESS')} disabled={busy}>
                    <Text style={styles.simPrimaryText}>Confirm UPI (Test)</Text>
                  </Pressable>
                  <Pressable style={styles.simOutline} onPress={() => handleSimUpi('FAILED')} disabled={busy}>
                    <Text style={styles.simOutlineText}>Fail UPI</Text>
                  </Pressable>
                </View>
              ) : null}

              {/* 5-Stage Operational Timeline */}
              <View style={styles.timeline}>
                {TIMELINE_STEPS.map((st, idx) => {
                  const done = idx < stepIndex || order.status === 'COMPLETED';
                  const active = idx === stepIndex && order.status !== 'COMPLETED';
                  return (
                    <View key={st.key} style={styles.tlRow}>
                      <View
                        style={[
                          styles.tlDot,
                          done && styles.tlDotDone,
                          active && styles.tlDotActive,
                        ]}
                      >
                        {done ? <Check size={12} color={Colors.cream} /> : null}
                        {active ? <View style={styles.tlInnerDot} /> : null}
                      </View>
                      <Text style={[styles.tlLabel, !(done || active) && { color: Colors.taupe }]}>
                        {st.label}
                      </Text>
                      <Text style={styles.tlState}>
                        {done ? 'Done' : active ? 'Active' : 'Pending'}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </>
          )}
        </View>
      </View>

      <NotificationPromptModal
        visible={promptVisible}
        token={token}
        statusState={pushState}
        onClose={() => {
          setPromptVisible(false);
          setPromptDismissed(isPushPromptDismissed());
        }}
        onSubscribed={() => {
          refreshPushState();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.white },
  loadingScreen: { flex: 1, backgroundColor: Colors.espresso, alignItems: 'center', justifyContent: 'center' },
  topHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 20,
  },
  orderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Colors.glassDark,
    borderWidth: 1,
    borderColor: Colors.glassBorderCream,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(20px)' } as object) : {}),
  },
  orderCode: { color: Colors.cream, fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
  statusPill: {
    backgroundColor: Colors.espresso,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.borderTaupe,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusPillText: { color: Colors.cream, fontSize: 11, fontWeight: '600', textTransform: 'capitalize' },
  bottomArea: { marginTop: 'auto', paddingHorizontal: 14, paddingBottom: 86, zIndex: 20 },
  panel: {
    backgroundColor: Colors.espresso,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: Colors.borderTaupeSoft,
    padding: 16,
    gap: 12,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.borderTaupe, alignSelf: 'center' },
  emptyText: { color: Colors.taupe, fontSize: 13, textAlign: 'center', paddingVertical: 16 },
  topInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderMocha,
    paddingBottom: 12,
  },
  microLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.9, color: Colors.taupe },
  locName: { fontSize: 17, fontWeight: '700', color: Colors.cream, marginTop: 2 },
  payMeta: { fontSize: 12, color: Colors.taupe, marginTop: 2 },
  qtyBadge: { backgroundColor: Colors.mocha, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  qtyBadgeVal: { fontSize: 15, fontWeight: '800', color: Colors.cream },
  qtyBadgeSub: { fontSize: 11, color: Colors.cream },
  pinBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.overlayTaupe,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pinLabel: { fontSize: 10, fontWeight: '700', color: Colors.taupe, letterSpacing: 0.6 },
  pinSub: { fontSize: 11, color: Colors.cream },
  pinCode: { fontSize: 20, fontWeight: '800', color: Colors.cream, letterSpacing: 3 },
  simRow: { flexDirection: 'row', gap: 8 },
  simPrimary: { flex: 1, backgroundColor: Colors.cream, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  simPrimaryText: { color: Colors.espresso, fontSize: 12, fontWeight: '800' },
  simOutline: { borderWidth: 1, borderColor: Colors.taupe, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' },
  simOutlineText: { color: Colors.cream, fontSize: 12, fontWeight: '700' },
  timeline: { gap: 10 },
  tlRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tlDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.darkSurfaceContainer,
    borderWidth: 1,
    borderColor: Colors.borderTaupeStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tlDotDone: { backgroundColor: Colors.mocha, borderColor: Colors.taupe },
  tlDotActive: { backgroundColor: Colors.taupe, borderWidth: 2, borderColor: Colors.cream },
  tlInnerDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.espresso },
  tlLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: Colors.cream },
  tlState: { fontSize: 11, color: Colors.taupe, fontWeight: '600' },
  notifyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.cream,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  notifyBannerTitle: { fontSize: 12, fontWeight: '800', color: Colors.espresso },
  notifyBannerSub: { fontSize: 11, fontWeight: '600', color: Colors.mocha },
});
