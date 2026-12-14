import { Construction } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Card, EmptyState, ScreenHeader } from './ui';
import { Screen } from './Screen';

/** Reserved screen for a module that is planned but not built yet (no fake data). */
export function PlaceholderScreen({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <ScreenHeader title={t(titleKey)} />
      <Card>
        <EmptyState icon={Construction} title={t('dashboard.reservedTitle')} description={t('dashboard.placeholder')} />
      </Card>
    </Screen>
  );
}
