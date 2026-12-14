/**
 * Why a feature is not available to this person (Phase 16, auth/me `features`): switched off on the platform, restricted for
 * the account, or waiting for enrolment verification (with the way to the verification screen for advocates).
 */
import { Link } from 'expo-router';
import { ChevronRight, ShieldCheck } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Notice } from '@/components/ui';
import type { FeatureReason } from '@/features/auth/featureAccess';
import { practiceStyles as s } from '@/features/practice/components';
import { usePublicConfig } from '@/features/system/queries';
import { verificationRoutes } from '@/features/verification/routes';

export function FeatureNotice({ reason, advocate, testID, feature }: { reason: FeatureReason | null; advocate: boolean; testID?: string; feature?: string }) {
  const { t, i18n } = useTranslation();
  const key = reason ?? 'disabled';
  // Phase 18 (D8): the console's "coming soon" label of a switched-off feature.
  const labels = usePublicConfig().data?.feature_labels;
  const language = i18n.language.startsWith('hi') ? 'hi' : 'en';
  const comingSoon = feature && key !== 'verification_required' ? (labels?.[language]?.[feature] ?? labels?.en?.[feature] ?? null) : null;
  return (
    <View style={s.gap}>
      <Notice tone={key === 'verification_required' ? 'warning' : 'info'} message={t(`featureAccess.reasons.${key}`)} testID={testID} />
      {comingSoon ? <Notice tone="info" message={t('featureAccess.comingSoon', { label: comingSoon })} testID={testID ? `${testID}-coming-soon` : undefined} /> : null}
      {key === 'verification_required' && advocate ? (
        <Link href={verificationRoutes.home} asChild>
          <Button title={t('featureAccess.verify')} variant="secondary" size="sm" icon={ShieldCheck} iconRight={ChevronRight} testID={testID ? `${testID}-verify` : undefined} />
        </Link>
      ) : null}
    </View>
  );
}
