import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AccountScreen } from '@/features/account/AccountScreen';

export default function AdvocateSettingsScreen() {
  const { t } = useTranslation();
  return (
    <>
      <Stack.Screen options={{ title: t('nav.more') }} />
      <AccountScreen />
    </>
  );
}
