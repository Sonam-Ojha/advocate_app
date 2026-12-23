import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Briefcase, CalendarDays, Landmark, ListChecks, NotebookPen, Plus, Save, ScrollText, Trash2, UserPlus, UserRound, Users, UsersRound, X, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, DateField, IconTile, Notice, TextField, useToast, type Tone } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { tokens } from '@/theme/tokens';

import { ChoiceChips, QueryState, practiceStyles as s } from '../components';
import { useDebouncedValue } from '../hooks';
import { useCase, useClient, useClients, useSaveCase } from '../queries';
import { CASE_CATEGORIES, CASE_PRIORITIES, CASE_STATUSES, CLIENT_SIDES, type CaseInput, type LegalCase } from '../types';
import { practiceRoutes } from '../routes';
import { themedStyles } from '@/theme/themedStyles';

type PickedClient = { uuid: string; name: string };
type TextKey =
  | 'title'
  | 'case_number'
  | 'cnr_number'
  | 'filing_year'
  | 'case_type'
  | 'court_name'
  | 'court_location'
  | 'judge_name'
  | 'petitioner'
  | 'respondent'
  | 'opposing_advocate'
  | 'filed_on'
  | 'next_hearing_date'
  | 'description';

const blank = (value: string) => (value.trim() === '' ? null : value.trim());

function initialText(record?: LegalCase): Record<TextKey, string> {
  return {
    title: record?.title ?? '',
    case_number: record?.case_number ?? '',
    cnr_number: record?.cnr_number ?? '',
    filing_year: record?.filing_year ? String(record.filing_year) : '',
    case_type: record?.case_type ?? '',
    court_name: record?.court_name ?? '',
    court_location: record?.court_location ?? '',
    judge_name: record?.judge_name ?? '',
    petitioner: record?.petitioner ?? '',
    respondent: record?.respondent ?? '',
    opposing_advocate: record?.opposing_advocate ?? '',
    filed_on: record?.filed_on ?? '',
    next_hearing_date: record?.next_hearing_date ?? '',
    description: record?.description ?? '',
  };
}

/** Create (/advocate/cases/new[?client=uuid]) or edit (/advocate/cases/:uuid/edit) a case. */
export function CaseFormScreen({ mode }: { mode: 'create' | 'edit' }) {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ uuid?: string; client?: string }>();
  const existing = useCase(mode === 'edit' ? (params.uuid ?? '') : '');
  const preselected = mode === 'create' ? (params.client ?? '') : '';
  const client = useClient(preselected);
  const title = mode === 'edit' ? t('practice.cases.editTitle') : t('practice.cases.newTitle');

  if (mode === 'edit' && !existing.data) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <QueryState isPending={existing.isPending} isError={existing.isError} error={existing.error} retrying={existing.isFetching} skeleton="form" onRetry={() => void existing.refetch()} />
      </Screen>
    );
  }
  if (preselected && client.isPending) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <QueryState isPending isError={false} onRetry={() => undefined} />
      </Screen>
    );
  }
  const start = client.data && !client.data.client.archived ? [{ uuid: client.data.client.uuid, name: client.data.client.name }] : [];
  return <CaseForm title={title} record={existing.data?.case} initialClients={start} />;
}

