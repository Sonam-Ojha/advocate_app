import { Link } from 'expo-router';
import { CalendarClock, FileLock2, LogIn, MessagesSquare, UserPlus, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { SystemStatus } from '@/components/SystemStatus';
import { Text } from '@/components/Text';
import { Button, Card, IconTile, type Tone } from '@/components/ui';
import { AuthScreen } from '@/features/auth/AuthForm';
import { BrandMark } from '@/features/branding/BrandMark';
import { useBranding } from '@/features/branding/context';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

const HIGHLIGHTS: { key: string; icon: LucideIcon; tone: Tone }[] = [
  { key: 'practice', icon: CalendarClock, tone: 'primary' },
  { key: 'documents', icon: FileLock2, tone: 'accent' },
  { key: 'chat', icon: MessagesSquare, tone: 'success' },
];

/** First screen when signed out: the brand, what the app does, sign in / create an account, language. */
export default function WelcomeScreen() {
  const { t } = useTranslation();
  const { appName, companyName } = useBranding();
  const layout = useDeviceLayout();
  const twoColumn = layout.columns > 1;

  return (
    <AuthScreen testID="welcome-screen" wide={twoColumn}>
      <View style={[styles.columns, twoColumn && styles.row]}>
        <View style={[styles.column, twoColumn && styles.half, styles.hero]}>
          <BrandMark size="lg" />
          <Text variant="display" accessibilityRole="header">
            {t('mobile.welcomeTitle', { appName })}
          </Text>
          <Text variant="label" tone="primary">
            {t('app.tagline')} · {t('app.poweredBy', { company: companyName })}
          </Text>
          <Text variant="muted">{t('mobile.welcomeBody')}</Text>
          <View style={styles.highlights}>
            {HIGHLIGHTS.map((item) => (
              <View key={item.key} style={styles.highlight}>
                <IconTile icon={item.icon} tone={item.tone} size="sm" />
                <Text variant="small" tone="default" style={styles.flex}>
                  {t(`mobile.highlights.${item.key}`)}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.column, twoColumn && styles.half]}>
          <Card padding="lg" style={styles.actions}>
            <Link href="/sign-in" asChild>
              <Button title={t('auth.signInTitle')} icon={LogIn} block testID="welcome-sign-in" />
            </Link>
            <Link href="/register" asChild>
              <Button title={t('auth.createAccount')} icon={UserPlus} variant="secondary" block testID="welcome-register" />
            </Link>
            <View style={styles.divider} />
            <LanguageSwitcher />
          </Card>
          <SystemStatus />
        </View>
      </View>
      <Text variant="caption" testID="layout-info" style={styles.center}>
        {t('mobile.layout', {
          formFactor: t(`mobile.${layout.formFactor}`),
          orientation: t(`mobile.${layout.isLandscape ? 'landscape' : 'portrait'}`),
          navigation: t(`mobile.${layout.navigation}`),
        })}
      </Text>
    </AuthScreen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    columns: { gap: tokens.space.lg },
    row: { flexDirection: 'row', alignItems: 'flex-start' },
    column: { gap: tokens.space.md },
    half: { flex: 1, minWidth: 0 },
    hero: { paddingTop: tokens.space.md, gap: tokens.space.sm + 4 },
    highlights: { gap: tokens.space.sm + 4, paddingTop: tokens.space.sm },
    highlight: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
    flex: { flex: 1, minWidth: 0 },
    actions: { gap: tokens.space.md, boxShadow: tokens.shadow.raised },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: tokens.color.border },
    center: { textAlign: 'center' },
  }),
);
