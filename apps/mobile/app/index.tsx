import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CampusLogo } from '../src/components/CampusLogo';
import { useAuth } from '../src/context/AuthContext';
import { Colors } from '../src/theme/colors';

export default function SplashScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, loading } = useAuth();
  const reveal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(reveal, {
      toValue: 1,
      duration: 650,
      useNativeDriver: true,
    }).start();
  }, [reveal]);

  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => {
      if (!user) {
        router.replace('/(auth)/login');
      } else if (user.role === 'STUDENT' && user.studentProfile?.verificationStatus !== 'APPROVED') {
        router.replace('/(auth)/pending');
      } else {
        router.replace('/(app)');
      }
    }, 950);
    return () => clearTimeout(timer);
  }, [loading, user, router]);

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(40, insets.top + 16),
          paddingBottom: Math.max(40, insets.bottom + 16),
        },
      ]}
    >
      {/* Top subtle campus restriction pill (Stitch 01_splash_screen) */}
      <Animated.View style={[styles.topPill, { opacity: reveal }]}>
        <View style={styles.pillDot} />
        <Text style={styles.pillText}>CUSAT SOE</Text>
      </Animated.View>

      {/* Centre Brand Mark & Wordmark */}
      <Animated.View
        style={[
          styles.center,
          {
            opacity: reveal,
            transform: [
              {
                translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }),
              },
            ],
          },
        ]}
      >
        <CampusLogo size={96} variant="dark" />
        <View style={styles.wordmarkBlock}>
          <Text style={styles.brand}>Petro</Text>
          <Text style={styles.subBrand}>Campus-restricted petrol delivery</Text>
        </View>
      </Animated.View>

      {/* Bottom Tagline & Subtle Liquid Glass Progress Bar */}
      <Animated.View style={[styles.footer, { opacity: reveal }]}>
        <View style={styles.loaderTrack}>
          <View style={styles.loaderFill} />
        </View>
        <Text style={styles.tagline}>Fuel when you need it.</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.espresso,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  topPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: Colors.darkSurfaceContainer,
    borderWidth: 1,
    borderColor: Colors.borderTaupeSoft,
    marginTop: 12,
  },
  pillDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.taupe },
  pillText: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, color: Colors.taupe },
  center: { alignItems: 'center', gap: 22 },
  wordmarkBlock: { alignItems: 'center', gap: 6 },
  brand: { fontSize: 30, fontWeight: '800', letterSpacing: 1.2, color: Colors.cream },
  subBrand: { fontSize: 14, color: Colors.taupe, fontWeight: '500' },
  footer: { alignItems: 'center', gap: 14, marginBottom: 12 },
  loaderTrack: {
    width: 112,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.darkSurfaceContainer,
    borderWidth: 1,
    borderColor: Colors.borderMochaLight,
    overflow: 'hidden',
  },
  loaderFill: { width: '55%', height: '100%', backgroundColor: Colors.taupe, borderRadius: 2 },
  tagline: { fontSize: 14, fontWeight: '600', color: Colors.cream, letterSpacing: 0.4 },
});
