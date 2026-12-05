const EARTH_RADIUS_METERS = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export interface RestrictedZone {
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
}

export function validateCampusGeofence(params: {
  latitude: number;
  longitude: number;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  restrictedZonesJson?: string | null;
}): { allowed: boolean; distanceMeters: number; reason?: string } {
  const distanceMeters = Math.round(
    haversineDistanceMeters(params.latitude, params.longitude, params.centerLat, params.centerLng)
  );

  if (distanceMeters > params.radiusMeters) {
    return {
      allowed: false,
      distanceMeters,
      reason: `Selected location is ${distanceMeters}m from campus center, outside the permitted ${params.radiusMeters}m service boundary.`,
    };
  }

  if (params.restrictedZonesJson) {
    try {
      const zones = JSON.parse(params.restrictedZonesJson) as RestrictedZone[];
      for (const zone of zones) {
        const zDist = haversineDistanceMeters(params.latitude, params.longitude, zone.lat, zone.lng);
        if (zDist <= zone.radiusMeters) {
          return {
            allowed: false,
            distanceMeters,
            reason: `Delivery is not permitted inside restricted zone: ${zone.name}.`,
          };
        }
      }
    } catch {
      // Ignore malformed restricted zones JSON in dev
    }
  }

  return { allowed: true, distanceMeters };
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}
