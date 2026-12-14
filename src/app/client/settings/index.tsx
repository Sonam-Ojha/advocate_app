import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AccountScreen } from '@/features/account/AccountScreen';

export default function ClientSettingsScreen() {
  const { t } = useTranslation();
  return (
    <>
      <Stack.Screen options={{ title: t('nav.more') }} />
      <AccountScreen />
    </>
  );
}
