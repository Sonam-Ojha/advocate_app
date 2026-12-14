import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Send, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Notice, TextField, useToast } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { useDocuments } from '@/features/documents/queries';
import type { PickedFile } from '@/features/documents/types';
import { PickedFiles } from '@/features/finance/components';
import { ChoiceChips, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { useDebouncedValue } from '@/features/practice/hooks';
import { CaseSelect, CheckRow, type PickedCase, type PickedRef } from '@/features/practice/pickers';
import { useCase } from '@/features/practice/queries';
import { CASE_CATEGORIES, type CaseCategory } from '@/features/practice/types';

import { AdvocateSummary } from '../components';
import { useAdvocate, useAdvocateSearch, useConnections, useSendReferral } from '../queries';
import { networkRoutes } from '../routes';
import type { AdvocateCard, ReferralInput } from '../types';

/** Documents per referral, copies and uploads together (NETWORK_REFERRAL_MAX_FILES; the server checks again). */
const MAX_FILES = 10;
const blank = (value: string) => (value.trim() === '' ? null : value.trim());
const isCategory = (value: string | undefined): value is CaseCategory => CASE_CATEGORIES.includes(value as CaseCategory);

interface Prefill {
  case: PickedRef | null;
  title: string;
  court: string;
  case_reference: string;
  case_type: CaseCategory | '';
}

const EMPTY: Prefill = { case: null, title: '', court: '', case_reference: '', case_type: '' };

/**
 * Advocate network → Refer a case (`…/referrals/new?advocate=&case=`): what the other advocate
 * needs to decide, the documents to share, and the client's consent, without which nothing is sent.
 */
export function ReferralFormScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ advocate?: string; case?: string }>();
  const caseUuid = params.case ?? '';
  const linked = useCase(caseUuid);
  const title = t('referrals.form.title');

  if (caseUuid && linked.isPending) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <QueryState isPending isError={false} onRetry={() => undefined} />
      </Screen>
    );
  }
  const record = caseUuid && linked.data && !linked.data.case.archived ? linked.data.case : null;
  const prefill: Prefill = record
    ? { case: { uuid: record.uuid, label: record.title }, title: record.title, court: record.court_name ?? '', case_reference: record.case_number ?? '', case_type: record.category }
    : EMPTY;
  return <ReferralForm title={title} initialAdvocate={params.advocate ?? ''} prefill={prefill} />;
}

