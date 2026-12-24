/**
 * Chat wallpaper patterns (2026-12-24): original doodle sets drawn as light line art, and simple repeating shapes.
 * Each one is a square-ish tile that the SVG <Pattern> repeats behind the messages.
 */
import { G, Path } from 'react-native-svg';

import type { WallpaperPattern } from './wallpaper';

/** A circle as a path, so every tile is just a list of path strings. */
function ring(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
}

/** Doodle icons, each drawn in a 24 x 24 box. */
const ICONS = {
  scale: ['M12 3v17 M7 20h10 M4 7h16 M4 7l-2.5 6 M4 7l2.5 6 M1.5 13a2.5 2.5 0 0 0 5 0z M20 7l-2.5 6 M20 7l2.5 6 M17.5 13a2.5 2.5 0 0 0 5 0z'],
  gavel: ['M13 3l8 8-3 3-8-8z M14 10l-9.5 9.5 M13 21h8'],
  book: ['M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z M4 21V5 M8 7h7 M8 10h5'],
  document: ['M7 3h7l4 4v14H7z M14 3v4h4 M10 12h5 M10 16h5'],
  pen: ['M4 20l4-1 11-11-3-3L5 16z M14 7l3 3'],
  briefcase: ['M3 8h18v11H3z M9 8V5h6v3 M3 13h18'],
  court: ['M3 21h18 M4 18h16 M12 3l9 5H3z M6 10v8 M10 10v8 M14 10v8 M18 10v8'],
  calendar: ['M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5'],
  bubble: ['M4 5h16v11H9l-5 4z M8 9h8 M8 12h5'],
  heart: ['M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z'],
  smile: [ring(12, 12, 9), 'M8.5 14.5a4 4 0 0 0 7 0 M9 9.5v.5 M15 9.5v.5'],
  star: ['M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z'],
  music: ['M9 18V5l10-2v13', ring(6.5, 18, 2.5), ring(16.5, 16, 2.5)],
  coffee: ['M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M16 11h2a2 2 0 0 1 0 4h-2 M8 3v3 M12 3v3'],
  paperPlane: ['M3 11l18-8-7 18-3-7z M11 14l10-11'],
  sparkle: ['M12 3c.8 5 2 7.2 9 9-7 1.8-8.2 4-9 9-.8-5-2-7.2-9-9 7-1.8 8.2-4 9-9z'],
  leaf: ['M5 19C5 10 11 5 20 4c-1 9-6 15-15 15z M5 19l8-8'],
  flower: [ring(12, 12, 2.5), ring(12, 6, 3), ring(18, 12, 3), ring(12, 18, 3), ring(6, 12, 3)],
  sun: [ring(12, 12, 4), 'M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9L7 7 M17 17l2.1 2.1 M4.9 19.1L7 17 M17 7l2.1-2.1'],
  cloud: ['M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.3 1.5A3.3 3.3 0 0 0 7 18z'],
  sprout: ['M12 21v-8 M12 13c0-4-3-6-7-6 0 4 3 6 7 6z M12 11c0-4 3-6 7-6 0 4-3 6-7 6z'],
  drop: ['M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z'],
  mountain: ['M2 20l7-11 4 6 3-4 6 9z'],
  moon: ['M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z'],
  planet: [ring(12, 12, 5), 'M3.5 15.5c-1-2 4-5.5 9-7.5s9-2.5 9.5-.5-4 5.5-9 7.5-8.5 2.5-9.5.5z'],
  rocket: ['M12 2c3 3 4 7 4 11l-2 3h-4l-2-3c0-4 1-8 4-11z M8 13l-3 3v3l3-2 M16 13l3 3v3l-3-2 M10 19l2 3 2-3', ring(12, 9, 1.5)],
  comet: [ring(16, 8, 3.5), 'M13.5 10.5L4 20 M12 8l-6 6 M16 12l-6 6'],
  plane: ['M21 15v-2l-7-4V4a2 2 0 0 0-4 0v5l-7 4v2l7-2v4l-2 2v1l4-1 4 1v-1l-2-2v-4z'],
  suitcase: ['M5 8h14v12H5z M9 8V5h6v3 M9 12v4 M15 12v4'],
  camera: ['M3 8h4l2-3h6l2 3h4v11H3z', ring(12, 13, 3.5)],
  pin: ['M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z', ring(12, 10, 2.5)],
  compass: [ring(12, 12, 9), 'M15.5 8.5l-2 5-5 2 2-5z'],
  ticket: ['M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z M14 7v2 M14 11v2 M14 15v2'],
} satisfies Record<string, string[]>;

type IconName = keyof typeof ICONS;

