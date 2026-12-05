import React, { useEffect, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, Platform } from 'react-native';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Truck, Receipt, User } from 'lucide-react-native';
import { Colors } from '../../src/theme/colors';

const TAB_ITEMS = [
  { name: 'index', route: '/(app)', label: 'Home', Icon: Home },
  { name: 'orders', route: '/(app)/orders', label: 'Orders', Icon: Truck },
  { name: 'history', route: '/(app)/history', label: 'History', Icon: Receipt },
  { name: 'profile', route: '/(app)/profile', label: 'Profile', Icon: User },
] as const;

function LiquidGlassTabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Hide bottom tab bar on Checkout contextual flow (Stitch 06_checkout)
  if (pathname.includes('checkout')) {
    return null;
  }

  const activeIndex = pathname.includes('orders')
    ? 1
    : pathname.includes('history')
      ? 2
      : pathname.includes('profile')
        ? 3
        : 0;

  const capsuleX = useRef(new Animated.Value(activeIndex)).current;
  const stretch = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(capsuleX, {
        toValue: activeIndex,
        useNativeDriver: false,
        damping: 18,
        stiffness: 190,
        mass: 0.85,
      }),
      Animated.sequence([
        Animated.timing(stretch, { toValue: 1.07, duration: 100, useNativeDriver: false }),
        Animated.spring(stretch, { toValue: 1, useNativeDriver: false, damping: 14, stiffness: 210 }),
      ]),
    ]).start();
  }, [activeIndex, capsuleX, stretch]);

  const translatePercent = capsuleX.interpolate({
    inputRange: [0, 1, 2, 3],
    outputRange: ['0%', '100%', '200%', '300%'],
  });

  return (
    <View
      style={[
        styles.pillOuter,
        {
          bottom: Math.max(14, insets.bottom + 8),
          left: Math.max(16, insets.left + 12),
          right: Math.max(16, insets.right + 12),
        },
      ]}
      pointerEvents="box-none"
    >
      <View style={styles.glassPill}>
        <View style={styles.glassReflection} pointerEvents="none" />
        <View style={styles.track}>
          <Animated.View
            style={[
              styles.activeCapsule,
              {
                left: translatePercent,
                transform: [{ scaleX: stretch }],
              },
            ]}
          />
        </View>

        {TAB_ITEMS.map((item, idx) => {
          const isActive = idx === activeIndex;
          const Icon = item.Icon;
          return (
            <Pressable
              key={item.name}
              style={styles.tabBtn}
              onPress={() => router.replace(item.route)}
            >
              <Icon size={19} color={isActive ? Colors.espresso : Colors.cream} strokeWidth={2.2} />
              <Text style={[styles.tabLabel, { color: isActive ? Colors.espresso : Colors.cream }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function AppTabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => <LiquidGlassTabBar />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="orders" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="profile" />
      <Tabs.Screen name="checkout" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  pillOuter: {
    position: 'absolute',
    bottom: 14,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  glassPill: {
    width: '100%',
    maxWidth: 400,
    height: 60,
    borderRadius: 999,
    backgroundColor: Colors.glassDark,
    borderWidth: 1,
    borderColor: Colors.glassBorderCream,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    position: 'relative',
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? ({ backdropFilter: 'blur(22px) saturate(140%)', WebkitBackdropFilter: 'blur(22px) saturate(140%)' } as object)
      : {}),
    shadowColor: Colors.darkSurfaceContainerLow,
    shadowOpacity: 0.38,
    shadowRadius: 18,
    elevation: 12,
  },
  glassReflection: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
    backgroundColor: Colors.glassBorderLight,
  },
  track: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    right: 4,
    flexDirection: 'row',
  },
  activeCapsule: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '25%',
    borderRadius: 999,
    backgroundColor: Colors.glassCapsule,
    borderWidth: 1,
    borderColor: Colors.glassBorderStrong,
  },
  tabBtn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 2,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
