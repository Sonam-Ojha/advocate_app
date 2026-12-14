import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Save } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Notice, TextField, useToast } from '@/components/ui';
import { SUPPORTED_LOCALES } from '@/config/locales';
import { fieldErrors, formError } from '@/features/auth/formErrors';

import { ChoiceChips, QueryState, Section, practiceStyles as s } from '../components';
import { useClient, useSaveClient } from '../queries';
import { CLIENT_TYPES, type Client, type ClientInput, type ClientType } from '../types';
import { practiceRoutes } from '../routes';

type TextKey = Exclude<keyof ClientInput, 'type' | 'preferred_locale'>;
const blank = (value: string) => (value.trim() === '' ? null : value.trim());

/** Add (/advocate/clients/new) or edit (/advocate/clients/:uuid/edit) a client. */
export function ClientFormScreen({ mode }: { mode: 'create' | 'edit' }) {
  const { t } = useTranslation();
  const { uuid = '' } = useLocalSearchParams<{ uuid?: string }>();
  const query = useClient(mode === 'edit' ? uuid : '');
  const title = mode === 'edit' ? t('practice.clients.editTitle') : t('practice.clients.newTitle');

  if (mode === 'edit' && !query.data) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="form" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }
  return <ClientForm title={title} client={query.data?.client} />;
}

function ClientForm({ title, client }: { title: string; client?: Client }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const [type, setType] = useState<ClientType>(client?.type ?? 'individual');
  const [locale, setLocale] = useState(client?.preferred_locale ?? (i18n.language || 'en'));
  const [text, setText] = useState<Record<TextKey, string>>(() => ({
    name: client?.name ?? '',
    phone: client?.phone ?? '',
    alternate_phone: client?.alternate_phone ?? '',
    email: client?.email ?? '',
    address: client?.address ?? '',
    city: client?.city ?? '',
    state: client?.state ?? '',
    pincode: client?.pincode ?? '',
    internal_notes: client?.internal_notes ?? '',
  }));
  const save = useSaveClient(client?.uuid);
  const errors = fieldErrors(save.error);
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));

  const field = (key: TextKey) => ({
    value: text[key],
    onChangeText: (value: string) => setText((current) => ({ ...current, [key]: value })),
    error: errors[key],
  });

  const submit = () =>
    save.mutate(
      {
        type,
        name: text.name.trim(),
        phone: blank(text.phone),
        alternate_phone: blank(text.alternate_phone),
        email: blank(text.email),
        address: blank(text.address),
        city: blank(text.city),
        state: blank(text.state),
        pincode: blank(text.pincode),
        preferred_locale: locale,
        internal_notes: blank(text.internal_notes),
      },
      { onSuccess: (data) => { toast.show({ message: t('ux.toast.saved'), tone: 'success' }); router.replace(practiceRoutes.client(data.client.uuid)); } },
    );

  return (
    <Screen testID="client-form">
      <Stack.Screen options={{ title }} />
      <Text variant="small">{t('practice.clients.formDescription')}</Text>
      {message ? <Notice tone="danger" message={message} /> : null}

      <Section title={t('practice.clients.sectionIdentity')}>
        <TextField label={t('practice.clients.name')} autoComplete="off" {...field('name')} />
        <ChoiceChips
          label={t('practice.clients.type')}
          value={type}
          onChange={setType}
          options={CLIENT_TYPES.map((v) => ({ value: v, label: t(`practice.clientType.${v}`) }))}
        />
        <ChoiceChips
          label={t('practice.clients.language')}
          hint={t('practice.clients.languageHint')}
          value={locale}
          onChange={setLocale}
          options={SUPPORTED_LOCALES.map((l) => ({ value: l.code, label: l.nativeName }))}
        />
      </Section>

      <Section title={t('practice.clients.sectionContact')} description={t('practice.clients.contactHint')}>
        <TextField label={t('practice.clients.phone')} keyboardType="phone-pad" autoComplete="off" {...field('phone')} />
        <TextField label={t('practice.clients.alternatePhone')} keyboardType="phone-pad" autoComplete="off" {...field('alternate_phone')} />
        <TextField label={t('practice.clients.email')} keyboardType="email-address" autoCapitalize="none" autoComplete="off" {...field('email')} />
        <TextField label={t('practice.clients.address')} multiline {...field('address')} />
        <TextField label={t('practice.clients.city')} {...field('city')} />
        <TextField label={t('practice.clients.state')} {...field('state')} />
        <TextField label={t('practice.clients.pincode')} keyboardType="number-pad" maxLength={6} {...field('pincode')} />
      </Section>

      <Section title={t('practice.clients.internalNotes')} description={t('practice.clients.internalNotesHint')}>
        <TextField label={t('practice.clients.internalNotes')} multiline style={s.multiline} {...field('internal_notes')} />
      </Section>

      <Button
        title={client ? t('practice.saveChanges') : t('practice.clients.add')}
        icon={Save}
        block
        loading={save.isPending}
        onPress={submit}
        testID="submit-client"
      />
    </Screen>
  );
}
