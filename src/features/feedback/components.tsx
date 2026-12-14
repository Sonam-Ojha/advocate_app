import { useTranslation } from 'react-i18next';

import { Badge, type Tone } from '@/components/ui';

import type { FeedbackStatus } from './types';

const STATUS_TONE: Record<FeedbackStatus, Tone> = {
  new: 'neutral',
  under_review: 'primary',
  planned: 'accent',
  in_development: 'accent',
  completed: 'success',
  rejected: 'neutral',
};

export function FeedbackStatusBadge({ status }: { status: FeedbackStatus }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status]} label={t(`feedback.status.${status}`)} testID="feedback-status" />;
}