function CaseForm({ title, record, initialClients }: { title: string; record?: LegalCase; initialClients: PickedClient[] }) {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const [text, setText] = useState(() => initialText(record));
  const [category, setCategory] = useState<CaseInput['category']>(record?.category ?? 'civil');
  const [status, setStatus] = useState<CaseInput['status']>(record?.status ?? 'active');
  const [priority, setPriority] = useState<CaseInput['priority']>(record?.priority ?? 'normal');
  const [clientSide, setClientSide] = useState<'' | NonNullable<CaseInput['client_side']>>(record?.client_side ?? '');
  const [clients, setClients] = useState<PickedClient[]>(() => record?.clients?.map((c) => ({ uuid: c.uuid, name: c.name })) ?? initialClients);
  const [acts, setActs] = useState(() => record?.acts?.map((a) => ({ act: a.act, sections: a.sections ?? '' })) ?? []);
  const save = useSaveCase(record?.uuid);
  const errors = fieldErrors(save.error);
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));
  const clientError = errors.client_ids ?? Object.entries(errors).find(([key]) => key.startsWith('client_ids.'))?.[1];

  const field = (key: TextKey) => ({
    value: text[key],
    onChangeText: (value: string) => setText((current) => ({ ...current, [key]: value })),
    error: errors[key],
  });

  const dateField = (key: 'filed_on' | 'next_hearing_date') => ({
    value: text[key],
    onChange: (value: string) => setText((current) => ({ ...current, [key]: value })),
    error: errors[key],
  });

  const submit = () => {
    const input: CaseInput = {
      title: text.title.trim(),
      case_number: blank(text.case_number),
      cnr_number: blank(text.cnr_number),
      filing_year: text.filing_year.trim() ? Number(text.filing_year) : null,
      category,
      case_type: blank(text.case_type),
      court_name: blank(text.court_name),
      court_location: blank(text.court_location),
      judge_name: blank(text.judge_name),
      petitioner: blank(text.petitioner),
      respondent: blank(text.respondent),
      opposing_advocate: blank(text.opposing_advocate),
      client_side: clientSide || null,
      status,
      priority,
      filed_on: blank(text.filed_on),
      next_hearing_date: blank(text.next_hearing_date),
      description: blank(text.description),
      client_ids: clients.map((c) => c.uuid),
      acts: acts.filter((a) => a.act.trim() !== '').map((a) => ({ act: a.act.trim(), sections: blank(a.sections) })),
    };
    save.mutate(input, { onSuccess: (data) => { toast.show({ message: t('ux.toast.saved'), tone: 'success' }); router.replace(practiceRoutes.case(data.case.uuid)); } });
  };

  return (
    <Screen testID="case-form">
      <Stack.Screen options={{ title }} />
      {message ? <Notice tone="danger" message={message} /> : null}

      <FormCard icon={Briefcase} title={t('practice.cases.sectionCase')}>
        <TextField label={t('practice.cases.caseTitle')} placeholder={t('practice.cases.form.titlePlaceholder')} {...field('title')} />
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField label={t('practice.cases.caseNumber')} placeholder={t('practice.cases.form.numberPlaceholder')} {...field('case_number')} />
          </View>
          <View style={styles.half}>
            <TextField label={t('practice.cases.filingYear')} placeholder={t('practice.cases.form.yearPlaceholder')} keyboardType="number-pad" maxLength={4} {...field('filing_year')} />
          </View>
        </View>
        <TextField label={t('practice.cases.cnr')} placeholder={t('practice.cases.form.cnrPlaceholder')} autoCapitalize="characters" maxLength={20} {...field('cnr_number')} />
        <TextField label={t('practice.cases.caseType')} placeholder={t('practice.cases.form.typePlaceholder')} {...field('case_type')} />
      </FormCard>

      <FormCard icon={ListChecks} tone="accent" title={t('practice.cases.form.sectionStatus')}>
        <ChoiceChips
          label={t('practice.cases.category')}
          value={category}
          onChange={setCategory}
          error={errors.category}
          scrollable
          options={CASE_CATEGORIES.map((v) => ({ value: v, label: t(`practice.category.${v}`) }))}
        />
        <ChoiceChips label={t('practice.cases.status')} value={status} onChange={setStatus} scrollable options={CASE_STATUSES.map((v) => ({ value: v, label: t(`practice.status.${v}`) }))} />
        <ChoiceChips label={t('practice.cases.priority')} value={priority} onChange={setPriority} scrollable options={CASE_PRIORITIES.map((v) => ({ value: v, label: t(`practice.priority.${v}`) }))} />
      </FormCard>

      <FormCard icon={Users} tone="success" title={t('practice.cases.sectionClients')}>
        <ClientPicker value={clients} onChange={setClients} error={clientError} />
      </FormCard>

      <FormCard icon={CalendarDays} tone="warning" title={t('practice.cases.form.sectionDates')}>
        <View style={styles.pair}>
          <View style={styles.half}>
            <DateField label={t('practice.cases.filedOn')} {...dateField('filed_on')} optional testID="filed-on" />
          </View>
          <View style={styles.half}>
            <DateField label={t('practice.cases.nextHearing')} {...dateField('next_hearing_date')} optional testID="next-hearing-date" />
          </View>
        </View>
        {/* Changing the date moves (or cancels) a scheduled hearing: worth saying when editing. */}
        {record ? (
          <Text variant="caption" testID="next-hearing-hint">
            {t('practice.cases.nextHearingHint')}
          </Text>
        ) : null}
      </FormCard>

      <FormCard icon={Landmark} tone="warning" title={t('practice.cases.sectionCourt')}>
        <TextField label={t('practice.cases.court')} placeholder={t('practice.cases.form.courtPlaceholder')} {...field('court_name')} />
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField label={t('practice.cases.courtLocation')} {...field('court_location')} />
          </View>
          <View style={styles.half}>
            <TextField label={t('practice.cases.judge')} {...field('judge_name')} />
          </View>
        </View>
      </FormCard>

      <FormCard icon={UsersRound} tone="accent" title={t('practice.cases.sectionParties')}>
        <ChoiceChips<'' | NonNullable<CaseInput['client_side']>>
          label={t('practice.cases.clientSide')}
          value={clientSide}
          onChange={setClientSide}
          scrollable
          options={[{ value: '', label: t('practice.cases.clientSideUnset') }, ...CLIENT_SIDES.map((v) => ({ value: v, label: t(`practice.clientSide.${v}`) }))]}
        />
        <TextField label={t('practice.cases.petitioner')} multiline {...field('petitioner')} />
        <TextField label={t('practice.cases.respondent')} multiline {...field('respondent')} />
        <TextField label={t('practice.cases.opposingAdvocate')} {...field('opposing_advocate')} />
      </FormCard>

      <FormCard icon={ScrollText} tone="success" title={t('practice.cases.sectionActs')}>
        {acts.map((act, index) => (
          <View key={index} style={styles.act} testID={`case-act-${index}`}>
            <View style={styles.actFields}>
              <TextField
                label={t('practice.cases.act')}
                placeholder={t('practice.cases.actPlaceholder')}
                value={act.act}
                error={errors[`acts.${index}.act`]}
                onChangeText={(value) => setActs((list) => list.map((a, i) => (i === index ? { ...a, act: value } : a)))}
              />
              <TextField
                label={t('practice.cases.sections')}
                placeholder={t('practice.cases.sectionsPlaceholder')}
                value={act.sections}
                error={errors[`acts.${index}.sections`]}
                onChangeText={(value) => setActs((list) => list.map((a, i) => (i === index ? { ...a, sections: value } : a)))}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('practice.cases.removeAct', { number: index + 1 })}
              hitSlop={tokens.space.xs}
              onPress={() => setActs((list) => list.filter((_, i) => i !== index))}
              style={({ pressed }) => [styles.remove, pressed && styles.removePressed]}
            >
              <Trash2 size={18} color={tokens.color.danger} />
            </Pressable>
          </View>
        ))}
        <Button title={t('practice.cases.addAct')} variant="secondary" size="sm" icon={Plus} onPress={() => setActs((list) => [...list, { act: '', sections: '' }])} />
      </FormCard>

      <FormCard icon={NotebookPen} tone="accent" title={t('practice.cases.descriptionLabel')}>
        <TextField
          label={t('practice.cases.descriptionLabel')}
          hideLabel
          placeholder={t('practice.cases.form.descriptionPlaceholder')}
          multiline
          style={s.multiline}
          {...field('description')}
        />
      </FormCard>

      <Button
        title={record ? t('practice.saveChanges') : t('practice.cases.create')}
        icon={Save}
        block
        loading={save.isPending}
        onPress={submit}
        testID="submit-case"
      />
    </Screen>
  );
}

