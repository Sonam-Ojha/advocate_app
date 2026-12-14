import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { BrandTitle, HeaderActions, MenuButton } from '@/features/shell/HeaderButtons';
import { fontFamilyFor } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

const c = tokens.color;

/**
 * Stack for a tab that has list → detail → form screens (cases, clients).
 * Same header look as the tab headers; the tab hides its own header for it.
 * Each screen sets its title with <Stack.Screen options={{ title }} />.
 * The first screen of a stack carries the menu button (drawer), the brand, search and the
 * notification bell (Phase 15, D9); inner screens show the back button instead.
 */
export function SectionStack() {
  const { i18n } = useTranslation();
  return (
    <Stack
      screenOptions={({ route }) => ({
        headerTitleAlign: 'left',
        headerShadowVisible: false,
        headerTintColor: c.primary,
        headerStyle: { backgroundColor: c.surface },
        headerTitleStyle: { fontFamily: fontFamilyFor('semibold', i18n.language), fontSize: tokens.fontSize.lg, color: c.foreground },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: c.background },
        ...(route.name === 'index'
          ? {
              headerLeft: () => <MenuButton />,
              headerTitle: ({ children }: { children: string }) => <BrandTitle title={children} />,
              headerRight: () => <HeaderActions />,
            }
          : {}),
      })}
    />
  );
}
