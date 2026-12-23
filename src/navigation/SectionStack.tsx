import { Stack, router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BrandTitle, HeaderActions } from '@/features/shell/HeaderButtons';
import { fontFamilyFor } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

const c = tokens.color;

/**
 * Stack for a tab that has list → detail → form screens (cases, clients).
 * Same header look as the tab headers; the tab hides its own header for it.
 * Each screen sets its title with <Stack.Screen options={{ title }} />.
 * The first screen of a stack carries the menu button (drawer), the brand, search and the
 * notification bell (Phase 15, D9); inner screens show the back button instead.
 * An inner screen opened directly (a link or a browser refresh) has nothing behind it, so its back
 * button goes to the first screen of the stack instead (owner request 2026-12-22).
 * `standalone`: a screen that belongs to no tab (Notifications, owner request 2026-12-22): its first screen shows a back
 * button to where the user came from (the dashboard when there is nothing behind it), no search or bell.
 */
export function SectionStack({ standalone = false }: { standalone?: boolean } = {}) {
  const { i18n } = useTranslation();
  return (
    <Stack
      screenOptions={({ route, navigation }) => ({
        headerTitleAlign: 'left',
        headerShadowVisible: false,
        headerTintColor: c.primary,
        headerStyle: { backgroundColor: c.surface },
        headerTitleStyle: { fontFamily: fontFamilyFor('semibold', i18n.language), fontSize: tokens.fontSize.lg, color: c.foreground },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: c.background },
        ...(route.name === 'index' && standalone
          ? { headerLeft: () => <BackToStart onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> }
          : route.name === 'index'
          ? {
              // The menu (drawer) button lives on the Dashboard only (2026-12-22).
              headerTitle: ({ children }: { children: string }) => <BrandTitle title={children} />,
              headerRight: () => <HeaderActions />,
            }
          : navigation.getState().routes[0]?.key !== route.key
            ? {}
            : { headerLeft: () => <BackToStart onPress={() => navigation.dispatch({ type: 'REPLACE', payload: { name: 'index' } })} /> }),
      })}
    />
  );
}

/** Back button for an inner screen with no history: replaces it with the stack's first screen. */
function BackToStart({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('practice.back')}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        minWidth: tokens.layout.touchTarget,
        minHeight: tokens.layout.touchTarget,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: tokens.radius.pill,
        backgroundColor: pressed ? c.primarySoft : 'transparent',
      })}
      testID="header-back"
    >
      <ArrowLeft size={tokens.iconSize.lg} color={c.primary} />
    </Pressable>
  );
}
