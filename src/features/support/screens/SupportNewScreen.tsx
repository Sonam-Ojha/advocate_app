/** More → Support → New ticket (Phase 16): category, subject, message and up to `max_files` images or PDFs. */
import { router, Stack } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Button, Card, Notice, TextField, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { fieldErrors } from '@/features/auth/formErrors';
import type { PickedFile } from '@/features/documents/types';
import { ChoiceChips, practiceStyles as s } from '@/features/practice/components';
import { roleOf } from '@/features/shell/routes';
import { apiErrorText } from '@/lib/api/errorText';

import { AttachmentPicker } from '../components';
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
        <ChoiceChips<TicketCategory | ''>
          label={t('support.category')}
          value={category}
          onChange={setCategory}
          options={options.categories.map((value) => ({ value, label: t(`support.categories.${value}`) }))}
          error={tried && category === '' ? t('support.categoryRequired') : errors.category}
          testID="ticket-category"
        />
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
        <AttachmentPicker files={files} onChange={setFiles} max={options.max_files} maxMb={options.max_upload_mb} testID="ticket-files" />
        {errors.files || errors['files.0'] ? <Notice tone="danger" message={errors.files ?? errors['files.0']} /> : null}
        {failure ? (
          <View accessibilityLiveRegion="assertive">
            <Notice tone="danger" message={failure} testID="ticket-error" />
          </View>
        ) : null}
        <Button title={t('support.send')} icon={Send} loading={create.isPending} onPress={submit} block testID="submit-ticket" />
      </Card>
    </Screen>
  );
}