function ReferralForm({ title, initialAdvocate, prefill }: { title: string; initialAdvocate: string; prefill: Prefill }) {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const [advocate, setAdvocate] = useState(initialAdvocate);
  const [linkedCase, setLinkedCase] = useState<PickedRef | null>(prefill.case);
  const [caseTitle, setCaseTitle] = useState(prefill.title);
  const [caseType, setCaseType] = useState<CaseCategory | ''>(prefill.case_type);
  const [reference, setReference] = useState(prefill.case_reference);
  const [court, setCourt] = useState(prefill.court);
  const [description, setDescription] = useState('');
  const [documents, setDocuments] = useState<string[]>([]);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [consent, setConsent] = useState(false);
  const [consentNote, setConsentNote] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const send = useSendReferral();
  // A second press before the first answer arrives must not send the referral again.
  const sending = useRef(false);
  const errors = { ...fieldErrors(send.error), ...local };
  const message = formError(send.error, t('practice.saveError'), t('auth.networkError'));

  const caseDocuments = useDocuments({ case: linkedCase?.uuid ?? '', state: 'active', sort: 'title', per_page: 50 }, Boolean(linkedCase));
  // A restricted document is never offered: the server refuses to copy one.
  const shareable = linkedCase ? (caseDocuments.data?.items ?? []).filter((document) => document.access_level !== 'restricted') : [];
  const hidden = linkedCase ? (caseDocuments.data?.items.length ?? 0) - shareable.length : 0;

  const chooseCase = (next: PickedCase | null) => {
    setLinkedCase(next);
    setDocuments([]);
    if (!next) return;
    // Fill what is still empty from the case; what the advocate already typed stays.
    setCaseTitle((current) => current || next.label);
    setReference((current) => current || (next.case_number ?? ''));
    setCourt((current) => current || (next.court_name ?? ''));
    if (isCategory(next.category)) setCaseType(next.category);
  };

  const toggleDocument = (uuid: string, checked: boolean) =>
    setDocuments((current) => (checked ? [...current.filter((item) => item !== uuid), uuid] : current.filter((item) => item !== uuid)));

  const submit = () => {
    if (sending.current || send.isPending) return;
    const found: Record<string, string> = {};
    if (!advocate) found.advocate = t('referrals.form.errors.advocate');
    if (caseTitle.trim().length < 3) found.title = t('referrals.form.errors.title');
    if (!caseType) found.case_type = t('referrals.form.errors.caseType');
    if (description.trim().length < 10) found.description = t('referrals.form.errors.description');
    if (documents.length + files.length > MAX_FILES) found.files = t('referrals.form.errors.tooManyFiles', { count: MAX_FILES });
    if (!consent) found.consent_confirmed = t('referrals.form.errors.consent');
    setLocal(found);
    if (Object.keys(found).length > 0 || !caseType || !consent) return;

    const input: ReferralInput = {
      advocate,
      title: caseTitle.trim(),
      case_type: caseType,
      description: description.trim(),
      case_reference: blank(reference),
      court: blank(court),
      consent_confirmed: true,
      consent_note: blank(consentNote),
      case: linkedCase?.uuid ?? null,
      documents: linkedCase ? documents : [],
    };
    sending.current = true;
    send.mutate(
      { input, files },
      {
        onSuccess: (referral) => { toast.show({ message: t('ux.toast.sent'), tone: 'success' }); router.replace(networkRoutes.referral(referral.uuid)); },
        onSettled: () => {
          sending.current = false;
        },
      },
    );
  };

  return (
    <Screen testID="referral-form">
      <Stack.Screen options={{ title }} />
      <Text variant="small">{t('referrals.form.description')}</Text>

      <Section title={t('referrals.form.sectionAdvocate')} testID="recipient-section">
        <Recipient value={advocate} onChange={setAdvocate} error={errors.advocate} />
      </Section>

      <Section title={t('referrals.form.sectionCase')} description={t('referrals.form.caseHint')}>
        <CaseSelect label={t('referrals.form.linkCase')} value={linkedCase} onChange={chooseCase} error={errors.case} testID="referral-case" />
        <TextField label={t('referrals.fields.title')} hint={t('referrals.form.titleHint')} value={caseTitle} onChangeText={setCaseTitle} error={errors.title} maxLength={200} testID="referral-title" />
        <ChoiceChips<CaseCategory | ''>
          label={t('referrals.fields.caseType')}
          value={caseType}
          onChange={setCaseType}
          error={errors.case_type}
          options={CASE_CATEGORIES.map((value) => ({ value, label: t(`practice.category.${value}`) }))}
          testID="referral-case-type"
        />
        <TextField label={t('referrals.fields.caseReferenceOptional')} value={reference} onChangeText={setReference} error={errors.case_reference} maxLength={120} autoCorrect={false} />
        <TextField label={t('referrals.fields.courtOptional')} value={court} onChangeText={setCourt} error={errors.court} maxLength={200} />
        <TextField
          label={t('referrals.fields.description')}
          hint={t('referrals.form.descriptionHint')}
          value={description}
          onChangeText={setDescription}
          error={errors.description}
          multiline
          style={s.multiline}
          maxLength={5000}
          testID="referral-description"
        />
      </Section>

      <Section title={t('referrals.form.sectionDocuments')} description={t('referrals.form.documentsHint', { count: MAX_FILES })} testID="referral-documents">
        {errors.documents ? <Notice tone="danger" message={errors.documents} /> : null}
        {linkedCase ? (
          <View testID="case-documents">
            <Text variant="label" weight="medium">
              {t('referrals.form.caseDocuments')}
            </Text>
            {caseDocuments.isPending ? <Text variant="small">{t('practice.loading')}</Text> : null}
            {caseDocuments.isError ? <Text variant="small">{t('practice.loadError')}</Text> : null}
            {caseDocuments.data && shareable.length === 0 ? <Text variant="small">{t('referrals.form.noCaseDocuments')}</Text> : null}
            {shareable.map((document) => (
              <CheckRow
                key={document.uuid}
                label={document.title}
                checked={documents.includes(document.uuid)}
                onChange={(checked) => toggleDocument(document.uuid, checked)}
                disabled={!documents.includes(document.uuid) && documents.length + files.length >= MAX_FILES}
                testID={`case-document-${document.uuid}`}
              />
            ))}
            {hidden > 0 ? <Text variant="caption">{t('referrals.form.restrictedNote', { count: hidden })}</Text> : null}
          </View>
        ) : (
          <Text variant="small">{t('referrals.form.linkCaseForDocuments')}</Text>
        )}
        <PickedFiles
          label={t('referrals.form.uploads')}
          hint={t('referrals.form.uploadsHint')}
          files={files}
          onChange={setFiles}
          max={Math.max(0, MAX_FILES - documents.length)}
          errors={errors}
          testID="referral-uploads"
        />
      </Section>

      <Section title={t('referrals.consent.title')} description={t('referrals.form.consentHint')} testID="consent-section">
        <CheckRow label={t('referrals.form.consent')} checked={consent} onChange={setConsent} testID="consent-confirmed" />
        {errors.consent_confirmed ? <Notice tone="danger" message={errors.consent_confirmed} testID="consent-error" /> : null}
        <TextField
          label={t('referrals.form.consentNote')}
          hint={t('referrals.form.consentNoteHint')}
          value={consentNote}
          onChangeText={setConsentNote}
          error={errors.consent_note}
          maxLength={300}
        />
      </Section>

      {message ? <Notice tone="danger" message={message} testID="referral-form-error" /> : null}
      {consent ? null : <Text variant="small">{t('referrals.form.consentRequired')}</Text>}
      <Button title={t('referrals.form.send')} icon={Send} block loading={send.isPending} disabled={!consent || send.isPending} onPress={submit} testID="send-referral" />
    </Screen>
  );
}

