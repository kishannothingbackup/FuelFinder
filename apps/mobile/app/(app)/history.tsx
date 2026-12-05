import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiRequest } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { Colors, formatPaise } from '../../src/theme/colors';

interface OrderRecord {
  id: string;
  orderCode: string;
  deliveryPin: string;
  deliveryLocationName: string;
  totalAmountPaise: number;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  cashCollectionStatus: string;
  receiptNumber?: string | null;
  createdAt: string;
  items: Array<{ labelSnapshot: string }>;
}

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setRefreshing(true);
    setLoadError(null);
    try {
      const res = await apiRequest<{ orders: OrderRecord[] }>('/orders/my', {}, token);
      setOrders(res.orders);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load your orders.');
    } finally {
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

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
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={Colors.cream} />}
    >
      <Text style={styles.title}>Order History</Text>
      <Text style={styles.subtitle}>CUSAT SOE · Pull down to refresh</Text>

      {loadError ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{loadError}</Text>
        </View>
      ) : null}

      {orders.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No fuel orders yet.</Text>
        </View>
      ) : (
        orders.map((o) => (
          <View key={o.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.code}>{o.orderCode}</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{o.status}</Text>
              </View>
            </View>
            <Text style={styles.meta}>
              {o.items.map((i) => i.labelSnapshot).join(', ')} · {formatPaise(o.totalAmountPaise)}
            </Text>
            <Text style={styles.meta}>Location: {o.deliveryLocationName}</Text>
            <Text style={styles.meta}>
              Payment: {o.paymentMethod} ({o.paymentMethod === 'CASH' ? o.cashCollectionStatus : o.paymentStatus})
            </Text>
            <View style={styles.pinRow}>
              <Text style={styles.pinText}>Delivery PIN: {o.deliveryPin}</Text>
              {o.receiptNumber ? <Text style={styles.pinText}>Receipt: {o.receiptNumber}</Text> : null}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.espresso },
  content: { padding: 20, paddingBottom: 110, gap: 12 },
  title: { fontSize: 24, fontWeight: '800', color: Colors.cream, marginTop: 8 },
  subtitle: { fontSize: 12, color: Colors.taupe, marginBottom: 6 },
  emptyCard: { backgroundColor: Colors.mocha, borderRadius: 20, padding: 24, alignItems: 'center' },
  emptyText: { color: Colors.cream, fontSize: 14, fontWeight: '600' },
  errorCard: { backgroundColor: Colors.mocha, borderRadius: 14, padding: 12 },
  errorText: { color: Colors.cream, fontSize: 13, fontWeight: '600' },
  card: { backgroundColor: Colors.cream, borderRadius: 20, padding: 16, gap: 5 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 16, fontWeight: '800', color: Colors.espresso },
  badge: { backgroundColor: Colors.taupe, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 10, fontWeight: '800', color: Colors.espresso },
  meta: { fontSize: 12, color: Colors.mocha, fontWeight: '600' },
  pinRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: Colors.warmGrey },
  pinText: { fontSize: 12, fontWeight: '800', color: Colors.espresso },
});
