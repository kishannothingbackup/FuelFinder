import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShieldCheck } from 'lucide-react-native';
import { CampusLogo } from '../../src/components/CampusLogo';
import { useAuth } from '../../src/context/AuthContext';
import { Colors } from '../../src/theme/colors';

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (idOverride?: string, passOverride?: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(idOverride ?? identifier, passOverride ?? password);
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: Math.max(20, insets.top + 12),
            paddingBottom: Math.max(20, insets.bottom + 12),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <View style={styles.brandHeader}>
            <CampusLogo size={54} variant="dark" />
            <View>
              <Text style={styles.title}>Petro</Text>
              <Text style={styles.subtitle}>Fuel when you need it.</Text>
            </View>
          </View>

          <View style={styles.demoNotice}>
            <ShieldCheck size={16} color={Colors.cream} />
            <Text style={styles.demoNoticeText}>
              Simulated / Demo Mode · College-verified riders only
            </Text>
          </View>

          <Text style={styles.heading}>Student Sign In</Text>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>Mobile Number</Text>
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="+919876543210"
              placeholderTextColor={Colors.taupe}
              keyboardType="phone-pad"
              autoCapitalize="none"
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={Colors.taupe}
              secureTextEntry
              style={styles.input}
            />
          </View>

          <Pressable
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
            onPress={() => handleLogin()}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={Colors.cream} />
            ) : (
              <Text style={styles.primaryBtnText}>Sign In</Text>
            )}
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.9 }]}
            onPress={() => {
              setIdentifier('+919876543210');
              setPassword('Student@1234');
              handleLogin('+919876543210', 'Student@1234');
            }}
            disabled={submitting}
          >
            <Text style={styles.secondaryBtnText}>Demo CUSAT Student Login (Rahul K)</Text>
          </Pressable>

          <Pressable
            style={styles.outlinedBtn}
            onPress={() => router.push('/(auth)/register')}
          >
            <Text style={styles.outlinedBtnText}>New Student? Register with Mobile Number</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.espresso,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: Colors.cream,
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.warmGrey,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1.8,
    color: Colors.espresso,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.mocha,
    fontWeight: '500',
  },
  demoNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.mocha,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 20,
  },
  demoNoticeText: {
    fontSize: 12,
    color: Colors.cream,
    fontWeight: '600',
    flex: 1,
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.espresso,
    marginBottom: 14,
  },
  errorBox: {
    backgroundColor: Colors.mocha,
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  errorText: {
    color: Colors.cream,
    fontSize: 13,
    fontWeight: '600',
  },
  field: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.espresso,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  input: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.warmGrey,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.espresso,
  },
  primaryBtn: {
    backgroundColor: Colors.espresso,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtnText: {
    color: Colors.cream,
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    backgroundColor: Colors.mocha,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryBtnText: {
    color: Colors.cream,
    fontSize: 13,
    fontWeight: '700',
  },
  outlinedBtn: {
    borderWidth: 1.5,
    borderColor: Colors.espresso,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 10,
  },
  outlinedBtnText: {
    color: Colors.espresso,
    fontSize: 13,
    fontWeight: '700',
  },
});