/** The advocate who receives the referral: one of the advocate's connections, or anyone listed in the directory. */
function Recipient({ value, onChange, error }: { value: string; onChange: (uuid: string) => void; error?: string }) {
  const { t } = useTranslation();
  const chosen = useAdvocate(value);
  const connections = useConnections('connections', 1, value === '');
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim());
  const results = useAdvocateSearch({ q }, value === '' && q.length >= 2);
  const connected = (connections.data?.items ?? []).map((connection) => connection.advocate);

  if (value !== '') {
    return (
      <View style={s.gap} testID="referral-recipient">
        {chosen.data ? <AdvocateSummary advocate={chosen.data} /> : <Text variant="small">{t(chosen.isError ? 'referrals.form.advocateUnavailable' : 'practice.loading')}</Text>}
        <Button title={t('referrals.form.changeAdvocate')} variant="ghost" size="sm" icon={X} onPress={() => onChange('')} testID="change-advocate" />
      </View>
    );
  }

  const option = (advocate: AdvocateCard) => (
    <View key={advocate.uuid} style={s.gap} testID={`recipient-option-${advocate.uuid}`}>
      <AdvocateSummary advocate={advocate} />
      <Button
        title={t('referrals.form.choose', { name: advocate.name })}
        variant="secondary"
        size="sm"
        onPress={() => onChange(advocate.uuid)}
        testID={`choose-advocate-${advocate.uuid}`}
      />
    </View>
  );

  return (
    <View style={s.gap}>
      {error ? <Notice tone="danger" message={error} testID="advocate-error" /> : null}
      <TextField
        label={t('referrals.form.searchAdvocate')}
        placeholder={t('network.find.searchPlaceholder')}
        hint={t('referrals.form.searchAdvocateHint')}
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        returnKeyType="search"
        testID="recipient-search"
      />
      {q.length >= 2 ? (
        <View style={s.gap} testID="recipient-results">
          {results.isPending ? <Text variant="small">{t('practice.loading')}</Text> : null}
          {results.isError ? <Text variant="small">{results.error instanceof Error && results.error.message ? results.error.message : t('practice.loadError')}</Text> : null}
          {results.data && results.data.items.length === 0 ? <Text variant="small">{t('network.find.noMatchesTitle')}</Text> : null}
          {(results.data?.items ?? []).filter((advocate) => advocate.connection.state !== 'self').map(option)}
        </View>
      ) : (
        <View style={s.gap} testID="recipient-connections">
          <Text variant="label" weight="medium">
            {t('referrals.form.yourConnections')}
          </Text>
          {connections.isPending ? <Text variant="small">{t('practice.loading')}</Text> : null}
          {connections.isError ? (
            <Text variant="small">{connections.error instanceof Error && connections.error.message ? connections.error.message : t('practice.loadError')}</Text>
          ) : null}
          {connections.data && connected.length === 0 ? <Text variant="small">{t('referrals.form.noConnections')}</Text> : null}
          {connected.map(option)}
        </View>
      )}
    </View>
  );
}
