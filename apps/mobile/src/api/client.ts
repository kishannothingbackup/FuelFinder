import { Platform } from 'react-native';

const DEFAULT_API_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:4000/api' : 'http://localhost:4000/api';

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL;

export interface PublicConfig {
  settings: {
    serviceAvailable: boolean;
    isLiveOperationsEnabled: boolean;
    operatingHours: string;
  } | null;
  priceConfig: {
    id: string;
    pricePerLitrePaise: number;
    platformFeePaise: number;
    minOrderPaise: number;
    promoDiscountPaise: number;
  } | null;
  deliveryCharge: {
    id: string;
    label: string;
    chargePaise: number;
    freeAbovePaise: number | null;
  } | null;
  quantities: Array<{
    id: string;
    label: string;
    quantityMl: number;
  }>;
  serviceArea: {
    id: string;
    name: string;
    centerLat: number;
    centerLng: number;
    radiusMeters: number;
  } | null;
  locations: Array<{
    id: string;
    name: string;
    description: string | null;
    latitude: number;
    longitude: number;
  }>;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
