import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

type Props = {
  /** 0–100; null draws only the track. */
  value: number | null;
  color: string;
  size?: number;
  stroke?: number;
  track?: string;
  children?: ReactNode;
};

/** Circular progress ring with content in the middle (Home "Live Telemetry" tiles). */
export default function RingGauge({ value, color, size = 60, stroke = 6, track = '#E3EAE5', children }: Props) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  const mid = size / 2;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Circle cx={mid} cy={mid} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {pct > 0 && (
          <Circle
            cx={mid}
            cy={mid}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - pct / 100)}
            transform={`rotate(-90 ${mid} ${mid})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}