/** A form card with an icon and a title (redesign 2026-12-23: no descriptions). */
function FormCard({ icon, tone = 'primary', title, children }: { icon: LucideIcon; tone?: Tone; title: string; children: ReactNode }) {
  return (
    <Card padding="lg">
      <View style={styles.cardHead}>
        <IconTile icon={icon} tone={tone} size="sm" />
        <Text variant="heading" accessibilityRole="header" style={styles.cardTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {children}
    </Card>
  );
}

/** Search the practice's active clients and add one or more to the case. */
function ClientPicker({ value, onChange, error }: { value: PickedClient[]; onChange: (next: PickedClient[]) => void; error?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search, 250);
  const results = useClients({ q, state: 'active', sort: 'name', per_page: 8 });
  const chosen = new Set(value.map((c) => c.uuid));
  const options = (results.data?.items ?? []).filter((c) => !chosen.has(c.uuid));

  return (
    <View style={s.gap}>
      {value.length > 0 ? (
        <View style={s.wrapRow} accessibilityLabel={t('practice.cases.selectedClients')} testID="selected-clients">
          {value.map((client) => (
            <View key={client.uuid} style={styles.chip}>
              <Text variant="label" tone="primary">
                {client.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('practice.cases.removeClient', { name: client.name })}
                hitSlop={tokens.space.sm}
                onPress={() => onChange(value.filter((c) => c.uuid !== client.uuid))}
              >
                <X size={16} color={tokens.color.primary} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <TextField
        label={t('practice.cases.findClient')}
        hideLabel
        placeholder={t('practice.clients.searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        error={error}
        autoCorrect={false}
      />
      {options.length === 0 && q.trim() === '' && !results.isFetching ? null : (
        <View style={styles.results} accessibilityLabel={t('practice.cases.clientResults')} testID="client-results">
          {options.length === 0 ? (
            <Text variant="small" style={styles.result}>
              {results.isFetching ? t('practice.loading') : t('practice.cases.noClientResults')}
            </Text>
          ) : (
            options.map((client, index) => (
              <Pressable
                key={client.uuid}
                accessibilityRole="button"
                accessibilityLabel={`${t('practice.cases.addClient')} ${client.name}`}
                onPress={() => onChange([...value, { uuid: client.uuid, name: client.name }])}
                style={({ pressed }) => [styles.result, index > 0 && styles.divider, pressed && styles.pressed]}
              >
                <IconTile icon={UserRound} tone="primary" size="sm" />
                <View style={s.flex}>
                  <Text weight="medium">{client.name}</Text>
                  {client.phone || client.email ? <Text variant="caption">{client.phone ?? client.email}</Text> : null}
                </View>
                <Plus size={18} color={tokens.color.primary} />
              </Pressable>
            ))
          )}
        </View>
      )}
      <Button title={t('practice.cases.createClientFirst')} variant="ghost" size="sm" icon={UserPlus} onPress={() => router.push(practiceRoutes.newClient)} />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 2 },
  cardTitle: { flex: 1 },
  // Two short fields side by side; they wrap on very narrow screens.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm + 4 },
  half: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
  act: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space.sm,
    padding: tokens.space.sm + 4,
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.color.surfaceMuted,
  },
  actFields: { flex: 1, minWidth: 0, gap: tokens.space.sm },
  remove: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  removePressed: { backgroundColor: tokens.color.dangerSoft },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.xs + 2,
    paddingLeft: tokens.space.sm + 4,
    paddingRight: tokens.space.sm,
    paddingVertical: tokens.space.xs + 2,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.color.primarySoft,
  },
  results: { borderWidth: 1, borderColor: tokens.color.border, borderRadius: tokens.radius.control, overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingHorizontal: tokens.space.sm + 4, paddingVertical: tokens.space.sm + 2 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  pressed: { backgroundColor: tokens.color.primarySoft },
}));
