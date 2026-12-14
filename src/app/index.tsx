import { Redirect } from 'expo-router';
import { LogOut, MonitorSmartphone } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, EmptyState } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { BrandMark } from '@/features/branding/BrandMark';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

/** Entry point: send each user to the area for their role. */
export default function Index() {
  const { t } = useTranslation();
  const { status, hasRole, signOut } = useAuth();

  if (status === 'loading') return <Launch />;
  if (status === 'authenticated' && hasRole('advocate')) return <Redirect href="/advocate" />;
  if (status === 'authenticated' && hasRole('client')) return <Redirect href="/client" />;
  if (status === 'authenticated') {
    // Not an app role (the API never issues Super Admin tokens; kept as a safety net).
    return (
      <Screen>
        <Card>
          <EmptyState
            icon={MonitorSmartphone}
            title={t('auth.webOnlyTitle')}
            description={t('auth.webOnlyBody')}
            action={<Button variant="secondary" icon={LogOut} title={t('account.signOut')} onPress={() => void signOut()} />}
          />
        </Card>
      </Screen>
    );
  }
  return <Redirect href="/welcome" />;
}

/** First start while the saved session is restored: the brand and one small indicator (the only full-screen spinner). */
function Launch() {
  const { t } = useTranslation();
  return (
    <View style={styles.launch} accessibilityRole="progressbar" accessibilityLabel={t('mobile.starting')} testID="launch-screen">
      <BrandMark size="lg" showName />
      <ActivityIndicator color={tokens.color.primary} />
      <Text variant="small">{t('mobile.starting')}</Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    launch: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: tokens.space.md, padding: tokens.space.lg, backgroundColor: tokens.color.background },
  }),
);
