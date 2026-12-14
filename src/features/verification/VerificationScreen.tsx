/**
 * More → Verification (Phase 16, advocates): where my enrolment verification stands, the request under review (what the
 * reviewer asked for, the decision and its reason, my files), adding documents when asked, cancelling, a new request and the
 * history. Verification is manual: the platform team checks the documents by hand — nothing is checked automatically
 * against a Bar Council roll, and the screen never says otherwise.
 */
import { Stack } from 'expo-router';
import { BadgeCheck, FileText, ImageIcon, Paperclip, Send, ShieldCheck, Upload, X, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, DateField, Notice, TextField, useToast, type Tone } from '@/components/ui';
import type { AdvocateVerificationStatus } from '@/features/auth/types';
import { formatDateTime } from '@/features/dashboard/format';
import { openProtectedFile, pickDocuments, pickImages, splitByUploadLimit } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { ChoiceChips, ConfirmAction, DetailRows, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { tooLargeMessage, useUploadLimitMb } from '@/features/system/uploadLimits';
import { ApiError } from '@/lib/api/client';
import { toIsoDate } from '@/lib/dates';
import { apiErrorText } from '@/lib/api/errorText';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { useAddVerificationDocuments, useCancelVerification, useSubmitVerification, useVerification, verificationDocumentPath } from './queries';
import {
  DOCUMENT_KINDS,
  VERIFICATION_ERRORS,
  isOpenRequest,
  type VerificationDocument,
  type VerificationDocumentKind,
  type VerificationRequest,
  type VerificationRequestStatus,
  type VerificationState,
  type VerificationUpload,
} from './types';

const STATUS_TONE: Record<AdvocateVerificationStatus, Tone> = { unverified: 'neutral', pending: 'warning', verified: 'success' };
const REQUEST_TONE: Record<VerificationRequestStatus, Tone> = { submitted: 'primary', needs_info: 'warning', approved: 'success', rejected: 'danger', cancelled: 'neutral' };

type PendingUpload = VerificationUpload<PickedFile>;

export function VerificationScreen() {
  const { t } = useTranslation();
  const query = useVerification();
  const state = query.data;
  return (
    <Screen testID="verification-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('verification.title') }} />
      <Notice title={t('verification.manualTitle')} message={t('verification.manual')} testID="verification-manual" />
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {state ? <VerificationView state={state} /> : null}
    </Screen>
  );
}

function VerificationView({ state }: { state: VerificationState }) {
  const { t } = useTranslation();
  const current = state.current;
  const history = state.history.filter((item) => item.uuid !== current?.uuid);
  return (
    <>
      <Card padding="lg" style={s.gap} testID="verification-status-card">
        <View style={s.wrapRow}>
          <ShieldCheck size={tokens.iconSize.md} color={tokens.color.primary} />
          <Text variant="heading" accessibilityRole="header">
            {t('verification.statusTitle')}
          </Text>
        </View>
        <Badge label={t(`account.verificationStatus.${state.status}`)} tone={STATUS_TONE[state.status]} icon={state.status === 'verified' ? BadgeCheck : undefined} testID="verification-state" />
        <Text variant="small">{t(`verification.statusHelp.${state.status}`)}</Text>
      </Card>

      {current ? <RequestCard request={current} current /> : null}
      {current?.status === 'needs_info' ? <AddDocumentsForm state={state} /> : null}
      {current && isOpenRequest(current) ? <CancelPanel /> : null}
      {state.can_submit ? <SubmitForm key={current?.uuid ?? 'first'} state={state} /> : null}

      {history.length > 0 ? (
        <Section title={t('verification.history')} testID="verification-history">
          <View style={s.gap}>
            {history.map((item) => (
              <RequestCard key={item.uuid} request={item} />
            ))}
          </View>
        </Section>
      ) : null}
    </>
  );
}

function RequestCard({ request, current = false }: { request: VerificationRequest; current?: boolean }) {
  const { t, i18n } = useTranslation();
  return (
    <Card padding={current ? 'lg' : 'md'} style={s.gap} testID={current ? 'verification-current' : `verification-request-${request.uuid}`}>
      <View style={s.between}>
        <Text weight="semibold" style={s.flex}>
          {current ? t('verification.currentTitle') : request.submitted_at ? formatDateTime(request.submitted_at, i18n.language) : t('verification.request')}
        </Text>
        <Badge label={t(`verification.requestStatus.${request.status}`)} tone={REQUEST_TONE[request.status]} testID={current ? 'verification-request-status' : undefined} />
      </View>
      {request.status === 'needs_info' && request.info_request ? (
        <Notice tone="warning" title={t('verification.infoRequested')} message={request.info_request} testID="verification-info-request" />
      ) : null}
      {request.decision_reason ? <Notice tone={request.status === 'rejected' ? 'danger' : 'info'} title={t('verification.reason')} message={request.decision_reason} /> : null}
      {request.reverification ? (
        <Notice tone="warning" title={t('verification.reverifyTitle')} message={request.reverification.reason ?? t('verification.reverify')} />
      ) : null}
      {current ? (
        <DetailRows
          items={[
            { label: t('verification.nameOnRoll'), value: request.name_on_roll },
            { label: t('account.enrollmentNumber'), value: request.enrollment_number },
            { label: t('account.barCouncil'), value: request.bar_council },
            { label: t('verification.enrollmentDate'), value: request.enrollment_date ? formatDate(request.enrollment_date, i18n.language) : null },
            { label: t('verification.submittedAt'), value: request.submitted_at ? formatDateTime(request.submitted_at, i18n.language) : null },
            { label: t('verification.decidedAt'), value: request.decided_at ? formatDateTime(request.decided_at, i18n.language) : null },
          ]}
        />
      ) : null}
      {request.documents.length > 0 ? (
        <View style={styles.documents}>
          {request.documents.map((document) => (
            <DocumentButton key={document.uuid} document={document} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function DocumentButton({ document }: { document: VerificationDocument }) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <Button
      title={`${t(`verification.kinds.${document.kind}`)}: ${document.original_name}`}
      variant="ghost"
      size="sm"
      icon={document.mime_type.startsWith('image/') ? ImageIcon : FileText}
      accessibilityLabel={t('verification.openDocument', { name: document.original_name })}
      onPress={() =>
        void openProtectedFile(verificationDocumentPath(document.uuid), document.original_name).catch(() => toast.show({ message: t('support.files.openFailed'), tone: 'danger' }))
      }
      testID={`verification-document-${document.uuid}`}
    />
  );
}

/** Files to upload, each with the kind of document it is. */
function DocumentPicker({ uploads, onChange, max, maxMb, error }: { uploads: PendingUpload[]; onChange: (uploads: PendingUpload[]) => void; max: number; maxMb: number; error?: string }) {
  const { t } = useTranslation();
  // Phase 19 (D6): the console's verification limit from `config.app.uploads` (the request limits' own value as a fallback).
  const limitMb = useUploadLimitMb('verification', maxMb);
  const [refused, setRefused] = useState<string | null>(null);
  const full = uploads.length >= max;
  const add = (files: PickedFile[] | null) => {
    if (!files) return;
    const { accepted, tooLarge } = splitByUploadLimit(files, limitMb);
    setRefused(tooLargeMessage(tooLarge, limitMb, t));
    if (accepted.length > 0) onChange([...uploads, ...accepted.map((file) => ({ file, kind: 'enrollment_certificate' as VerificationDocumentKind }))].slice(0, max));
  };
  return (
    <View style={s.gap} testID="verification-files">
      <Text variant="label">{t('verification.documents')}</Text>
      <View style={s.wrapRow}>
        <Button
          title={t('support.files.photos')}
          size="sm"
          variant="secondary"
          icon={ImageIcon}
          disabled={full}
          onPress={async () => {
            const outcome = await pickImages(Math.max(1, max - uploads.length)).catch(() => null);
            add(outcome && 'files' in outcome ? outcome.files : null);
          }}
          testID="verification-files-photos"
        />
        <Button title={t('support.files.documents')} size="sm" variant="secondary" icon={FileText} disabled={full} onPress={async () => add(await pickDocuments().catch(() => null))} testID="verification-files-documents" />
      </View>
      <Text variant="caption">{t('verification.documentsHint', { count: max, mb: limitMb ?? maxMb })}</Text>
      {refused ? <Notice tone="danger" message={refused} testID="verification-files-too-large" /> : null}
      {uploads.map((upload, index) => (
        <View key={`${upload.file.uri}-${index}`} style={styles.upload} testID={`verification-upload-${index}`}>
          <View style={styles.uploadHead}>
            <Paperclip size={tokens.iconSize.sm} color={tokens.color.muted} />
            <Text variant="small" numberOfLines={1} style={s.flex}>
              {upload.file.name}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('support.files.remove', { name: upload.file.name })}
              onPress={() => onChange(uploads.filter((_, i) => i !== index))}
              hitSlop={12}
            >
              <X size={tokens.iconSize.sm} color={tokens.color.muted} />
            </Pressable>
          </View>
          <ChoiceChips<VerificationDocumentKind>
            label={t('verification.kind')}
            value={upload.kind}
            onChange={(kind) => onChange(uploads.map((item, i) => (i === index ? { ...item, kind } : item)))}
            options={DOCUMENT_KINDS.map((value) => ({ value, label: t(`verification.kinds.${value}`) }))}
            testID={`verification-kind-${index}`}
          />
        </View>
      ))}
      {error ? (
        <Text variant="small" tone="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function firstDocumentError(errors: Record<string, string[]> | undefined): string | undefined {
  if (!errors) return undefined;
  const key = Object.keys(errors).find((name) => name.startsWith('documents'));
  return key ? errors[key]?.[0] : undefined;
}

function SubmitForm({ state }: { state: VerificationState }) {
  const { t } = useTranslation();
  const toast = useToast();
  const submit = useSubmitVerification();
  const [barCouncil, setBarCouncil] = useState(state.profile.bar_council ?? '');
  const [enrollment, setEnrollment] = useState(state.profile.enrollment_number ?? '');
  const [nameOnRoll, setNameOnRoll] = useState('');
  const [enrollmentDate, setEnrollmentDate] = useState('');
  const [note, setNote] = useState('');
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [tried, setTried] = useState(false);
  const serverErrors = submit.error instanceof ApiError && submit.error.code === 'validation_failed' ? submit.error.errors : undefined;
  const field = (name: string) => serverErrors?.[name]?.[0];
  const failure = serverErrors ? null : apiErrorText(submit.error, t, 'verification', VERIFICATION_ERRORS);
  const missing = {
    barCouncil: barCouncil.trim().length < 2,
    enrollment: enrollment.trim().length < 2,
    name: nameOnRoll.trim().length < 2,
    documents: uploads.length === 0,
  };

  const send = () => {
    setTried(true);
    if (Object.values(missing).some(Boolean)) return;
    submit.mutate(
      { input: { bar_council: barCouncil, enrollment_number: enrollment, enrollment_date: enrollmentDate, name_on_roll: nameOnRoll, note }, uploads },
      { onSuccess: () => toast.show({ message: t('verification.submitted'), tone: 'success' }) },
    );
  };

  return (
    <Section title={t('verification.submitTitle')} description={t('verification.submitDescription')} testID="verification-submit">
      <TextField label={t('verification.nameOnRoll')} value={nameOnRoll} onChangeText={setNameOnRoll} maxLength={150} error={tried && missing.name ? t('verification.required') : field('name_on_roll')} testID="verification-name" />
      <TextField
        label={t('account.enrollmentNumber')}
        value={enrollment}
        onChangeText={setEnrollment}
        autoCapitalize="characters"
        maxLength={50}
        error={tried && missing.enrollment ? t('verification.required') : field('enrollment_number')}
        testID="verification-enrollment"
      />
      <TextField label={t('account.barCouncil')} value={barCouncil} onChangeText={setBarCouncil} maxLength={120} error={tried && missing.barCouncil ? t('verification.required') : field('bar_council')} testID="verification-council" />
      <DateField label={t('verification.enrollmentDate')} value={enrollmentDate} onChange={setEnrollmentDate} optional maximumDate={toIsoDate(new Date())} error={field('enrollment_date')} testID="verification-date" />
      <TextField label={t('verification.note')} value={note} onChangeText={setNote} multiline maxLength={1000} style={s.multiline} testID="verification-note" />
      <DocumentPicker
        uploads={uploads}
        onChange={setUploads}
        max={state.limits.max_documents}
        maxMb={state.limits.max_file_mb}
        error={tried && missing.documents ? t('verification.documentsRequired') : firstDocumentError(serverErrors)}
      />
      {failure ? (
        <View accessibilityLiveRegion="assertive">
          <Notice tone="danger" message={failure} testID="verification-error" />
        </View>
      ) : null}
      <Button title={t('verification.submit')} icon={Send} loading={submit.isPending} onPress={send} block testID="submit-verification" />
    </Section>
  );
}

function AddDocumentsForm({ state }: { state: VerificationState }) {
  const { t } = useTranslation();
  const toast = useToast();
  const add = useAddVerificationDocuments();
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [note, setNote] = useState('');
  const failure = apiErrorText(add.error, t, 'verification', VERIFICATION_ERRORS);
  return (
    <Section title={t('verification.addTitle')} description={t('verification.addDescription')} testID="verification-add">
      <DocumentPicker uploads={uploads} onChange={setUploads} max={state.limits.max_documents} maxMb={state.limits.max_file_mb} />
      <TextField label={t('verification.note')} value={note} onChangeText={setNote} multiline maxLength={1000} style={s.multiline} testID="verification-add-note" />
      {failure ? (
        <View accessibilityLiveRegion="assertive">
          <Notice tone="danger" message={failure} testID="verification-add-error" />
        </View>
      ) : null}
      <Button
        title={t('verification.addSubmit')}
        icon={Upload}
        disabled={uploads.length === 0}
        loading={add.isPending}
        onPress={() =>
          add.mutate(
            { note, uploads },
            {
              onSuccess: () => {
                setUploads([]);
                setNote('');
                toast.show({ message: t('verification.resubmitted'), tone: 'success' });
              },
            },
          )
        }
        testID="submit-verification-documents"
      />
    </Section>
  );
}

function CancelPanel() {
  const { t } = useTranslation();
  const toast = useToast();
  const cancel = useCancelVerification();
  const failure = apiErrorText(cancel.error, t, 'verification', VERIFICATION_ERRORS);
  return (
    <Card style={s.gap}>
      {failure ? <Notice tone="danger" message={failure} testID="verification-cancel-error" /> : null}
      <ConfirmAction
        label={t('verification.cancel')}
        question={t('verification.cancelQuestion')}
        confirmLabel={t('verification.cancelConfirm')}
        icon={XCircle}
        variant="danger"
        pending={cancel.isPending}
        onConfirm={() => cancel.mutate(undefined, { onSuccess: () => toast.show({ message: t('verification.cancelled'), tone: 'success' }) })}
      />
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    documents: { gap: tokens.space.xxs },
    upload: { gap: tokens.space.sm, padding: tokens.space.sm, borderRadius: tokens.radius.control, backgroundColor: tokens.color.surfaceMuted },
    uploadHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  }),
);
