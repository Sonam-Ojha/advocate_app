import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';

import { getActiveScheme, restoreSavedTheme, setSystemScheme, setThemePreference, THEME_STORAGE_KEY } from '@/theme/scheme';
import { navigationTheme, ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { themedStyles } from '@/theme/themedStyles';
import { palettes, tokens } from '@/theme/tokens';

jest.mock('expo-router', () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  DefaultTheme: { dark: false, colors: { text: 'x' }, fonts: {} },
  DarkTheme: { dark: true, colors: { text: 'y' }, fonts: {} },
}));

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('live colour tokens', () => {
  it('reads the active palette', () => {
    expect(tokens.color.background).toBe(palettes.light.background);
    setThemePreference('dark');
    expect(getActiveScheme()).toBe('dark');
    expect(tokens.color.background).toBe(palettes.dark.background);
    expect(tokens.color.background).not.toBe(palettes.light.background);
    setThemePreference('light');
    expect(tokens.color.foreground).toBe(palettes.light.foreground);
  });

  it('has the same colour names in both palettes', () => {
    expect(Object.keys(palettes.dark).sort()).toEqual(Object.keys(palettes.light).sort());
  });

  it('follows the system only for the system preference', () => {
    setSystemScheme('dark');
    expect(getActiveScheme()).toBe('dark');
    setThemePreference('light');
    expect(getActiveScheme()).toBe('light');
    setSystemScheme('dark');
    expect(getActiveScheme()).toBe('light');
  });
});

describe('themedStyles', () => {
  it('runs the factory once per scheme and caches the result', () => {
    const factory = jest.fn(() => StyleSheet.create({ card: { backgroundColor: tokens.color.surface } }));
    const styles = themedStyles(factory);
    expect(factory).not.toHaveBeenCalled();

    expect(styles.card.backgroundColor).toBe(palettes.light.surface);
    expect(styles.card.backgroundColor).toBe(palettes.light.surface);
    expect(factory).toHaveBeenCalledTimes(1);

    setThemePreference('dark');
    expect(styles.card.backgroundColor).toBe(palettes.dark.surface);
    expect(factory).toHaveBeenCalledTimes(2);

    setThemePreference('light');
    expect(styles.card.backgroundColor).toBe(palettes.light.surface);
    // Light was cached: no third run.
    expect(factory).toHaveBeenCalledTimes(2);
    expect(Object.keys(styles)).toEqual(['card']);
  });
});

describe('theme preference', () => {
  it('is remembered on the device and restored at start-up', async () => {
    setThemePreference('dark');
    await Promise.resolve();
    expect(await AsyncStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    setThemePreference('system', { remember: false });
    expect(getActiveScheme()).toBe('light');
    await restoreSavedTheme();
    expect(getActiveScheme()).toBe('dark');
  });

  it('ignores unknown saved values', async () => {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, 'purple');
    await restoreSavedTheme();
    expect(getActiveScheme()).toBe('light');
  });

  it('builds a navigation theme from the tokens', () => {
    expect(navigationTheme('dark').dark).toBe(true);
    setThemePreference('dark');
    expect(navigationTheme('dark').colors.background).toBe(palettes.dark.background);
  });
});

const probeStyles = themedStyles(() => StyleSheet.create({ box: { backgroundColor: tokens.color.surface } }));

function Probe() {
  const { scheme, preference, setPreference } = useTheme();
  return (
    <View testID="probe" style={probeStyles.box}>
      <Text>{`${scheme}/${preference}`}</Text>
      <Text onPress={() => setPreference('dark')}>go-dark</Text>
    </View>
  );
}

describe('ThemeProvider', () => {
  it('redraws everything below it with the new colours', async () => {
    await render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText('light/system')).toBeTruthy();
    expect(screen.getByTestId('probe')).toHaveStyle({ backgroundColor: palettes.light.surface });

    await fireEvent.press(screen.getByText('go-dark'));
    expect(screen.getByText('dark/dark')).toBeTruthy();
    expect(screen.getByTestId('probe')).toHaveStyle({ backgroundColor: palettes.dark.surface });
  });
});
