/**
 * More → Support → New ticket (Phase 16): category, subject, message and up to `max_files` images or PDFs.
 * Three numbered cards (topic tiles, the details, attachments) and the send button below them.
 */
import { router, Stack } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, Notice, TextField, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { fieldErrors } from '@/features/auth/formErrors';
import type { PickedFile } from '@/features/documents/types';
import { practiceStyles as s } from '@/features/practice/components';
import { roleOf } from '@/features/shell/routes';
import { apiErrorText } from '@/lib/api/errorText';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { AttachmentPicker, TopicPicker } from '../components';
import { useCreateTicket, useSupportOptions } from '../queries';
import { supportRoutes } from '../routes';
import { DEFAULT_SUPPORT_OPTIONS, SUPPORT_ERRORS, type TicketCategory } from '../types';

export function SupportNewScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const { user } = useAuth();
  const role = roleOf(user);
  const options = useSupportOptions().data ?? DEFAULT_SUPPORT_OPTIONS;
  const create = useCreateTicket();
  const [category, setCategory] = useState<TicketCategory | ''>('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [tried, setTried] = useState(false);
  const errors = fieldErrors(create.error);
  const failure = create.error && !(Object.keys(errors).length > 0) ? apiErrorText(create.error, t, 'support', SUPPORT_ERRORS) : null;
  if (!role) return null;

  const valid = category !== '' && subject.trim().length >= 3 && message.trim().length >= 3;
  const submit = () => {
    setTried(true);
    if (!valid) return;
    create.mutate(
      { input: { category, subject: subject.trim(), message: message.trim() }, files },
      {
        onSuccess: (ticket) => {
          toast.show({ message: t('support.created'), tone: 'success' });
          router.replace(supportRoutes(role).ticket(ticket.uuid));
        },
      },
    );
  };

  return (
    <Screen testID="support-new-screen">
      <Stack.Screen options={{ title: t('support.newTitle') }} />
      <Card style={s.gap}>
        <StepTitle step={1} title={t('support.form.topicTitle')} />
        <TopicPicker
          label={t('support.category')}
          value={category}
          onChange={setCategory}
          options={options.categories}
          error={tried && category === '' ? t('support.categoryRequired') : errors.category}
          testID="ticket-category"
        />
      </Card>

      <Card style={s.gap}>
        <StepTitle step={2} title={t('support.form.detailsTitle')} />
        <TextField
          label={t('support.subject')}
          value={subject}
          onChangeText={setSubject}
          maxLength={150}
          error={tried && subject.trim().length < 3 ? t('support.subjectRequired') : errors.subject}
          testID="ticket-subject"
        />
        <TextField
          label={t('support.message')}
          value={message}
          onChangeText={setMessage}
          multiline
          maxLength={5000}
          hint={t('support.messageHint')}
          error={tried && message.trim().length < 3 ? t('support.messageRequired') : errors.message}
          style={s.multiline}
          testID="ticket-message"
        />
      </Card>

      <Card style={s.gap}>
        <StepTitle step={3} title={t('support.form.filesTitle')} />
        <AttachmentPicker files={files} onChange={setFiles} max={options.max_files} maxMb={options.max_upload_mb} testID="ticket-files" />
        {errors.files || errors['files.0'] ? <Notice tone="danger" message={errors.files ?? errors['files.0']} /> : null}
      </Card>

      {failure ? (
        <View accessibilityLiveRegion="assertive">
          <Notice tone="danger" message={failure} testID="ticket-error" />
        </View>
      ) : null}
      <Button title={t('support.send')} icon={Send} loading={create.isPending} onPress={submit} block testID="submit-ticket" />
    </Screen>
  );
}

/** A numbered card heading ("1  What do you need help with?"). */
function StepTitle({ step, title }: { step: number; title: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNumber}>
        <Text variant="caption" weight="bold" style={styles.stepNumberText}>
          {step}
        </Text>
      </View>
      <Text variant="heading" accessibilityRole="header" style={styles.stepTitle}>
        {title}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    step: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 2 },
    stepNumber: {
      width: 26,
      height: 26,
      borderRadius: tokens.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.color.primarySoft,
    },
    stepNumberText: { color: tokens.color.primary },
    stepTitle: { flex: 1, minWidth: 0 },
  }),
);
