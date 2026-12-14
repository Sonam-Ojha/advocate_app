/**
 * Dependency-free charts (Phase 15, D10) drawn with react-native-svg and coloured by tokens (so
 * they follow light / dark). Every chart is one accessible element whose label reads the values
 * as text; labels and legends are normal `Text` (right font, text size, Hindi).
 */
import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { themedStyles } from '@/theme/themedStyles';
import { tokens, type ColorToken } from '@/theme/tokens';

import { Text } from '../Text';

export interface ChartDatum {
  label: string;
  value: number;
  /** Colour token for this bar / segment (default: the series palette). */
  color?: ColorToken;
}

/** Categorical series colours, in order. */
export const SERIES: ColorToken[] = ['primary', 'secondary', 'success', 'warning', 'danger', 'mutedStrong'];

function seriesColor(index: number, token?: ColorToken): string {
  return tokens.color[token ?? SERIES[index % SERIES.length]];
}

/** "Label: value, label: value" for screen readers. */
export function chartSummary(title: string, data: ChartDatum[], format: (value: number) => string = String): string {
  return `${title}. ${data.map((d) => `${d.label}: ${format(d.value)}`).join(', ')}`;
}

function useWidth(initial = 0): [number, (event: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(initial);
  return [width, (event) => setWidth(Math.round(event.nativeEvent.layout.width))];
}

interface ChartProps {
  title: string;
  data: ChartDatum[];
  height?: number;
  format?: (value: number) => string;
  testID?: string;
}

export function BarChart({ title, data, height = 160, format = String, testID = 'bar-chart' }: ChartProps) {
  const { t } = useTranslation();
  const [width, onLayout] = useWidth(280);
  const max = Math.max(1, ...data.map((d) => d.value));
  const gap = tokens.space.sm;
  const barWidth = data.length > 0 ? Math.max(4, (width - gap * (data.length - 1)) / data.length) : 0;
  const empty = data.every((d) => d.value === 0);

  return (
    <View style={styles.chart} accessible accessibilityRole="image" accessibilityLabel={empty ? `${title}. ${t('ux.chart.empty')}` : chartSummary(title, data, format)} testID={testID}>
      <View onLayout={onLayout} style={{ height }}>
        <Svg width={width} height={height}>
          <Line x1={0} x2={width} y1={height - 1} y2={height - 1} stroke={tokens.color.border} strokeWidth={1} />
          {data.map((d, index) => {
            const h = Math.max(d.value > 0 ? 3 : 0, (d.value / max) * (height - tokens.space.md));
            return <Rect key={d.label} x={index * (barWidth + gap)} y={height - 1 - h} width={barWidth} height={h} rx={tokens.radius.sm} fill={seriesColor(0, d.color)} />;
          })}
        </Svg>
      </View>
      <View style={styles.axis}>
        {data.map((d) => (
          <Text key={d.label} variant="caption" numberOfLines={1} style={[styles.axisLabel, { width: barWidth + gap }]}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function LineChart({ title, data, height = 160, format = String, area = false, testID = 'line-chart' }: ChartProps & { area?: boolean }) {
  const { t } = useTranslation();
  const [width, onLayout] = useWidth(280);
  const max = Math.max(1, ...data.map((d) => d.value));
  const pad = tokens.space.xs;
  const step = data.length > 1 ? (width - pad * 2) / (data.length - 1) : 0;
  const points = data.map((d, index) => ({ x: pad + index * step, y: pad + (1 - d.value / max) * (height - pad * 2) }));
  const line = points.map((p, index) => `${index === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const fill = points.length > 1 ? `${line} L${points[points.length - 1].x.toFixed(1)},${height} L${points[0].x.toFixed(1)},${height} Z` : '';
  const empty = data.every((d) => d.value === 0);

  return (
    <View style={styles.chart} accessible accessibilityRole="image" accessibilityLabel={empty ? `${title}. ${t('ux.chart.empty')}` : chartSummary(title, data, format)} testID={testID}>
      <View onLayout={onLayout} style={{ height }}>
        <Svg width={width} height={height}>
          {[0.25, 0.5, 0.75].map((f) => (
            <Line key={f} x1={0} x2={width} y1={height * f} y2={height * f} stroke={tokens.color.border} strokeWidth={1} strokeDasharray="4 4" />
          ))}
          {area && fill ? <Path d={fill} fill={tokens.color.primarySoft} /> : null}
          {line ? <Path d={line} stroke={tokens.color.primary} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {points.map((p, index) => (
            <Circle key={data[index].label} cx={p.x} cy={p.y} r={3.5} fill={tokens.color.surface} stroke={tokens.color.primary} strokeWidth={2} />
          ))}
        </Svg>
      </View>
      <View style={[styles.axis, styles.spread]}>
        {data.map((d) => (
          <Text key={d.label} variant="caption" numberOfLines={1}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function DonutChart({ title, data, size = 140, format = String, centerLabel, testID = 'donut-chart' }: Omit<ChartProps, 'height'> & { size?: number; centerLabel?: string }) {
  const { t } = useTranslation();
  const total = data.reduce((sum, d) => sum + Math.max(0, d.value), 0);
  const stroke = Math.round(size * 0.14);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <View
      style={[styles.chart, styles.donutRow]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={total === 0 ? `${title}. ${t('ux.chart.empty')}` : chartSummary(title, data, format)}
      testID={testID}
    >
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          {/* Start at 12 o'clock. A transform string, not rotation/originX: on web those become an invalid `transform-origin` DOM attribute. */}
          <G transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            <Circle cx={size / 2} cy={size / 2} r={radius} stroke={tokens.color.surfaceMuted} strokeWidth={stroke} fill="none" />
            {total > 0
              ? data.map((d, index) => {
                  const length = (Math.max(0, d.value) / total) * circumference;
                  const segment = (
                    <Circle
                      key={d.label}
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      stroke={seriesColor(index, d.color)}
                      strokeWidth={stroke}
                      strokeDasharray={`${length} ${circumference - length}`}
                      strokeDashoffset={-offset}
                      fill="none"
                    />
                  );
                  offset += length;
                  return segment;
                })
              : null}
          </G>
        </Svg>
        {centerLabel ? (
          <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
            <Text variant="label" weight="semibold">
              {centerLabel}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.legend}>
        {data.map((d, index) => (
          <View key={d.label} style={styles.legendRow}>
            <View style={[styles.swatch, { backgroundColor: seriesColor(index, d.color) }]} />
            <Text variant="small" style={styles.flex} numberOfLines={2}>
              {d.label}
            </Text>
            <Text variant="small" weight="semibold" tone="default">
              {format(d.value)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chart: { gap: tokens.space.sm, width: '100%' },
    axis: { flexDirection: 'row' },
    axisLabel: { textAlign: 'center' },
    spread: { justifyContent: 'space-between' },
    donutRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.md },
    center: { alignItems: 'center', justifyContent: 'center' },
    legend: { flex: 1, minWidth: 140, gap: tokens.space.xs + 2 },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
    swatch: { width: tokens.space.sm + 2, height: tokens.space.sm + 2, borderRadius: tokens.radius.pill },
    flex: { flex: 1, minWidth: 0 },
  }),
);
