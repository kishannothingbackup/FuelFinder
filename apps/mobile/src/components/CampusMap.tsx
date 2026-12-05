import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { Rect, Path, Text as SvgText } from 'react-native-svg';
import { MapPin, Fuel } from 'lucide-react-native';
import { Colors } from '../theme/colors';

export interface CampusLocationItem {
  id: string;
  name: string;
  description: string | null;
  latitude: number;
  longitude: number;
}

interface CampusMapProps {
  locations: CampusLocationItem[];
  selectedLocationId: string | null;
  centerLat: number;
  centerLng: number;
  onSelectLocation?: (loc: CampusLocationItem) => void;
  trackingMode?: boolean;
  outOfBoundsTest?: boolean;
}

/**
 * Exact Stitch 03_home_map_booking & 08_order_tracking bright white & cream campus map.
 */
export const CampusMap: React.FC<CampusMapProps> = ({
  locations,
  selectedLocationId,
  centerLat,
  centerLng,
  onSelectLocation,
  trackingMode = false,
  outOfBoundsTest = false,
}) => {
  const project = (lat: number, lng: number) => {
    const dx = (lng - centerLng) / 0.0045;
    const dy = (centerLat - lat) / 0.0045;
    const leftPct = Math.max(14, Math.min(84, 50 + dx * 40));
    const topPct = Math.max(20, Math.min(46, 33 + dy * 28));
    return { leftPct, topPct };
  };

  return (
    <View style={styles.mapCanvas}>
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 393 852" preserveAspectRatio="xMidYMid slice" fill="none">
        <Rect width="393" height="852" fill={Colors.white} />
        {/* Soft Cream Campus Grounds / Blocks */}
        <Rect x="28" y="90" width="130" height="92" rx="12" fill={Colors.cream} fillOpacity={0.45} />
        <Rect x="215" y="108" width="142" height="110" rx="14" fill={Colors.cream} fillOpacity={0.5} />
        <Rect x="34" y="245" width="145" height="120" rx="12" fill={Colors.cream} fillOpacity={0.4} />
        <Rect x="225" y="275" width="132" height="95" rx="12" fill={Colors.cream} fillOpacity={0.45} />

        {/* Secondary Campus Roads (Warm Grey) */}
        <Path d="M0 198 H393" stroke={Colors.warmGrey} strokeWidth={6} strokeLinecap="round" />
        <Path d="M196 0 V560" stroke={Colors.warmGrey} strokeWidth={6} strokeLinecap="round" />
        <Path d="M0 392 Q180 375 393 405" stroke={Colors.warmGrey} strokeWidth={5} strokeLinecap="round" />

        {/* Primary Campus Roads (Cream) */}
        <Path
          d="M-10 232 C95 228, 175 215, 200 225 C255 245, 315 245, 405 240"
          stroke={Colors.cream}
          strokeWidth={14}
          strokeLinecap="round"
        />
        <Path d="M196 40 V540" stroke={Colors.cream} strokeWidth={14} strokeLinecap="round" />

        {/* Delivery Route (Mocha) */}
        <Path
          d="M98 292 L196 292 L196 226 L284 226 L284 176"
          stroke={Colors.mocha}
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={trackingMode ? undefined : '8 6'}
        />

        {/* Map Labels (Espresso) */}
        <SvgText x="48" y="142" fill={Colors.espresso} fontSize="11" fontWeight="600" opacity={0.75}>
          CS &amp; IT BLOCK
        </SvgText>
        <SvgText x="234" y="156" fill={Colors.espresso} fontSize="11" fontWeight="600" opacity={0.75}>
          SOE MAIN BLOCK
        </SvgText>
        <SvgText x="52" y="318" fill={Colors.espresso} fontSize="11" fontWeight="600" opacity={0.75}>
          MECH PARKING
        </SvgText>
        <SvgText x="236" y="328" fill={Colors.espresso} fontSize="11" fontWeight="600" opacity={0.75}>
          AMENITY CENTRE
        </SvgText>
      </Svg>

      {/* Dispatch Bay / Current Location */}
      {trackingMode ? (
        <View style={[styles.dispatchPin, { left: '24%', top: '34%' }]}>
          <Fuel size={15} color={Colors.cream} />
        </View>
      ) : (
        <View style={[styles.currentHalo, { left: '25%', top: '34%' }]}>
          <View style={styles.currentCore} />
        </View>
      )}

      {/* Campus Location Pins */}
      {locations.slice(0, 5).map((loc) => {
        const { leftPct, topPct } = project(loc.latitude, loc.longitude);
        const isSelected = loc.id === selectedLocationId && !outOfBoundsTest;

        return (
          <Pressable
            key={loc.id}
            onPress={() => onSelectLocation?.(loc)}
            style={[
              styles.pinWrap,
              {
                left: `${leftPct}%`,
                top: `${topPct}%`,
                zIndex: isSelected ? 20 : 10,
              },
            ]}
          >
            {isSelected ? (
              <View style={styles.selectedLabelPill}>
                <Text style={styles.selectedLabelText} numberOfLines={1}>
                  {loc.name}
                </Text>
              </View>
            ) : null}
            <View
              style={[
                styles.pinCircle,
                isSelected ? styles.pinCircleSelected : styles.pinCircleDefault,
              ]}
            >
              <MapPin size={isSelected ? 17 : 14} color={Colors.cream} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  mapCanvas: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: Colors.white,
    overflow: 'hidden',
  },
  currentHalo: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.overlayTaupe,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -18,
    marginTop: -18,
    zIndex: 15,
  },
  currentCore: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.espresso,
    borderWidth: 2,
    borderColor: Colors.white,
  },
  dispatchPin: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.espresso,
    borderWidth: 2,
    borderColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -16,
    marginTop: -16,
    zIndex: 15,
  },
  pinWrap: {
    position: 'absolute',
    alignItems: 'center',
    marginLeft: -45,
    marginTop: -22,
    width: 90,
  },
  selectedLabelPill: {
    backgroundColor: Colors.espresso,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: Colors.glassBorderWhite,
    marginBottom: 4,
  },
  selectedLabelText: {
    color: Colors.cream,
    fontSize: 10,
    fontWeight: '700',
  },
  pinCircle: {
    borderWidth: 2,
    borderColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.espresso,
    shadowOpacity: 0.28,
    shadowRadius: 6,
    elevation: 5,
  },
  pinCircleDefault: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.espresso,
  },
  pinCircleSelected: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.mocha,
  },
});
