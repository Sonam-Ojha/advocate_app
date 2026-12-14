import { Image } from 'expo-image';
import { useRef } from 'react';
import { StyleSheet, View, useWindowDimensions, type AccessibilityActionEvent, type GestureResponderEvent } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { tokens } from '@/theme/tokens';

import { adjustCrop, FULL_PAGE, type Crop, type CropHandle } from './forms';
import type { ScanPage } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;
const HANDLE = tokens.layout.touchTarget;
const MAX_HEIGHT = 420;

/**
 * Crop box over a scanned page: drag a corner or the box. Coordinates are
 * fractions of the page after rotation, as the API expects. Screen readers
 * can adjust each corner (swipe up/down moves it inward/outward).
 */
export function CropEditor({ page, onChange, label }: { page: ScanPage; onChange: (crop: Crop | null) => void; label: string }) {
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const drag = useRef<{ handle: CropHandle; x: number; y: number; start: Crop } | null>(null);
  const box = page.crop ?? FULL_PAGE;

  // Size of the page on screen after rotation.
  const imageWidth = page.file.width || 3;
  const imageHeight = page.file.height || 4;
  const turned = page.rotation % 180 !== 0;
  const pageWidth = turned ? imageHeight : imageWidth;
  const pageHeight = turned ? imageWidth : imageHeight;
  const scale = Math.min(Math.min(windowWidth - tokens.space.xl * 2, 480) / pageWidth, MAX_HEIGHT / pageHeight);
  const frameWidth = pageWidth * scale;
  const frameHeight = pageHeight * scale;
  const shownWidth = imageWidth * scale;
  const shownHeight = imageHeight * scale;

  const begin = (handle: CropHandle, event: GestureResponderEvent) => {
    drag.current = { handle, x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, start: box };
  };
  const move = (event: GestureResponderEvent) => {
    const state = drag.current;
    if (!state) return;
    onChange(adjustCrop(state.start, state.handle, (event.nativeEvent.pageX - state.x) / frameWidth, (event.nativeEvent.pageY - state.y) / frameHeight));
  };
  const end = () => {
    drag.current = null;
  };
  // Shared touch settings; the grant handler (which corner) is set on each view.
  const touch = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
  };


  // Screen readers: "increment" moves a corner inward, "decrement" outward.
  const inward: Record<Exclude<CropHandle, 'move'>, [number, number]> = { nw: [1, 1], ne: [-1, 1], sw: [1, -1], se: [-1, -1] };
  const adjust = (handle: Exclude<CropHandle, 'move'>) => (event: AccessibilityActionEvent) => {
    const sign = event.nativeEvent.actionName === 'increment' ? 0.02 : -0.02;
    onChange(adjustCrop(box, handle, inward[handle][0] * sign, inward[handle][1] * sign));
  };

  const corners: { key: Exclude<CropHandle, 'move'>; style: object }[] = [
    { key: 'nw', style: { left: -HANDLE / 2, top: -HANDLE / 2 } },
    { key: 'ne', style: { right: -HANDLE / 2, top: -HANDLE / 2 } },
    { key: 'sw', style: { left: -HANDLE / 2, bottom: -HANDLE / 2 } },
    { key: 'se', style: { right: -HANDLE / 2, bottom: -HANDLE / 2 } },
  ];

  return (
    <View style={styles.wrap} testID="crop-editor">
      <View style={[styles.frame, { width: frameWidth, height: frameHeight }]}>
        <Image
          source={{ uri: page.file.uri }}
          accessibilityLabel={label}
          contentFit="fill"
          style={{
            position: 'absolute',
            width: shownWidth,
            height: shownHeight,
            left: (frameWidth - shownWidth) / 2,
            top: (frameHeight - shownHeight) / 2,
            transform: [{ rotate: `${page.rotation}deg` }],
          }}
        />
        {/* Dim the parts of the page that are cut away. */}
        <View pointerEvents="none" style={[styles.shade, { left: 0, right: 0, top: 0, height: box.y * frameHeight }]} />
        <View pointerEvents="none" style={[styles.shade, { left: 0, right: 0, top: (box.y + box.height) * frameHeight, bottom: 0 }]} />
        <View pointerEvents="none" style={[styles.shade, { left: 0, width: box.x * frameWidth, top: box.y * frameHeight, height: box.height * frameHeight }]} />
        <View
          pointerEvents="none"
          style={[styles.shade, { left: (box.x + box.width) * frameWidth, right: 0, top: box.y * frameHeight, height: box.height * frameHeight }]}
        />
        <View
          {...touch}
          onResponderGrant={(event) => begin('move', event)}
          onResponderMove={(event) => move(event)}
          onResponderRelease={() => end()}
          onResponderTerminate={() => end()}
          accessible
          accessibilityLabel={t('documents.scan.cropArea')}
          style={[
            styles.box,
            { left: box.x * frameWidth, top: box.y * frameHeight, width: box.width * frameWidth, height: box.height * frameHeight },
          ]}
          testID="crop-box"
        >
          {corners.map((corner) => (
            <View
              key={corner.key}
              {...touch}
              onResponderGrant={(event) => begin(corner.key, event)}
              onResponderMove={(event) => move(event)}
              onResponderRelease={() => end()}
              onResponderTerminate={() => end()}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={t(`documents.scan.handle_${corner.key}`)}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={adjust(corner.key)}
              style={[styles.handle, corner.style]}
              testID={`crop-handle-${corner.key}`}
            >
              <View style={styles.dot} />
            </View>
          ))}
        </View>
      </View>
      <Text variant="small" style={styles.center}>
        {t('documents.scan.cropHint')}
      </Text>
      {page.crop ? <Button title={t('documents.scan.cropReset')} variant="ghost" size="sm" onPress={() => onChange(null)} /> : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { alignItems: 'center', gap: tokens.space.sm },
  frame: { overflow: 'hidden', borderRadius: tokens.radius.control, backgroundColor: c.surfaceMuted, borderWidth: 1, borderColor: c.border },
  box: { position: 'absolute', borderWidth: 2, borderColor: c.primary },
  shade: { position: 'absolute', backgroundColor: c.overlay },
  handle: { position: 'absolute', width: HANDLE, height: HANDLE, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 18, height: 18, borderRadius: tokens.radius.pill, backgroundColor: c.primary, borderWidth: 2, borderColor: c.primaryForeground },
  center: { textAlign: 'center' },
}));
