import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { Colors } from '../theme/colors';

interface CampusLogoProps {
  size?: number;
  variant?: 'dark' | 'light';
}

/**
 * Exact Stitch Geometric Fuel-Drop + Mobility Pin Emblem
 */
export const CampusLogo: React.FC<CampusLogoProps> = ({ size = 56, variant = 'dark' }) => {
  const iconSize = Math.round(size * 0.56);
  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.28),
          backgroundColor: variant === 'dark' ? Colors.darkSurfaceContainer : Colors.cream,
          borderColor: variant === 'dark' ? Colors.borderMochaStrong : Colors.warmGrey,
        },
      ]}
    >
      <View style={styles.sheen} pointerEvents="none" />
      <Svg width={iconSize} height={iconSize} viewBox="0 0 52 52" fill="none">
        <Path
          d="M26 5C26 5 11 21.4 11 31.5C11 39.7843 17.7157 46.5 26 46.5C34.2843 46.5 41 39.7843 41 31.5C41 21.4 26 5 26 5Z"
          fill={Colors.mocha}
          stroke={Colors.cream}
          strokeWidth={2.2}
        />
        <Circle cx={26} cy={31} r={6.5} fill={Colors.espresso} stroke={Colors.taupe} strokeWidth={2} />
        <Circle cx={26} cy={31} r={2.5} fill={Colors.cream} />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '45%',
    backgroundColor: Colors.sheenWhite,
  },
});
