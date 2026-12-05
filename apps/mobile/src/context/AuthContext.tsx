import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { apiRequest } from '../api/client';

const TOKEN_KEY = 'campusfuel_jwt';

export interface AuthUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: string;
  studentProfile?: {
    id: string;
    collegeEmail: string;
    studentIdNumber: string;
    department?: string | null;
    yearOfStudy?: string | null;
    vehicleNumber?: string | null;
    verificationStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
    rejectionReason?: string | null;
  } | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  register: (payload: {
    fullName: string;
    phone: string;
    password: string;
    email?: string;
    collegeEmail?: string;
    studentIdNumber?: string;
    vehicleNumber?: string;
  }) => Promise<void>;
  refreshMe: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function saveToken(val: string | null) {
  if (Platform.OS === 'web') {
    if (val) localStorage.setItem(TOKEN_KEY, val);
    else localStorage.removeItem(TOKEN_KEY);
    return;
  }
  if (val) await SecureStore.setItemAsync(TOKEN_KEY, val);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

async function readToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const stored = await readToken();
        if (stored) {
          setToken(stored);
          const res = await apiRequest<{ user: AuthUser }>('/auth/me', {}, stored);
          setUser(res.user);
        }
      } catch {
        await saveToken(null);
        setToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = async (identifier: string, password: string) => {
    const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    await saveToken(res.token);
    setToken(res.token);
    setUser(res.user);
  };

  const register = async (payload: {
    fullName: string;
    phone: string;
    password: string;
    email?: string;
    collegeEmail?: string;
    studentIdNumber?: string;
    vehicleNumber?: string;
  }) => {
    const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await saveToken(res.token);
    setToken(res.token);
    setUser(res.user);
  };

  const refreshMe = async () => {
    if (!token) return;
    const res = await apiRequest<{ user: AuthUser }>('/auth/me', {}, token);
    setUser(res.user);
  };

  const logout = async () => {
    await saveToken(null);
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, refreshMe, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
