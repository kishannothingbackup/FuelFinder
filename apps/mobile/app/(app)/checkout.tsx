import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, MapPin, QrCode, Banknote } from 'lucide-react-native';
import { apiRequest, PublicConfig } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { Colors, formatPaise } from '../../src/theme/colors';

export default function CheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const params = useLocalSearchParams<{ quantityId?: string; locationId?: string }>();

  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [selectedLocId, setSelectedLocId] = useState<string>('');
  const [editingLoc, setEditingLoc] = useState(false);
  const [outOfBoundsTest, setOutOfBoundsTest] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CASH'>('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => `cf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const loadConfig = useCallback(async () => {
    setConfigLoading(true);
    setConfigError(null);
    try {
      const data = await apiRequest<PublicConfig>('/public/config');
      setConfig(data);
      setSelectedLocId(params.locationId || data.locations[0]?.id || '');
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Could not load checkout details.');
    } finally {
      setConfigLoading(false);
    }
  }, [params.locationId]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const selectedQty = useMemo(() => {
    if (!config) return null;
    return config.quantities.find((q) => q.id === params.quantityId) || config.quantities[0] || null;
  }, [config, params.quantityId]);

  const selectedLoc = useMemo(() => {
    if (!config) return null;
    return config.locations.find((l) => l.id === selectedLocId) || config.locations[0] || null;
  }, [config, selectedLocId]);

  const breakdown = useMemo(() => {
    if (!selectedQty || !config?.priceConfig) return null;
    const subtotal = Math.round((selectedQty.quantityMl * config.priceConfig.pricePerLitrePaise) / 1000);
    const delivery = config.deliveryCharge?.chargePaise ?? 0;
    const total = subtotal + delivery;
    return { subtotal, delivery, total };
  }, [selectedQty, config]);

  const handleConfirmOrder = async () => {
    if (!selectedQty || !config?.serviceArea) {
      setError('Service is not ready yet. Please try again.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const lat = outOfBoundsTest ? 10.15 : selectedLoc?.latitude ?? config.serviceArea.centerLat;
      const lng = outOfBoundsTest ? 76.45 : selectedLoc?.longitude ?? config.serviceArea.centerLng;
      const locName = outOfBoundsTest ? 'Outside CUSAT Test Pin' : selectedLoc?.name || 'CUSAT SOE';

      const res = await apiRequest<{ order: { id: string } }>(
        '/orders',
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey,
            quantityOptionId: selectedQty.id,
            deliveryLocationId: outOfBoundsTest ? undefined : selectedLoc?.id,
            deliveryLocationName: locName,
            latitude: lat,
            longitude: lng,
            deliveryInstructions: instructions || undefined,
            paymentMethod,
          }),
        },
        token
      );
      // No real payment gateway: a UPI order is paid by completing the
      // simulated UPI payment right here, as part of placing the order.
      // (The order endpoint is idempotent on idempotencyKey, so retrying
      // after a failed payment returns the same order, never a duplicate.)
      if (paymentMethod === 'UPI') {
        await apiRequest<{ order: { id: string } }>(
          '/payments/simulate-upi',
          {
            method: 'POST',
            body: JSON.stringify({ orderId: res.order.id, outcome: 'SUCCESS' }),
          },
          token
        );
      }
      router.replace({ pathname: '/(app)/orders', params: { orderId: res.order.id } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm order');
    } finally {
      setSubmitting(false);
    }
  };

  if (configLoading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={Colors.cream} />
      </View>
    );
  }

  if (configError && !config) {
    return (
      <View style={styles.errorScreen}>
        <Text style={styles.errorTitle}>Checkout unavailable</Text>
        <Text style={styles.errorBody}>{configError}</Text>
        <Pressable style={styles.retryBtn} onPress={loadConfig}>
          <Text style={styles.retryBtnText}>Retry</Text>
        </Pressable>
        <Pressable style={styles.backLink} onPress={() => router.back()}>
          <Text style={styles.backLinkText}>Back to Home</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {/* Contextual Header (Stitch 06_checkout) */}
      <View style={[styles.header, { paddingTop: Math.max(16, insets.top + 8) }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={20} color={Colors.cream} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Checkout</Text>
          <Text style={styles.headerSub}>CUSAT SOE Campus</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* Delivery Location Card */}
        <View style={styles.card}>
          <View style={styles.locRow}>
            <View style={styles.locLeft}>
              <View style={styles.mochaIcon}>
                <MapPin size={20} color={Colors.cream} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.microLabel}>AUTHORISED DROP POINT</Text>
                <Text style={styles.cardTitle}>
                  {outOfBoundsTest ? 'Outside CUSAT Test Pin' : selectedLoc?.name || 'Select Location'}
                </Text>
                <Text style={styles.cardSub}>
                  {outOfBoundsTest ? 'Geofence rejection check' : selectedLoc?.description || 'CUSAT SOE'}
                </Text>
              </View>
            </View>
            <Pressable style={styles.editBtn} onPress={() => setEditingLoc((v) => !v)}>
              <Text style={styles.editBtnText}>{editingLoc ? 'Done' : 'Edit'}</Text>
            </Pressable>
          </View>

          {editingLoc ? (
            <View style={styles.locPicker}>
              <View style={styles.locChips}>
                {(config?.locations || []).map((loc) => (
                  <Pressable
                    key={loc.id}
                    onPress={() => {
                      setOutOfBoundsTest(false);
                      setSelectedLocId(loc.id);
                      setError(null);
                    }}
                    style={[
                      styles.chip,
                      loc.id === selectedLocId && !outOfBoundsTest && styles.chipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        loc.id === selectedLocId && !outOfBoundsTest && { color: Colors.espresso },
                      ]}
                    >
                      {loc.name}
                    </Text>
                  </Pressable>
                ))}
                {__DEV__ ? (
                  <Pressable
                    onPress={() => {
                      setOutOfBoundsTest((v) => !v);
                      setError(null);
                    }}
                    style={[styles.chip, outOfBoundsTest && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, outOfBoundsTest && { color: Colors.espresso }]}>
                      Test Outside Boundary
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <TextInput
                value={instructions}
                onChangeText={setInstructions}
                placeholder="Delivery note (e.g., parked near security cabin)"
                placeholderTextColor={Colors.taupe}
                style={styles.noteInput}
              />
            </View>
          ) : null}
        </View>

        {/* Order & Price Breakdown Card */}
        <View style={styles.card}>
          <View style={styles.qtyHeader}>
            <View>
              <Text style={styles.microLabel}>SELECTED QUANTITY</Text>
              <Text style={styles.qtyBig}>{selectedQty?.label || '1.5 Litres'}</Text>
            </View>
            <View style={styles.fuelPill}>
              <Text style={styles.fuelPillText}>Unleaded Petrol</Text>
            </View>
          </View>

          <View style={styles.priceRows}>
            <View style={styles.priceLine}>
              <Text style={styles.priceMuted}>Petrol subtotal</Text>
              <Text style={styles.priceVal}>{breakdown ? formatPaise(breakdown.subtotal) : '—'}</Text>
            </View>
            <View style={styles.priceLine}>
              <Text style={styles.priceMuted}>Campus delivery charge</Text>
              <Text style={styles.priceVal}>{breakdown ? formatPaise(breakdown.delivery) : '—'}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total payable</Text>
              <Text style={styles.totalBig}>{breakdown ? formatPaise(breakdown.total) : '—'}</Text>
            </View>
          </View>
        </View>

        {/* Payment Method Selection */}
        <Text style={styles.sectionTitle}>Payment method</Text>
        <View style={styles.payList}>
          <Pressable
            onPress={() => setPaymentMethod('UPI')}
            style={[styles.payCard, paymentMethod === 'UPI' && styles.payCardSelected]}
          >
            <View style={styles.payLeft}>
              <View style={styles.payIcon}>
                <QrCode size={20} color={paymentMethod === 'UPI' ? Colors.cream : Colors.taupe} />
              </View>
              <View>
                <Text style={styles.payTitle}>UPI Payment</Text>
                <Text style={[styles.paySub, paymentMethod === 'UPI' && { color: Colors.cream }]}>
                  Simulated UPI · completes instantly on order
                </Text>
              </View>
            </View>
            <View style={[styles.radio, paymentMethod === 'UPI' && styles.radioSelected]}>
              {paymentMethod === 'UPI' ? <View style={styles.radioDot} /> : null}
            </View>
          </Pressable>

          <Pressable
            onPress={() => setPaymentMethod('CASH')}
            style={[styles.payCard, paymentMethod === 'CASH' && styles.payCardSelected]}
          >
            <View style={styles.payLeft}>
              <View style={styles.payIcon}>
                <Banknote size={20} color={paymentMethod === 'CASH' ? Colors.cream : Colors.taupe} />
              </View>
              <View>
                <Text style={styles.payTitle}>Cash on Delivery</Text>
                <Text style={[styles.paySub, paymentMethod === 'CASH' && { color: Colors.cream }]}>
                  Pay exact cash to admin upon campus handover
                </Text>
              </View>
            </View>
            <View style={[styles.radio, paymentMethod === 'CASH' && styles.radioSelected]}>
              {paymentMethod === 'CASH' ? <View style={styles.radioDot} /> : null}
            </View>
          </Pressable>
        </View>

        <Text style={styles.helperText}>
          Placing an order generates a 4-digit delivery verification PIN for secure campus handover.
        </Text>
      </ScrollView>

      {/* Bottom Confirm Action */}
      <View style={[styles.footer, { paddingBottom: Math.max(24, insets.bottom + 14) }]}>
        <Pressable
          style={({ pressed }) => [styles.confirmBtn, pressed && { opacity: 0.92 }]}
          onPress={handleConfirmOrder}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color={Colors.espresso} />
          ) : (
            <>
              <Text style={styles.confirmBtnText}>Confirm order</Text>
              <Text style={styles.confirmBtnAmount}>
                {breakdown ? formatPaise(breakdown.total) : ''}
              </Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.espresso },
  loadingScreen: { flex: 1, backgroundColor: Colors.espresso, alignItems: 'center', justifyContent: 'center' },
  errorScreen: {
    flex: 1,
    backgroundColor: Colors.espresso,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  errorTitle: { fontSize: 20, fontWeight: '800', color: Colors.cream },
  errorBody: { fontSize: 13, color: Colors.taupe, textAlign: 'center', lineHeight: 19 },
  retryBtn: {
    backgroundColor: Colors.cream,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 24,
    marginTop: 8,
  },
  retryBtnText: { fontSize: 14, fontWeight: '800', color: Colors.espresso },
  backLink: { paddingVertical: 10 },
  backLinkText: { fontSize: 13, fontWeight: '700', color: Colors.taupe },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.glassDark,
    borderWidth: 1,
    borderColor: Colors.glassBorderCream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: Colors.cream },
  headerSub: { fontSize: 11, color: Colors.taupe },
  body: { padding: 16, gap: 14, paddingBottom: 32 },
  errorBox: { backgroundColor: Colors.mocha, borderRadius: 12, padding: 12 },
  errorText: { color: Colors.cream, fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderMocha,
    padding: 16,
    gap: 12,
  },
  locRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  locLeft: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flex: 1 },
  mochaIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: Colors.mocha, alignItems: 'center', justifyContent: 'center' },
  microLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.9, color: Colors.taupe },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.cream, marginTop: 2 },
  cardSub: { fontSize: 13, color: Colors.taupe },
  editBtn: { borderWidth: 1, borderColor: Colors.borderTaupe, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5 },
  editBtnText: { fontSize: 12, fontWeight: '600', color: Colors.cream },
  locPicker: { borderTopWidth: 1, borderTopColor: Colors.borderMocha, paddingTop: 10, gap: 10 },
  locChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: Colors.borderTaupe, paddingHorizontal: 10, paddingVertical: 5 },
  chipActive: { backgroundColor: Colors.taupe, borderColor: Colors.taupe },
  chipText: { fontSize: 11, fontWeight: '600', color: Colors.cream },
  noteInput: {
    backgroundColor: Colors.espresso,
    borderWidth: 1,
    borderColor: Colors.overlayTaupe,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: Colors.cream,
    fontSize: 13,
  },
  qtyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderMocha,
    paddingBottom: 12,
  },
  qtyBig: { fontSize: 24, fontWeight: '800', color: Colors.cream, marginTop: 2 },
  fuelPill: { backgroundColor: Colors.espresso, borderWidth: 1, borderColor: Colors.borderMochaStrong, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  fuelPillText: { fontSize: 12, fontWeight: '600', color: Colors.taupe },
  priceRows: { gap: 8 },
  priceLine: { flexDirection: 'row', justifyContent: 'space-between' },
  priceMuted: { fontSize: 14, color: Colors.taupe },
  priceVal: { fontSize: 14, fontWeight: '600', color: Colors.cream },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderMocha,
    paddingTop: 12,
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  totalLabel: { fontSize: 16, fontWeight: '700', color: Colors.cream },
  totalBig: { fontSize: 30, fontWeight: '800', color: Colors.cream },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.cream },
  payList: { gap: 10 },
  payCard: {
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderMocha,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  payCardSelected: { backgroundColor: Colors.mocha, borderWidth: 2, borderColor: Colors.taupe },
  payLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  payIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: Colors.espresso, alignItems: 'center', justifyContent: 'center' },
  payTitle: { fontSize: 15, fontWeight: '700', color: Colors.cream },
  paySub: { fontSize: 12, color: Colors.taupe, marginTop: 1 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.taupe, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: Colors.cream, backgroundColor: Colors.taupe },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.espresso },
  helperText: { fontSize: 12, color: Colors.taupe, lineHeight: 18 },
  footer: { padding: 16, paddingBottom: 24 },
  confirmBtn: {
    backgroundColor: Colors.cream,
    borderRadius: 12,
    paddingVertical: 15,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  confirmBtnText: { fontSize: 15, fontWeight: '800', color: Colors.espresso },
  confirmBtnAmount: { fontSize: 16, fontWeight: '800', color: Colors.espresso },
});
