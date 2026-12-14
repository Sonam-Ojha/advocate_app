/** More → Feedback → New (Phase 16): report a problem or suggest a feature or improvement. */
import { router, Stack } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, Notice, TextField, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { fieldErrors } from '@/features/auth/formErrors';
import { ChoiceChips, practiceStyles as s } from '@/features/practice/components';
import { roleOf } from '@/features/shell/routes';
import { apiErrorText } from '@/lib/api/errorText';

import { useSendFeedback } from '../queries';
import { feedbackRoutes } from '../routes';
import { FEEDBACK_CATEGORIES, FEEDBACK_TYPES, type FeedbackCategory, type FeedbackType } from '../types';

export function FeedbackFormScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const { user } = useAuth();
  const role = roleOf(user);
  const send = useSendFeedback();
  const [type, setType] = useState<FeedbackType>('feature_request');
  const [category, setCategory] = useState<FeedbackCategory>('general');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tried, setTried] = useState(false);
  const errors = fieldErrors(send.error);
  const failure = send.error && Object.keys(errors).length === 0 ? apiErrorText(send.error, t, 'feedback', []) : null;
  if (!role) return null;

  const submit = () => {
    setTried(true);
    if (title.trim().length < 3 || description.trim().length < 3) return;
    send.mutate(
      { type, category, title: title.trim(), description: description.trim() },
      {
        onSuccess: (item) => {
          toast.show({ message: t('feedback.sent'), tone: 'success' });
          router.replace(feedbackRoutes(role).item(item.uuid));
        },
      },
    );
  };

  return (
    <Screen testID="feedback-form-screen">
      <Stack.Screen options={{ title: t('feedback.newTitle') }} />
      <Card style={s.gap}>
        <ChoiceChips<FeedbackType>
          label={t('feedback.type')}
          value={type}
          onChange={setType}
          options={FEEDBACK_TYPES.map((value) => ({ value, label: t(`feedback.types.${value}`) }))}
          error={errors.type}
          testID="feedback-type"
        />
        <ChoiceChips<FeedbackCategory>
          label={t('feedback.category')}
          value={category}
          onChange={setCategory}
          options={FEEDBACK_CATEGORIES.map((value) => ({ value, label: t(`feedback.categories.${value}`) }))}
          error={errors.category}
          testID="feedback-category"
        />
        <TextField
          label={t('feedback.titleLabel')}
          value={title}
          onChangeText={setTitle}
          maxLength={150}
          error={tried && title.trim().length < 3 ? t('feedback.titleRequired') : errors.title}
          testID="feedback-title"
        />
        <TextField
          label={t('feedback.descriptionLabel')}
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={5000}
          hint={t('feedback.descriptionHint')}
          error={tried && description.trim().length < 3 ? t('feedback.descriptionRequired') : errors.description}
          style={s.multiline}
          testID="feedback-description"
        />
        <Text variant="caption">{t('feedback.privacy')}</Text>
        {failure ? (
          <View accessibilityLiveRegion="assertive">
            <Notice tone="danger" message={failure} testID="feedback-error" />
          </View>
        ) : null}
        <Button title={t('feedback.send')} icon={Send} loading={send.isPending} onPress={submit} block testID="submit-feedback" />
      </Card>
    </Screen>
  );
}