/** Where the eight icons of a doodle tile sit (x, y, turn), with small dots and sparks filling the gaps. */
const DOODLE_TILE = 128;
const SLOTS: [number, number, number][] = [
  [10, 8, -14],
  [56, 6, 12],
  [98, 18, -8],
  [26, 50, 20],
  [74, 46, -18],
  [6, 92, 6],
  [52, 96, -10],
  [98, 82, 16],
];
const FILLER = [ring(48, 40, 1.4), ring(100, 64, 1.4), ring(38, 84, 1.4), ring(86, 120, 1.4), 'M14 72v4 M12 74h4', 'M72 80v4 M70 82h4', 'M118 50v4 M116 52h4'];

const DOODLES: Record<string, IconName[]> = {
  legal: ['scale', 'gavel', 'book', 'document', 'court', 'pen', 'briefcase', 'calendar'],
  fun: ['bubble', 'heart', 'smile', 'star', 'music', 'coffee', 'paperPlane', 'sparkle'],
  nature: ['leaf', 'flower', 'sun', 'cloud', 'sprout', 'drop', 'mountain', 'leaf'],
  space: ['moon', 'star', 'planet', 'sparkle', 'rocket', 'comet', 'star', 'sparkle'],
  travel: ['plane', 'suitcase', 'camera', 'pin', 'compass', 'mountain', 'ticket', 'cloud'],
};

type Shape = { width: number; height: number; strokes?: string[]; fills?: string[]; strokeWidth: number };

const SHAPES: Record<string, Shape> = {
  dots: { width: 24, height: 24, fills: [ring(12, 12, 2)], strokeWidth: 0 },
  lines: { width: 24, height: 24, strokes: ['M-6 6 L6 -6 M0 24 L24 0 M18 30 L30 18'], strokeWidth: 2 },
  grid: { width: 24, height: 24, strokes: ['M0 0H24 M0 0V24'], strokeWidth: 1.5 },
  waves: { width: 40, height: 20, strokes: ['M0 10 Q10 2 20 10 T40 10'], strokeWidth: 1.6 },
  zigzag: { width: 24, height: 16, strokes: ['M0 12 L6 4 L12 12 L18 4 L24 12'], strokeWidth: 1.6 },
  honeycomb: { width: 17.32, height: 30, strokes: ['M8.66 0 L17.32 5 L17.32 15 L8.66 20 L0 15 L0 5 Z M8.66 20 L8.66 30'], strokeWidth: 1.2 },
  diamonds: { width: 24, height: 24, strokes: ['M12 3 L21 12 L12 21 L3 12Z'], strokeWidth: 1.4 },
  bubbles: { width: 64, height: 64, strokes: [ring(14, 14, 7), ring(44, 22, 4), ring(30, 46, 10), ring(56, 54, 3), ring(8, 52, 3)], strokeWidth: 1.4 },
  plus: { width: 24, height: 24, strokes: ['M12 8v8 M8 12h8'], strokeWidth: 1.8 },
  confetti: {
    width: 64,
    height: 64,
    strokes: ['M10 8l6 2-4 5z', 'M36 10q3-4 6 0t6 0', ring(54, 30, 3), 'M8 38l6 4', 'M30 34l7 1-3 6z', 'M12 54q3-4 6 0t6 0', ring(46, 52, 2.5), 'M52 6l3 5'],
    strokeWidth: 1.6,
  },
};

/** True for the doodle sets: they read a touch stronger and shrink more in a small sample. */
export function isDoodle(pattern: WallpaperPattern): boolean {
  return pattern in DOODLES;
}

/** The tile size and drawing of one pattern in the given ink. */
export function patternTile(pattern: WallpaperPattern, ink: string): { width: number; height: number; content: React.ReactNode } {
  const doodle = DOODLES[pattern];
  if (doodle) {
    return {
      width: DOODLE_TILE,
      height: DOODLE_TILE,
      content: (
        <G stroke={ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {SLOTS.map(([x, y, turn], index) => (
            <G key={index} transform={`translate(${x} ${y}) rotate(${turn} 12 12)`}>
              {ICONS[doodle[index]].map((d, part) => (
                <Path key={part} d={d} />
              ))}
            </G>
          ))}
          {FILLER.map((d, index) => (
            <Path key={`f${index}`} d={d} />
          ))}
        </G>
      ),
    };
  }
  const shape = SHAPES[pattern];
  return {
    width: shape.width,
    height: shape.height,
    content: (
      <G strokeLinecap="round" strokeLinejoin="round">
        {(shape.strokes ?? []).map((d, index) => (
          <Path key={`s${index}`} d={d} stroke={ink} strokeWidth={shape.strokeWidth} fill="none" />
        ))}
        {(shape.fills ?? []).map((d, index) => (
          <Path key={`f${index}`} d={d} fill={ink} />
        ))}
      </G>
    ),
  };
}
