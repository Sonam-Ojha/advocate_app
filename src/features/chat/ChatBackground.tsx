/** Draws a chat wallpaper behind the messages (see ./wallpaper). Nothing for the default background. */
import { Image } from 'expo-image';
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, G, Pattern, Rect } from 'react-native-svg';

import { useColorSchemeValue } from '@/theme/scheme';
import { WALLPAPER_DIM, WALLPAPER_DOODLE_INK, WALLPAPER_INK } from '@/theme/wallpaperPalette';

import { isDoodle, patternTile } from './patterns';
import { COLOR_SHADES, type Wallpaper, type WallpaperPattern } from './wallpaper';

/** `scale` shrinks the pattern, for the small samples in the picker. */
export function ChatBackground({ wallpaper, scale = 1, testID = 'chat-wallpaper' }: { wallpaper: Wallpaper | null; scale?: number; testID?: string }) {
  const dark = useColorSchemeValue() === 'dark';
  if (!wallpaper) return null;
  if (wallpaper.kind === 'photo') {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none" testID={testID}>
        <Image source={{ uri: wallpaper.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        {wallpaper.dim ? <View style={[StyleSheet.absoluteFill, styles.dim]} /> : null}
      </View>
    );
  }
  const base = COLOR_SHADES[wallpaper.color][dark ? 'dark' : 'light'];
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: base }]} pointerEvents="none" testID={testID}>
      {wallpaper.pattern ? <PatternLayer pattern={wallpaper.pattern} scale={scale} dark={dark} /> : null}
    </View>
  );
}

function PatternLayer({ pattern, scale, dark }: { pattern: WallpaperPattern; scale: number; dark: boolean }) {
  // Every background on screen needs its own pattern id: on web the ids share one document.
  const id = `wp-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const ink = (isDoodle(pattern) ? WALLPAPER_DOODLE_INK : WALLPAPER_INK)[dark ? 'dark' : 'light'];
  const tile = patternTile(pattern, ink);
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <Pattern id={id} patternUnits="userSpaceOnUse" width={tile.width * scale} height={tile.height * scale}>
          <G transform={`scale(${scale})`}>{tile.content}</G>
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: WALLPAPER_DIM },
});
