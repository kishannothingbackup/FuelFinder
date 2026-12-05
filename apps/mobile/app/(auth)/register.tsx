import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { Colors } from '../../src/theme/colors';

export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [collegeEmail, setCollegeEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await register({
        fullName,
        phone,
        password,
        vehicleNumber: vehicleNumber || undefined,
        collegeEmail: collegeEmail || undefined,
      });
      router.replace('/(auth)/pending');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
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
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={18} color={Colors.espresso} />
          <Text style={styles.backText}>Back to Sign In</Text>
        </Pressable>

        <Text style={styles.heading}>CUSAT SOE Rider Sign Up</Text>
        <Text style={styles.desc}>
          Quick registration with your mobile number — no Student ID required.
        </Text>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>Full Name *</Text>
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder="Rahul K"
            placeholderTextColor={Colors.taupe}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Mobile Number *</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="+919876543211"
            placeholderTextColor={Colors.taupe}
            keyboardType="phone-pad"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Two-Wheeler Number (Optional)</Text>
          <TextInput
            value={vehicleNumber}
            onChangeText={setVehicleNumber}
            placeholder="KL07CD1024"
            placeholderTextColor={Colors.taupe}
            autoCapitalize="characters"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>CUSAT Email (Optional)</Text>
          <TextInput
            value={collegeEmail}
            onChangeText={setCollegeEmail}
            placeholder="name@cusat.ac.in"
            placeholderTextColor={Colors.taupe}
            autoCapitalize="none"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Password (min 6 chars) *</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={Colors.taupe}
            secureTextEntry
            style={styles.input}
          />
        </View>

        <Pressable style={styles.primaryBtn} onPress={handleRegister} disabled={submitting}>
          {submitting ? (
            <ActivityIndicator color={Colors.cream} />
          ) : (
            <Text style={styles.primaryBtnText}>Create Student Account</Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.espresso },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, alignItems: 'center' },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: Colors.cream,
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.warmGrey,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  backText: { color: Colors.espresso, fontSize: 13, fontWeight: '700' },
  heading: { fontSize: 22, fontWeight: '800', color: Colors.espresso },
  desc: { fontSize: 13, color: Colors.mocha, marginTop: 4, marginBottom: 16 },
  errorBox: { backgroundColor: Colors.mocha, padding: 12, borderRadius: 12, marginBottom: 12 },
  errorText: { color: Colors.cream, fontSize: 13, fontWeight: '600' },
  field: { marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', color: Colors.espresso, marginBottom: 5 },
  input: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.warmGrey,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: Colors.espresso,
  },
  primaryBtn: {
    backgroundColor: Colors.espresso,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryBtnText: { color: Colors.cream, fontSize: 15, fontWeight: '700' },
});
