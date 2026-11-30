import { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { smoothPath } from '../analytics/chartScale';

type Props = {
  /** Oldest first; nulls (days without readings) are skipped. */
  values: (number | null)[];
  color: string;
  height?: number;
};

const PAD_Y = 4;

/** Small smooth area line for the Home "7-Day Moisture Trend" card. */
export default function Sparkline({ values, color, height = 48 }: Props) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));

  const n = values.length;
  const nums = values.filter((v): v is number => v !== null);
  const min = nums.length > 0 ? Math.min(...nums) : 0;
  const max = nums.length > 0 ? Math.max(...nums) : 1;
  const span = max - min || 1;
  const points = values
    .map((v, i) =>
      v === null
        ? null
        : {
            x: n > 1 ? (i / (n - 1)) * width : width / 2,
            y: PAD_Y + (1 - (v - min) / span) * (height - PAD_Y * 2),
          },
    )
    .filter((p): p is { x: number; y: number } => p !== null);

  const line = smoothPath(points);
  const area =
    points.length > 1
      ? `${line}L${points[points.length - 1].x.toFixed(1)} ${height}L${points[0].x.toFixed(1)} ${height}Z`
      : '';

  return (
    <View onLayout={onLayout} style={{ height }}>
      {width > 0 && points.length > 1 && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="homeSparkFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.28} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={area} fill="url(#homeSparkFill)" />
          <Path d={line} stroke={color} strokeWidth={2.2} fill="none" strokeLinecap="round" />
        </Svg>
      )}
      {/* Only one day of data so far: no line yet, so show that day as a dot. */}
      {width > 0 && points.length === 1 && (
        <Svg width={width} height={height}>
          <Circle cx={points[0].x} cy={height / 2} r={5} fill={color} stroke="#FFFFFF" strokeWidth={2} />
        </Svg>
      )}
    </View>
  );
}
