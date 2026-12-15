import { Link } from 'expo-router';
import { LogIn, Scale, ShieldCheck, UserPlus } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card } from '@/components/ui';
import { AuthScreen } from '@/features/auth/AuthForm';
import { BrandMark } from '@/features/branding/BrandMark';
import { useBranding } from '@/features/branding/context';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

/**
 * First screen when signed out: the brand on the violet hero, then sign in / create an account.
 * The language picker lives inside the app (Display settings, profile drawer, account), not here.
 */
export default function WelcomeScreen() {
  const { t } = useTranslation();
  const { appName } = useBranding();
  const { height } = useWindowDimensions();

  return (
    <AuthScreen
      testID="welcome-screen"
      heroStyle={{ minHeight: Math.min(Math.max(height * 0.5, 320), 520) }}
      hero={
        <View style={styles.hero}>
          <View style={styles.watermark} accessible={false} importantForAccessibility="no-hide-descendants">
            <Scale size={220} color={tokens.palette.surface} strokeWidth={1} />
          </View>
          <BrandMark size="xl" onBrand />
          <Text variant="display" weight="bold" style={styles.appName} accessibilityRole="header">
            {appName}
          </Text>
          <Text variant="body" style={styles.tagline}>
            {t('app.tagline')}
          </Text>
        </View>
      }
    >
      <Card padding="lg" style={styles.card}>
        <View style={styles.heading}>
          <Text variant="title">{t('mobile.getStarted')}</Text>
          <Text variant="small">{t('mobile.getStartedBody')}</Text>
        </View>
        <Link href="/sign-in" asChild>
          <Button title={t('auth.signInTitle')} icon={LogIn} block testID="welcome-sign-in" style={styles.button} />
        </Link>
        <Link href="/register" asChild>
          <Button title={t('auth.createAccount')} icon={UserPlus} variant="secondary" block testID="welcome-register" style={styles.button} />
        </Link>
        <View style={styles.secure}>
          <ShieldCheck size={16} color={tokens.color.success} />
          <Text variant="caption">{t('mobile.secureNote')}</Text>
        </View>
      </Card>
    </AuthScreen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: { alignItems: 'center', justifyContent: 'center', gap: tokens.space.sm + 4, paddingTop: tokens.space.lg },
    watermark: { position: 'absolute', right: -90, top: -30, opacity: 0.1 },
    appName: { color: tokens.palette.surface, textAlign: 'center', marginTop: tokens.space.sm, fontSize: 32, lineHeight: 40, letterSpacing: -0.5 },
    tagline: { color: tokens.palette.lavender, textAlign: 'center', paddingHorizontal: tokens.space.lg },
    card: { gap: tokens.space.md, borderRadius: 24, boxShadow: `0px 18px 40px ${tokens.palette.primary}24` },
    heading: { gap: tokens.space.xs, marginBottom: tokens.space.xs },
    button: { minHeight: 52 },
    secure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: tokens.space.xs + 2, paddingTop: tokens.space.xs },
  }),
);
