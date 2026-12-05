import { Link, Stack } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '../src/theme/colors';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Petro' }} />
      <View style={styles.container}>
        <Text style={styles.title}>You're off the map.</Text>
        <Text style={styles.body}>This page doesn't exist in Petro.</Text>

        <Link href="/" asChild>
          <Pressable style={styles.homeBtn}>
            <Text style={styles.homeBtnText}>Back to Home</Text>
          </Pressable>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: Colors.espresso,
    gap: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.cream,
    textAlign: 'center',
  },
  body: {
    fontSize: 14,
    color: Colors.taupe,
    textAlign: 'center',
  },
  homeBtn: {
    marginTop: 16,
    backgroundColor: Colors.cream,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 24,
  },
  homeBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.espresso,
  },
});
