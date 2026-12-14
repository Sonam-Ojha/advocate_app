import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Save } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Notice, TextField, useToast } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { QueryState, Section, practiceStyles as s } from '@/features/practice/components';

import { useChamber, useSaveChamber } from '../queries';
import { chamberRoutes } from '../routes';
import type { Chamber, ChamberInput } from '../types';

type Field = keyof ChamberInput;
const blank = (value: string) => (value.trim() === '' ? null : value.trim());

/** Create (/advocate/settings/chambers/new) or edit (/advocate/settings/chambers/:uuid/edit) a chamber. */
export function ChamberFormScreen({ mode }: { mode: 'create' | 'edit' }) {
  const { t } = useTranslation();
  const { uuid = '' } = useLocalSearchParams<{ uuid?: string }>();
  const query = useChamber(mode === 'edit' ? uuid : '');
  const title = mode === 'edit' ? t('chambers.form.editTitle') : t('chambers.form.newTitle');

  if (mode === 'edit' && !query.data) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="form" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }
  return <ChamberForm title={title} chamber={query.data?.chamber} />;
}

function ChamberForm({ title, chamber }: { title: string; chamber?: Chamber }) {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const save = useSaveChamber(chamber?.uuid);
  const [values, setValues] = useState<Record<Field, string>>({
    name: chamber?.name ?? '',
    description: chamber?.description ?? '',
    city: chamber?.city ?? '',
    court: chamber?.court ?? '',
    email: chamber?.email ?? '',
    phone: chamber?.phone ?? '',
  });
  const [localErrors, setLocalErrors] = useState<Partial<Record<Field, string>>>({});
  const errors: Partial<Record<string, string>> = { ...fieldErrors(save.error), ...localErrors };
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));

  const field = (key: Field) => ({
    value: values[key],
    onChangeText: (value: string) => setValues((current) => ({ ...current, [key]: value })),
    error: errors[key],
  });

  const submit = () => {
    const name = values.name.trim();
    const problems: Partial<Record<Field, string>> = {};
    if (name.length < 3) problems.name = t('chambers.form.nameRequired');
    setLocalErrors(problems);
    if (Object.keys(problems).length > 0) return;
    const input: ChamberInput = {
      name,
      description: blank(values.description),
      city: blank(values.city),
      court: blank(values.court),
      email: blank(values.email),
      phone: blank(values.phone),
    };
    save.mutate(input, { onSuccess: (data) => { toast.show({ message: t('ux.toast.saved'), tone: 'success' }); router.replace(chamberRoutes.chamber(data.chamber.uuid)); } });
  };

  return (
    <Screen testID="chamber-form">
      <Stack.Screen options={{ title }} />
      <Text variant="small">{chamber ? t('chambers.form.editDescription') : t('chambers.form.description')}</Text>
      {message ? <Notice tone="danger" message={message} /> : null}
      <Section title={t('chambers.form.sectionChamber')}>
        <TextField label={t('chambers.fields.name')} maxLength={150} placeholder={t('chambers.form.namePlaceholder')} {...field('name')} testID="chamber-name" />
        <TextField label={t('chambers.fields.description')} maxLength={1000} multiline style={s.multiline} {...field('description')} />
        <TextField label={t('chambers.fields.city')} maxLength={100} {...field('city')} />
        <TextField label={t('chambers.fields.court')} maxLength={150} placeholder={t('chambers.form.courtPlaceholder')} {...field('court')} />
      </Section>
      <Section title={t('chambers.form.sectionContact')} description={t('chambers.form.contactHint')}>
        <TextField label={t('chambers.fields.email')} keyboardType="email-address" autoCapitalize="none" {...field('email')} />
        <TextField label={t('chambers.fields.phone')} keyboardType="phone-pad" placeholder="+919876543210" hint={t('chambers.form.phoneHint')} {...field('phone')} />
      </Section>
      <Button
        title={chamber ? t('practice.saveChanges') : t('chambers.form.create')}
        icon={Save}
        block
        loading={save.isPending}
        onPress={submit}
        testID="submit-chamber"
      />
    </Screen>
  );
}
