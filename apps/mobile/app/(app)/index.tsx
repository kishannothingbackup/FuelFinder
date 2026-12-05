import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, User, Search, LocateFixed, Plus, ArrowRight } from 'lucide-react-native';
import { apiRequest, PublicConfig } from '../../src/api/client';
import { CampusMap, CampusLocationItem } from '../../src/components/CampusMap';
import { CampusLogo } from '../../src/components/CampusLogo';
import { Colors, formatPaise } from '../../src/theme/colors';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [selectedQtyId, setSelectedQtyId] = useState<string | null>(null);
  const [selectedLoc, setSelectedLoc] = useState<CampusLocationItem | null>(null);
  const [searchText, setSearchText] = useState('');

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setConfigError(null);
    try {
      const data = await apiRequest<PublicConfig>('/public/config');
      setConfig(data);
      if (data.quantities.length > 0) setSelectedQtyId(data.quantities[2]?.id || data.quantities[0].id);
      if (data.locations.length > 0) {
        setSelectedLoc(data.locations[0]);
        setSearchText(data.locations[0].name);
      }
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Could not load campus fuel service.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const selectedQty = useMemo(
    () => config?.quantities.find((q) => q.id === selectedQtyId) || null,
    [config, selectedQtyId]
  );

  const breakdown = useMemo(() => {
    if (!selectedQty || !config?.priceConfig) return null;
    const subtotal = Math.round((selectedQty.quantityMl * config.priceConfig.pricePerLitrePaise) / 1000);
    const delivery = config.deliveryCharge?.chargePaise ?? 0;
    const total = subtotal + delivery;
    return { subtotal, delivery, total };
  }, [selectedQty, config]);

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={Colors.cream} />
      </View>
    );
  }

  if (configError && !config) {
    return (
      <View style={styles.errorScreen}>
        <Text style={styles.errorTitle}>Service unavailable</Text>
        <Text style={styles.errorText}>{configError}</Text>
        <Pressable style={styles.retryBtn} onPress={loadConfig}>
          <Text style={styles.retryBtnText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Full-screen bright White & Cream Campus Map behind floating header & sheet */}
      <CampusMap
        locations={config?.locations || []}
        selectedLocationId={selectedLoc?.id || null}
        centerLat={config?.serviceArea?.centerLat ?? 10.0442}
        centerLng={config?.serviceArea?.centerLng ?? 76.3282}
        onSelectLocation={(loc) => {
          setSelectedLoc(loc);
          setSearchText(loc.name);
        }}
      />

      {/* TOP FLOATING LIQUID GLASS HEADER & SEARCH BAR (Stitch 03_home_map_booking) */}
      <View
        style={[
          styles.topFloating,
          {
            paddingTop: Math.max(14, insets.top + 8),
            paddingLeft: Math.max(16, insets.left + 12),
            paddingRight: Math.max(16, insets.right + 12),
          },
        ]}
      >
        <View style={styles.headerRow}>
          <View style={[styles.brandPill, styles.glassDark]}>
            <CampusLogo size={26} variant="dark" />
            <Text style={styles.brandText}>Petro</Text>
            <View style={styles.campusBadge}>
              <Text style={styles.campusBadgeText}>CUSAT SOE</Text>
            </View>
          </View>

          <View style={styles.iconActions}>
            <Pressable style={[styles.iconBtn, styles.glassDark]} onPress={() => router.push('/(app)/orders')}>
              <Bell size={18} color={Colors.cream} />
            </Pressable>
            <Pressable style={[styles.iconBtn, styles.glassDark]} onPress={() => router.push('/(app)/profile')}>
              <User size={18} color={Colors.cream} />
            </Pressable>
          </View>
        </View>

        <View style={styles.searchRow}>
          <View style={[styles.searchPill, styles.glassDark]}>
            <Search size={17} color={Colors.taupe} />
            <TextInput
              value={searchText}
              onChangeText={(txt) => {
                setSearchText(txt);
                const match = config?.locations.find((l) =>
                  l.name.toLowerCase().includes(txt.toLowerCase())
                );
                if (match) setSelectedLoc(match);
              }}
              placeholder="Search CUSAT SOE drop point"
              placeholderTextColor={Colors.taupe}
              style={styles.searchInput}
            />
          </View>

          <Pressable
            style={[styles.iconBtn, styles.glassDark]}
            onPress={() => {
              if (config?.locations[0]) {
                setSelectedLoc(config.locations[0]);
                setSearchText(config.locations[0].name);
              }
            }}
          >
            <LocateFixed size={17} color={Colors.cream} />
          </Pressable>
          <Pressable
            style={[styles.iconBtn, styles.glassDark]}
            onPress={() => {
              const locs = config?.locations || [];
              if (locs.length > 0) {
                const idx = locs.findIndex((l) => l.id === selectedLoc?.id);
                const next = locs[(idx + 1) % locs.length];
                setSelectedLoc(next);
                setSearchText(next.name);
              }
            }}
          >
            <Plus size={17} color={Colors.cream} />
          </Pressable>
        </View>
      </View>

      {/* BOTTOM FLOATING ESPRESSO BOOKING SHEET */}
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
        <View style={styles.bookingSheet}>
          <View style={styles.handle} />

          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>Running low?</Text>
              <Text style={styles.sheetSub}>Get fuel delivered to your campus location.</Text>
            </View>
            <View style={styles.rateBox}>
              <Text style={styles.rateLabel}>Rate</Text>
              <Text style={styles.rateValue}>
                {config?.priceConfig ? `${formatPaise(config.priceConfig.pricePerLitrePaise)}/L` : '₹100/L'}
              </Text>
            </View>
          </View>

          {/* 4-Column Quantity Cards (0.5 L, 1 L, 1.5 L, 2 L) */}
          <View style={styles.qtyGrid}>
            {(config?.quantities || []).map((q) => {
              const selected = q.id === selectedQtyId;
              const est = config?.priceConfig
                ? Math.round((q.quantityMl * config.priceConfig.pricePerLitrePaise) / 1000)
                : 0;
              return (
                <Pressable
                  key={q.id}
                  onPress={() => setSelectedQtyId(q.id)}
                  style={[styles.qtyCard, selected && styles.qtyCardSelected]}
                >
                  <Text style={styles.qtyLabel}>
                    {q.quantityMl === 500 ? '0.5 L' : `${q.quantityMl / 1000} L`}
                  </Text>
                  <Text style={[styles.qtyPrice, selected && { color: Colors.cream }]}>
                    {formatPaise(est)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Compact Price Summary */}
          {breakdown ? (
            <View style={styles.summaryBox}>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryMuted}>
                  Petrol subtotal ({selectedQty?.label})
                </Text>
                <Text style={styles.summaryVal}>{formatPaise(breakdown.subtotal)}</Text>
              </View>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryMuted}>Campus delivery fee</Text>
                <Text style={styles.summaryVal}>{formatPaise(breakdown.delivery)}</Text>
              </View>
              <View style={styles.summaryTotalRow}>
                <Text style={styles.summaryTotalLabel}>Total amount</Text>
                <Text style={styles.summaryTotalVal}>{formatPaise(breakdown.total)}</Text>
              </View>
            </View>
          ) : null}

          {/* Primary Cream CTA Button */}
          <Pressable
            style={({ pressed }) => [
              styles.orderBtn,
              pressed && { opacity: 0.92 },
              !selectedQtyId && { opacity: 0.5 },
            ]}
            disabled={!selectedQtyId}
            onPress={() =>
              router.push({
                pathname: '/(app)/checkout',
                params: {
                  quantityId: selectedQtyId || '',
                  locationId: selectedLoc?.id || '',
                },
              })
            }
          >
            <Text style={styles.orderBtnText}>Order petrol</Text>
            <ArrowRight size={20} color={Colors.espresso} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.white, position: 'relative' },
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
  errorText: { fontSize: 13, color: Colors.taupe, textAlign: 'center', lineHeight: 19 },
  retryBtn: {
    backgroundColor: Colors.cream,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 24,
    marginTop: 8,
  },
  retryBtnText: { fontSize: 14, fontWeight: '800', color: Colors.espresso },
  glassDark: {
    backgroundColor: Colors.glassDark,
    borderWidth: 1,
    borderColor: Colors.glassBorderCream,
    ...(Platform.OS === 'web'
      ? ({ backdropFilter: 'blur(22px) saturate(140%)', WebkitBackdropFilter: 'blur(22px) saturate(140%)' } as object)
      : {}),
  },
  topFloating: { paddingHorizontal: 16, paddingTop: 14, gap: 10, zIndex: 20 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  brandText: { color: Colors.cream, fontSize: 13, fontWeight: '800', letterSpacing: 0.5 },
  campusBadge: { backgroundColor: Colors.mocha, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  campusBadgeText: { color: Colors.cream, fontSize: 10, fontWeight: '700' },
  iconActions: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    paddingHorizontal: 14,
    height: 40,
  },
  searchInput: { flex: 1, color: Colors.cream, fontSize: 13, fontWeight: '500' },
  bottomArea: { marginTop: 'auto', paddingHorizontal: 14, paddingBottom: 86, zIndex: 20 },
  bookingSheet: {
    backgroundColor: Colors.espresso,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: Colors.borderTaupeSoft,
    padding: 16,
    gap: 12,
    shadowColor: Colors.darkSurfaceContainerLow,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 10,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.borderTaupe, alignSelf: 'center' },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: Colors.cream, letterSpacing: -0.3 },
  sheetSub: { fontSize: 13, color: Colors.taupe, marginTop: 2 },
  rateBox: {
    backgroundColor: Colors.darkSurfaceContainer,
    borderWidth: 1,
    borderColor: Colors.borderMocha,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'flex-end',
  },
  rateLabel: { fontSize: 10, color: Colors.taupe, fontWeight: '600' },
  rateValue: { fontSize: 12, color: Colors.cream, fontWeight: '700' },
  qtyGrid: { flexDirection: 'row', gap: 8 },
  qtyCard: {
    flex: 1,
    backgroundColor: Colors.darkSurfaceContainer,
    borderWidth: 1,
    borderColor: Colors.borderMocha,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 3,
  },
  qtyCardSelected: {
    backgroundColor: Colors.mocha,
    borderWidth: 2,
    borderColor: Colors.taupe,
  },
  qtyLabel: { fontSize: 14, fontWeight: '700', color: Colors.cream },
  qtyPrice: { fontSize: 11, fontWeight: '600', color: Colors.taupe },
  summaryBox: {
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderMochaSoft,
    padding: 12,
    gap: 5,
  },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryMuted: { fontSize: 13, color: Colors.taupe },
  summaryVal: { fontSize: 13, color: Colors.cream, fontWeight: '600' },
  summaryTotalRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderMocha,
    paddingTop: 6,
    marginTop: 3,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryTotalLabel: { fontSize: 14, fontWeight: '700', color: Colors.cream },
  summaryTotalVal: { fontSize: 18, fontWeight: '800', color: Colors.cream },
  orderBtn: {
    backgroundColor: Colors.cream,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  orderBtnText: { fontSize: 14, fontWeight: '800', color: Colors.espresso },
});
