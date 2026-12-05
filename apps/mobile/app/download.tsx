import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  Image,
  Linking,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Download,
  ExternalLink,
  Copy,
  Check,
  FileText,
  Smartphone,
  Share,
  PlusSquare,
  Bell,
  Compass,
  MapPin,
  Fuel,
  KeyRound,
  Monitor,
} from 'lucide-react-native';
import { apiRequest, API_BASE_URL } from '../src/api/client';
import { CampusLogo } from '../src/components/CampusLogo';
import { Colors, PRODUCTION_DOWNLOAD_URL } from '../src/theme/colors';
import { getBrowserDeviceEnvironment } from '../src/utils/deviceDetection';

interface ReleaseInfo {
  appName: string;
  version: string;
  versionCode: number;
  productionUrl: string;
  downloadUrl: string | null;
  fileSize?: string | null;
  pwaSupported?: boolean;
  status: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function DownloadLandingPage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 860;

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [guideY, setGuideY] = useState(0);
  const [copied, setCopied] = useState(false);
  const [release, setRelease] = useState<ReleaseInfo | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installNotice, setInstallNotice] = useState<string | null>(null);
  const [qrImageError, setQrImageError] = useState(false);

  const device = useMemo(
    () => getBrowserDeviceEnvironment(Boolean(deferredPrompt)),
    [deferredPrompt]
  );

  const productionUrl = release?.productionUrl || PRODUCTION_DOWNLOAD_URL;
  const qrPngUrl = `${API_BASE_URL}/public/qr/png`;
  const qrSvgUrl = `${API_BASE_URL}/public/qr/svg`;
  const qrPdfUrl = `${API_BASE_URL}/public/qr/pdf`;

  useEffect(() => {
    let active = true;
    apiRequest<ReleaseInfo>('/public/release')
      .then((res) => {
        if (active) setRelease(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const win = window as unknown as {
      __cfDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    };
    if (win.__cfDeferredInstallPrompt) {
      setDeferredPrompt(win.__cfDeferredInstallPrompt);
    }

    const onReady = () => {
      if (win.__cfDeferredInstallPrompt) {
        setDeferredPrompt(win.__cfDeferredInstallPrompt);
      }
    };
    const onPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      win.__cfDeferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };
    const onInstalled = () => {
      win.__cfDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      setInstallNotice('Petro has been added to your device.');
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('cf:installpromptready', onReady);
    window.addEventListener('cf:appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('cf:installpromptready', onReady);
      window.removeEventListener('cf:appinstalled', onInstalled);
    };
  }, []);

  const handleCopyUrl = async () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(productionUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleTriggerPwaInstall = async () => {
    if (
      Platform.OS === 'web' &&
      typeof Navigator !== 'undefined' &&
      typeof (Navigator.prototype as { install?: () => Promise<void> }).install === 'function'
    ) {
      try {
        await (navigator as Navigator & { install: () => Promise<void> }).install();
        setInstallNotice('Petro installation started.');
        return;
      } catch {
        // Fall through to deferredPrompt if available
      }
    }

    if (deferredPrompt) {
      const promptEvent = deferredPrompt;
      setDeferredPrompt(null);
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice?.catch(() => undefined);
      setInstallNotice(
        choice?.outcome === 'accepted'
          ? 'Petro is being added to your device.'
          : 'Browser installation prompt dismissed. You can install anytime from the browser menu.'
      );
      return;
    }

    setInstallNotice(
      'Open your browser menu (⋮) and choose "Install app" or "Add to Home screen".'
    );
  };

  const handleDownloadAndroidApk = () => {
    if (release?.downloadUrl) {
      Linking.openURL(release.downloadUrl);
      setInstallNotice('Downloading Petro Android APK...');
      return;
    }
    if (deferredPrompt || device.canPromptInstall) {
      handleTriggerPwaInstall();
      return;
    }
    setInstallNotice(
      'Android APK release link (APK_DOWNLOAD_URL) is not configured on this server yet. You can install Petro from Chrome (⋮ → Install app) or open the web app below.'
    );
  };

  const handleIosAddGuide = () => {
    if (guideY > 0) {
      scrollRef.current?.scrollTo({ y: Math.max(0, guideY - 20), animated: true });
    }
    setInstallNotice(
      device.category === 'ios-safari'
        ? 'In Safari below: tap the Share button, then choose "Add to Home Screen" and tap "Add".'
        : 'Copy this link and open it in Safari on your iPhone or iPad to add Petro to your Home Screen.'
    );
  };

  const primaryIosBlock = (
    <View style={styles.columnStack}>
      {/* iOS App Preview Card */}
      <View style={styles.previewCard}>
        <View style={styles.previewTop}>
          <View style={styles.previewBrandRow}>
            <CampusLogo size={32} variant="dark" />
            <View>
              <Text style={styles.previewAppTitle}>Petro</Text>
              <Text style={styles.previewAppSub}>CUSAT SOE · Standalone Experience</Text>
            </View>
          </View>
          <View style={styles.previewBadge}>
            <Text style={styles.previewBadgeText}>iOS App</Text>
          </View>
        </View>

        <View style={styles.previewMockBody}>
          <View style={styles.previewMapRow}>
            <MapPin size={15} color={Colors.mocha} />
            <Text style={styles.previewMapText}>SOE Main Gate · Authorised Drop Point</Text>
          </View>
          <View style={styles.previewQtyRow}>
            {['0.5 L', '1 L', '1.5 L', '2 L'].map((q, idx) => (
              <View
                key={q}
                style={[styles.previewQtyPill, idx === 2 && styles.previewQtyPillActive]}
              >
                <Text
                  style={[styles.previewQtyText, idx === 2 && { color: Colors.cream }]}
                >
                  {q}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.previewPinStrip}>
            <KeyRound size={14} color={Colors.espresso} />
            <Text style={styles.previewPinText}>4-digit PIN handover + live tracking</Text>
            <Fuel size={14} color={Colors.mocha} />
          </View>
        </View>
      </View>

      {/* iOS Primary Actions — NEVER show Android APK on iOS */}
      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.92 }]}
          onPress={handleIosAddGuide}
        >
          <PlusSquare size={18} color={Colors.espresso} />
          <Text style={styles.primaryBtnText}>Add to Home Screen</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.92 }]}
          onPress={() => router.replace('/')}
        >
          <ExternalLink size={18} color={Colors.cream} />
          <Text style={styles.secondaryBtnText}>Open Petro</Text>
        </Pressable>
      </View>

      {installNotice ? (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{installNotice}</Text>
        </View>
      ) : null}

      {/* Safari vs Other iOS Browsers Visual Guide */}
      <View
        style={styles.guideCard}
        onLayout={(e) => setGuideY(e.nativeEvent.layout.y)}
      >
        {device.category === 'ios-safari' ? (
          <>
            <View style={styles.guideHeaderRow}>
              <Share size={18} color={Colors.cream} />
              <Text style={styles.guideTitle}>Add to Home Screen in Safari</Text>
            </View>
            <Text style={styles.guideIntro}>
              Apple requires using Safari&apos;s Share menu to add web applications to your Home Screen.
            </Text>
            {[
              {
                num: '1',
                title: 'Tap the Share icon',
                detail: 'Look for the square-with-arrow Share icon in Safari’s bottom or top bar.',
              },
              {
                num: '2',
                title: 'Select Add to Home Screen',
                detail: 'Scroll down the share sheet and tap "Add to Home Screen".',
              },
              {
                num: '3',
                title: 'Confirm the application name',
                detail: 'Verify the name reads Petro.',
              },
              {
                num: '4',
                title: 'Tap Add',
                detail: 'Launch Petro directly from your iPhone or iPad Home Screen.',
              },
            ].map((step) => (
              <View key={step.num} style={styles.stepItem}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>{step.num}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>{step.title}</Text>
                  <Text style={styles.stepDetail}>{step.detail}</Text>
                </View>
              </View>
            ))}
          </>
        ) : (
          <>
            <View style={styles.guideHeaderRow}>
              <Compass size={18} color={Colors.cream} />
              <Text style={styles.guideTitle}>Open This Page in Safari</Text>
            </View>
            <Text style={styles.guideIntro}>
              This iOS browser does not expose Apple&apos;s native Home Screen installation flow directly. Open this link in Safari to install Petro:
            </Text>
            <Pressable style={styles.safariCopyBtn} onPress={handleCopyUrl}>
              {copied ? (
                <Check size={16} color={Colors.espresso} />
              ) : (
                <Copy size={16} color={Colors.espresso} />
              )}
              <Text style={styles.safariCopyText}>
                {copied ? 'Link Copied — Open Safari' : 'Copy Link for Safari'}
              </Text>
            </Pressable>
            {[
              '1. Tap "Copy Link for Safari" above.',
              '2. Open the Safari app on your iPhone or iPad.',
              '3. Paste the URL, then tap Share → Add to Home Screen → Add.',
            ].map((line) => (
              <Text key={line} style={styles.guideStep}>
                {line}
              </Text>
            ))}
          </>
        )}
      </View>

      {/* iOS Notification Explanation Card */}
      <View style={styles.infoCard}>
        <View style={styles.guideHeaderRow}>
          <Bell size={16} color={Colors.cream} />
          <Text style={styles.infoTitle}>Order Status Notifications on iOS</Text>
        </View>
        <Text style={styles.infoText}>
          On iPhone and iPad (iOS 16.4+), real-time push alerts for order acceptance, dispatch, and completion become available once Petro is added to your Home Screen and opened from the Home Screen icon.
        </Text>
      </View>
    </View>
  );

  const primaryAndroidBlock = (
    <View style={styles.columnStack}>
      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.92 }]}
          onPress={handleDownloadAndroidApk}
        >
          <Smartphone size={18} color={Colors.espresso} />
          <Text style={styles.primaryBtnText}>Download Android App</Text>
        </Pressable>

        {device.canPromptInstall ? (
          <Pressable
            style={({ pressed }) => [styles.taupeBtn, pressed && { opacity: 0.92 }]}
            onPress={handleTriggerPwaInstall}
          >
            <PlusSquare size={18} color={Colors.espresso} />
            <Text style={styles.taupeBtnText}>Install Web App (PWA)</Text>
          </Pressable>
        ) : null}

        <Pressable
          style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.92 }]}
          onPress={() => router.replace('/')}
        >
          <ExternalLink size={18} color={Colors.cream} />
          <Text style={styles.secondaryBtnText}>Open Web Application</Text>
        </Pressable>
      </View>

      {installNotice ? (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{installNotice}</Text>
        </View>
      ) : null}

      <View style={styles.guideCard}>
        <Text style={styles.guideTitle}>Android Installation Guide</Text>
        <Text style={styles.guideIntro}>
          {release?.downloadUrl
            ? `Version ${release.version}${release.fileSize ? ` · ${release.fileSize}` : ''} · Signed Android APK ready for direct campus install.`
            : `Version ${release?.version || '1.0.0'} · Install directly via Android APK when published, or add the Petro PWA from Chrome.`}
        </Text>
        {[
          '1. Tap "Download Android App" to fetch the Petro APK.',
          '2. If prompted by Android, allow "Install unknown apps" for your browser.',
          '3. Open the downloaded APK and tap Install.',
          '4. Sign in with your verified CUSAT SOE student account.',
        ].map((step) => (
          <Text key={step} style={styles.guideStep}>
            {step}
          </Text>
        ))}
      </View>

      <View style={styles.infoCard}>
        <View style={styles.guideHeaderRow}>
          <Bell size={16} color={Colors.cream} />
          <Text style={styles.infoTitle}>Live Fuel Delivery Alerts</Text>
        </View>
        <Text style={styles.infoText}>
          Enable push notifications inside Petro after signing in to receive alerts when your order is received, accepted, prepared, out for delivery, or completed.
        </Text>
      </View>
    </View>
  );

  const primaryDesktopBlock = (
    <View style={styles.columnStack}>
      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.92 }]}
          onPress={() => router.replace('/')}
        >
          <Monitor size={18} color={Colors.espresso} />
          <Text style={styles.primaryBtnText}>Open Petro</Text>
        </Pressable>

        {device.canPromptInstall ? (
          <Pressable
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.92 }]}
            onPress={handleTriggerPwaInstall}
          >
            <PlusSquare size={18} color={Colors.cream} />
            <Text style={styles.secondaryBtnText}>Install Desktop App</Text>
          </Pressable>
        ) : null}
      </View>

      {installNotice ? (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{installNotice}</Text>
        </View>
      ) : null}

      <View style={styles.guideCard}>
        <Text style={styles.guideTitle}>One Universal QR · Every Device</Text>
        <Text style={styles.guideIntro}>
          Share the QR code on the right with CUSAT SOE students. One scan automatically adapts to:
        </Text>
        {[
          '• iPhone & iPad: Safari Add to Home Screen guide + iOS Web Push readiness.',
          '• Android: Direct Android APK download + optional Chrome PWA install.',
          '• Desktop: Full responsive Petro web application.',
        ].map((item) => (
          <Text key={item} style={styles.guideStep}>
            {item}
          </Text>
        ))}
      </View>
    </View>
  );

  const qrShareBlock = (
    <View style={styles.columnStack}>
      {/* Centre Cream QR Card */}
      <View style={styles.qrCard}>
        <CampusLogo size={46} variant="light" />
        <Text style={styles.scanHeading}>SCAN TO GET FUEL</Text>
        <Text style={styles.scanSub}>One QR code for iOS, Android & Web.</Text>

        <View style={styles.qrFrame}>
          {!qrImageError ? (
            <Image
              source={{ uri: qrPngUrl }}
              style={styles.qrImage}
              resizeMode="contain"
              accessibilityLabel="Universal QR code for Petro download page"
              onError={() => setQrImageError(true)}
            />
          ) : (
            <View style={styles.qrFallback}>
              <Text style={styles.qrFallbackTitle}>QR Endpoint Offline</Text>
              <Text style={styles.qrFallbackSub}>{productionUrl}</Text>
            </View>
          )}
        </View>

        <Text style={styles.scanCaption}>Scan using your phone camera.</Text>
        <Text style={styles.urlBadge} selectable>
          {productionUrl}
        </Text>
      </View>

      {/* Notice Board & Print Distribution */}
      <View style={styles.adminCard}>
        <Text style={styles.adminTitle}>Share & Notice Board Print Assets</Text>
        <View style={styles.adminGrid}>
          <Pressable style={styles.adminBtn} onPress={() => Linking.openURL(qrPngUrl)}>
            <Download size={14} color={Colors.cream} />
            <Text style={styles.adminBtnText}>QR PNG</Text>
          </Pressable>
          <Pressable style={styles.adminBtn} onPress={() => Linking.openURL(qrSvgUrl)}>
            <Download size={14} color={Colors.cream} />
            <Text style={styles.adminBtnText}>QR SVG</Text>
          </Pressable>
          <Pressable style={styles.adminBtn} onPress={() => Linking.openURL(qrPdfUrl)}>
            <FileText size={14} color={Colors.cream} />
            <Text style={styles.adminBtnText}>Poster PDF</Text>
          </Pressable>
          <Pressable style={styles.adminBtn} onPress={handleCopyUrl}>
            {copied ? (
              <Check size={14} color={Colors.cream} />
            ) : (
              <Copy size={14} color={Colors.cream} />
            )}
            <Text style={styles.adminBtnText}>{copied ? 'Copied' : 'Copy URL'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: Math.max(24, insets.top + 16),
          paddingBottom: Math.max(48, insets.bottom + 24),
          paddingLeft: Math.max(20, insets.left + 16),
          paddingRight: Math.max(20, insets.right + 16),
        },
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <CampusLogo size={42} variant="dark" />
        <View style={{ flex: 1 }}>
          <Text style={styles.brand}>Petro</Text>
          <Text style={styles.subBrand}>CUSAT · School of Engineering</Text>
        </View>
        <View style={styles.devicePill}>
          <Text style={styles.devicePillText}>{device.label}</Text>
        </View>
      </View>

      {/* Main Hero */}
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>
          {device.isIOS ? 'Fuel when you need it.' : 'Petro'}
        </Text>
        <Text style={styles.headline}>
          {device.isIOS ? 'Your campus fuel, just a tap away.' : 'Fuel when you need it.'}
        </Text>
        <Text style={styles.supporting}>
          {device.isIOS
            ? 'Add Petro to your Home Screen for quick access whenever you need it.'
            : 'Your campus fuel, just a tap away. Order petrol directly to authorised locations within CUSAT School of Engineering.'}
        </Text>
      </View>

      {/* Responsive Content Grid */}
      <View style={[styles.mainGrid, isWide && styles.mainGridWide]}>
        <View style={[styles.gridCol, isWide && styles.gridColWide]}>
          {device.isIOS
            ? primaryIosBlock
            : device.isAndroid
              ? primaryAndroidBlock
              : primaryDesktopBlock}
        </View>

        <View style={[styles.gridCol, isWide && styles.gridColWide]}>{qrShareBlock}</View>
      </View>

      {/* Footer */}
      <Text style={styles.footer}>Exclusively for verified CUSAT SOE students.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.espresso },
  container: { alignItems: 'center', gap: 20 },
  header: {
    width: '100%',
    maxWidth: 940,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  brand: { fontSize: 18, fontWeight: '800', letterSpacing: 1.6, color: Colors.cream },
  subBrand: { fontSize: 11, fontWeight: '600', color: Colors.taupe },
  devicePill: {
    backgroundColor: Colors.glassDark,
    borderWidth: 1,
    borderColor: Colors.glassBorderCream,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    ...(Platform.OS === 'web'
      ? ({ backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } as object)
      : {}),
  },
  devicePillText: { fontSize: 11, fontWeight: '700', color: Colors.cream },
  hero: { alignItems: 'center', gap: 8, maxWidth: 600, paddingHorizontal: 4 },
  eyebrow: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.taupe,
  },
  headline: { fontSize: 30, fontWeight: '800', color: Colors.cream, textAlign: 'center', lineHeight: 36 },
  supporting: { fontSize: 14, color: Colors.taupe, textAlign: 'center', lineHeight: 21 },
  mainGrid: { width: '100%', maxWidth: 440, gap: 18 },
  mainGridWide: {
    maxWidth: 940,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 24,
  },
  gridCol: { width: '100%' },
  gridColWide: { flex: 1, maxWidth: 458 },
  columnStack: { width: '100%', gap: 14 },
  previewCard: {
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.borderTaupeSoft,
    padding: 16,
    gap: 12,
  },
  previewTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  previewBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  previewAppTitle: { fontSize: 14, fontWeight: '800', color: Colors.cream, letterSpacing: 0.8 },
  previewAppSub: { fontSize: 11, color: Colors.taupe, fontWeight: '600' },
  previewBadge: {
    backgroundColor: Colors.mocha,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  previewBadgeText: { fontSize: 11, fontWeight: '700', color: Colors.cream },
  previewMockBody: {
    backgroundColor: Colors.cream,
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  previewMapRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  previewMapText: { fontSize: 12, fontWeight: '700', color: Colors.espresso, flex: 1 },
  previewQtyRow: { flexDirection: 'row', gap: 6 },
  previewQtyPill: {
    flex: 1,
    backgroundColor: Colors.lightSurfaceLow,
    borderWidth: 1,
    borderColor: Colors.warmGrey,
    borderRadius: 10,
    paddingVertical: 7,
    alignItems: 'center',
  },
  previewQtyPillActive: { backgroundColor: Colors.mocha, borderColor: Colors.espresso },
  previewQtyText: { fontSize: 12, fontWeight: '800', color: Colors.espresso },
  previewPinStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: Colors.warmGrey,
    paddingTop: 8,
  },
  previewPinText: { flex: 1, fontSize: 11, fontWeight: '700', color: Colors.mocha },
  actions: { width: '100%', gap: 10 },
  primaryBtn: {
    backgroundColor: Colors.cream,
    borderRadius: 14,
    minHeight: 48,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '800', color: Colors.espresso },
  taupeBtn: {
    backgroundColor: Colors.taupe,
    borderRadius: 14,
    minHeight: 48,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  taupeBtnText: { fontSize: 14, fontWeight: '800', color: Colors.espresso },
  secondaryBtn: {
    backgroundColor: Colors.mocha,
    borderRadius: 14,
    minHeight: 48,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '700', color: Colors.cream },
  noticeBox: {
    width: '100%',
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.taupe,
    padding: 14,
  },
  noticeText: { fontSize: 12, color: Colors.cream, lineHeight: 18 },
  guideCard: {
    width: '100%',
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.borderMochaMid,
    padding: 16,
    gap: 10,
  },
  guideHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  guideTitle: { fontSize: 15, fontWeight: '800', color: Colors.cream },
  guideIntro: { fontSize: 12, color: Colors.taupe, lineHeight: 18 },
  guideStep: { fontSize: 13, color: Colors.cream, fontWeight: '500', lineHeight: 19 },
  stepItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.mocha,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumText: { fontSize: 12, fontWeight: '800', color: Colors.cream },
  stepTitle: { fontSize: 13, fontWeight: '700', color: Colors.cream },
  stepDetail: { fontSize: 12, color: Colors.taupe, lineHeight: 17, marginTop: 1 },
  safariCopyBtn: {
    backgroundColor: Colors.cream,
    borderRadius: 12,
    minHeight: 44,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  safariCopyText: { fontSize: 13, fontWeight: '800', color: Colors.espresso },
  infoCard: {
    width: '100%',
    backgroundColor: Colors.darkSurfaceContainerLow,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.borderTaupeSoft,
    padding: 16,
    gap: 8,
  },
  infoTitle: { fontSize: 13, fontWeight: '800', color: Colors.cream },
  infoText: { fontSize: 12, color: Colors.taupe, lineHeight: 18 },
  qrCard: {
    width: '100%',
    backgroundColor: Colors.cream,
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    shadowColor: Colors.darkSurfaceContainerLow,
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
  },
  scanHeading: { fontSize: 16, fontWeight: '800', letterSpacing: 1.4, color: Colors.espresso, marginTop: 4 },
  scanSub: { fontSize: 12, fontWeight: '600', color: Colors.mocha, textAlign: 'center' },
  qrFrame: {
    width: 224,
    height: 224,
    borderRadius: 16,
    backgroundColor: Colors.cream,
    padding: 6,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: Colors.warmGrey,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrImage: { width: 210, height: 210 },
  qrFallback: { alignItems: 'center', justifyContent: 'center', padding: 12, gap: 6 },
  qrFallbackTitle: { fontSize: 13, fontWeight: '800', color: Colors.espresso },
  qrFallbackSub: { fontSize: 11, color: Colors.mocha, textAlign: 'center' },
  scanCaption: { fontSize: 13, fontWeight: '700', color: Colors.espresso },
  urlBadge: { fontSize: 11, fontWeight: '700', color: Colors.mocha, letterSpacing: 0.3, textAlign: 'center' },
  adminCard: {
    width: '100%',
    backgroundColor: Colors.darkSurfaceContainer,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.borderTaupeFaint,
    padding: 16,
    gap: 10,
  },
  adminTitle: { fontSize: 13, fontWeight: '800', color: Colors.cream },
  adminGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  adminBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.mocha,
    borderRadius: 10,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  adminBtnText: { fontSize: 12, fontWeight: '700', color: Colors.cream },
  footer: { fontSize: 12, fontWeight: '600', color: Colors.taupe, textAlign: 'center', marginTop: 6 },
});
