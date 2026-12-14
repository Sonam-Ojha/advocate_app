import { Link } from 'expo-router';
import { ArrowLeft, SearchX } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Button, Card, EmptyState } from '@/components/ui';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  return (
    <Screen>
      <Card>
        <EmptyState
          icon={SearchX}
          title={t('errors.notFoundTitle')}
          description={t('errors.notFoundBody')}
          action={
            <Link href="/" asChild>
              <Button title={t('auth.backHome')} variant="secondary" icon={ArrowLeft} />
            </Link>
          }
        />
      </Card>
    </Screen>
  );
}
