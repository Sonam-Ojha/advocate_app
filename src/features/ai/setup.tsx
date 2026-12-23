/**
 * Phase 10 conversation setup (docs/LEGAL_AI.md "Conversation kinds"): what a
 * new conversation is about (a general question, a case, a document, or a
 * law section to explain), the case / document pickers, the prepared tasks per
 * kind, the search-mode note and the context card of a saved conversation.
 * Case and document questions are answered only by the local AI model; when it
 * is not available those options are shown but disabled with an honest notice.
 */
import { useRouter } from 'expo-router';
import { BookOpenText, Briefcase, Check, ClipboardList, FileSearch, FileText, ListChecks, MessageCircle, MessageCircleQuestion, ScrollText, X, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { BottomSheet, Button, Card, IconTile, Notice, SegmentedControl, TextField, type Tone } from '@/components/ui';
import { TextStatusBadge } from '@/features/documents/components';
import { useDocument, useDocuments } from '@/features/documents/queries';
import { documentRoutes } from '@/features/documents/routes';
import type { TextStatus } from '@/features/documents/types';
import { CasePicker, type PickedCase } from '@/features/hearings/components';
import { useDebouncedValue } from '@/features/practice/hooks';
import { useCase } from '@/features/practice/queries';
import { practiceRoutes } from '@/features/practice/routes';
import { tokens } from '@/theme/tokens';

import { actionLabel } from './format';
import { KindBadge } from './grounding';
import type { SendInput } from './queries';
import { DEFAULT_AI_ACTIONS, type AiAction, type AiActionParams, type AiConversation, type AiConversationKind, type AiLanguage, type AiStatus } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

/** What a new conversation is about; `law` is a general conversation that starts with `explain_law`. */
export type SetupMode = 'general' | 'case' | 'document' | 'law';

export type PickedDocument = { uuid: string; title: string; textStatus: TextStatus | null };

const ACTION_ICONS: Record<AiAction, typeof FileText> = {
  explain_law: ScrollText,
  case_summary: ClipboardList,
  court_questions: MessageCircleQuestion,
  case_preparation: ListChecks,
  document_summary: FileText,
  document_analysis: FileSearch,
};

/** Prepared tasks of a kind, as the server lists them (or the documented defaults). */
export function actionsFor(status: AiStatus | undefined, kind: AiConversationKind): AiAction[] {
  return status?.actions?.[kind] ?? DEFAULT_AI_ACTIONS[kind];
}

/**
 * State of the new-conversation setup. `?case=` preselects a case, `?document=`
 * a document (and its case); the user can change both.
 */
export function useNewConversationSetup({
  caseParam,
  documentParam,
  modeParam = '',
  language: initialLanguage,
}: {
  caseParam: string;
  documentParam: string;
  /** `?mode=case|document|law` from the AI home shortcuts. */
  modeParam?: string;
  language: AiLanguage;
}) {
  const [mode, setMode] = useState<SetupMode>(
    documentParam ? 'document' : caseParam ? 'case' : modeParam === 'case' || modeParam === 'document' || modeParam === 'law' ? modeParam : 'general',
  );
  const [language, setLanguage] = useState<AiLanguage>(initialLanguage);
  const caseQuery = useCase(documentParam ? '' : caseParam);
  const documentQuery = useDocument(documentParam);
  const [caseChoice, setCaseChoice] = useState<PickedCase | null | undefined>(undefined);
  const [documentChoice, setDocumentChoice] = useState<PickedDocument | null | undefined>(undefined);
  const [act, setAct] = useState('');
  const [section, setSection] = useState('');

  const paramDocument = documentQuery.data?.document;
  const paramCase = paramDocument?.case ?? caseQuery.data?.case;
  const pickedCase: PickedCase | null =
    caseChoice !== undefined ? caseChoice : paramCase ? { uuid: paramCase.uuid, title: paramCase.title, case_number: paramCase.case_number } : null;
  const pickedDocument: PickedDocument | null =
    documentChoice !== undefined
      ? documentChoice
      : paramDocument
        ? { uuid: paramDocument.uuid, title: paramDocument.title, textStatus: paramDocument.text?.status ?? null }
        : null;

  const kind: AiConversationKind = mode === 'case' ? 'case' : mode === 'document' ? 'document' : 'general';
  const ready = mode === 'general' || mode === 'law' || (mode === 'case' && pickedCase !== null) || (mode === 'document' && pickedDocument !== null);
  const loading = (Boolean(documentParam) && documentQuery.isPending) || (Boolean(caseParam) && !documentParam && caseQuery.isPending);
  const loadFailed = (Boolean(documentParam) && documentQuery.isError) || (Boolean(caseParam) && !documentParam && caseQuery.isError);

  return {
    mode,
    setMode,
    language,
    setLanguage,
    kind,
    ready,
    loading,
    loadFailed,
    pickedCase,
    pickedDocument,
    setCase: (next: PickedCase | null) => {
      setCaseChoice(next);
      setDocumentChoice(null);
    },
    setDocument: (next: PickedDocument | null) => setDocumentChoice(next),
    act,
    setAct,
    section,
    setSection,
    /** What every first turn of this setup sends besides the question / task. */
    base: (): SendInput => ({
      language,
      kind,
      case: kind === 'case' ? pickedCase?.uuid : undefined,
      document: kind === 'document' ? pickedDocument?.uuid : undefined,
    }),
  };
}

export type NewConversationSetup = ReturnType<typeof useNewConversationSetup>;

/** "Documents are searched by meaning / by keywords / search unavailable". */
export function SearchModeNote({ status }: { status: AiStatus | undefined }) {
  const { t } = useTranslation();
  if (!status?.document_search) return null;
  return (
    <Text variant="caption" testID="ai-search-mode">
      {t(`ai.searchMode.${status.document_search}`)}
    </Text>
  );
}

/** Honest notice: case and document data stay on the local AI model, which is not available now. */
export function CaseAiUnavailableNotice() {
  const { t } = useTranslation();
  return <Notice tone="warning" message={t('ai.caseAi.unavailable')} testID="ai-case-unavailable" />;
}

/** Buttons for the prepared tasks of a kind. */
export function ActionButtons({
  actions,
  onRun,
  disabled,
  pendingAction,
}: {
  actions: AiAction[];
  onRun: (action: AiAction) => void;
  disabled: boolean;
  pendingAction?: AiAction;
}) {
  const { t } = useTranslation();
  const shown = actions.filter((action) => action !== 'explain_law');
  if (shown.length === 0) return null;
  return (
    <View style={styles.field}>
      <Text variant="label">{t('ai.actions.title')}</Text>
      <View style={styles.actions} testID="ai-actions">
        {shown.map((action) => (
          <Button
            key={action}
            title={actionLabel(action, null, t)}
            variant="secondary"
            size="sm"
            icon={ACTION_ICONS[action]}
            disabled={disabled}
            loading={pendingAction === action}
            onPress={() => onRun(action)}
            testID={`ai-action-${action}`}
          />
        ))}
      </View>
    </View>
  );
}

/** Search the documents of a case and pick one. */
function DocumentPicker({ caseUuid, value, onChange }: { caseUuid: string; value: PickedDocument | null; onChange: (next: PickedDocument | null) => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search, 250);
  const results = useDocuments({ case: caseUuid, q, sort: 'recent', per_page: 8 }, !value);
  const label = t('ai.new.document');

  if (value) {
    const noText = value.textStatus !== null && value.textStatus !== 'completed';
    return (
      <View style={styles.field}>
        <Text variant="label">{label}</Text>
        <View style={styles.picked} testID="ai-picked-document">
          <FileText size={18} color={c.primary} />
          <View style={styles.flex}>
            <Text weight="semibold" tone="primary">
              {value.title}
            </Text>
            {value.textStatus ? <TextStatusBadge status={value.textStatus} /> : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('ai.new.changeDocument', { title: value.title })} hitSlop={tokens.space.sm} onPress={() => onChange(null)}>
            <X size={18} color={c.primary} />
          </Pressable>
        </View>
        {noText ? <Text variant="small" tone="warning">{t('ai.new.documentNoText')}</Text> : null}
      </View>
    );
  }

  const items = results.data?.items ?? [];
  return (
    <View style={styles.field}>
      <TextField label={label} placeholder={t('ai.new.documentSearch')} value={search} onChangeText={setSearch} autoCorrect={false} testID="ai-document-search" />
      <View style={styles.results} accessibilityLabel={t('ai.new.documentResults')} testID="ai-document-results">
        {items.length === 0 ? (
          <Text variant="small" style={styles.result}>
            {results.isFetching ? t('practice.loading') : t('ai.new.noDocuments')}
          </Text>
        ) : (
          items.map((item, index) => (
            <Pressable
              key={item.uuid}
              accessibilityRole="button"
              accessibilityLabel={t('ai.new.chooseDocument', { title: item.title })}
              onPress={() => onChange({ uuid: item.uuid, title: item.title, textStatus: item.text?.status ?? null })}
              style={({ pressed }) => [styles.result, index > 0 && styles.divider, pressed && styles.pressed]}
            >
              <FileText size={16} color={c.muted} />
              <View style={styles.flex}>
                <Text weight="medium">{item.title}</Text>
                {item.text ? <TextStatusBadge status={item.text.status} /> : null}
              </View>
            </Pressable>
          ))
        )}
      </View>
    </View>
  );
}

/** The look of each setup mode: in the "+" sheet and on the setup card. */
export const MODE_LOOK: Record<SetupMode, { icon: LucideIcon; tone: Tone }> = {
  general: { icon: MessageCircle, tone: 'primary' },
  case: { icon: Briefcase, tone: 'accent' },
  document: { icon: FileText, tone: 'warning' },
  law: { icon: ScrollText, tone: 'success' },
};

/**
 * The "+" sheet of a new chat (2026-12-23, like a messaging app's attach menu): what the question is about
 * and the answer language. Case and document questions need the local AI model; without it they are shown
 * but disabled with an honest notice. Choosing a kind closes the sheet.
 */
export function SetupSheet({ setup, status, open, onClose }: { setup: NewConversationSetup; status: AiStatus | undefined; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const caseAiOff = Boolean(status && !status.case_ai_available);
  const modes: SetupMode[] = ['general', 'case', 'document', 'law'];
  return (
    <BottomSheet visible={open} onClose={onClose} title={t('ai.new.about')} testID="ai-setup-sheet">
      <View style={styles.sheet}>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('ai.new.about')} testID="ai-new-mode">
          {modes.map((mode, index) => {
            const disabled = caseAiOff && (mode === 'case' || mode === 'document');
            const selected = setup.mode === mode;
            const look = MODE_LOOK[mode];
            return (
              <Pressable
                key={mode}
                accessibilityRole="radio"
                accessibilityLabel={t(`ai.new.modes.${mode}`)}
                accessibilityState={{ selected, checked: selected, disabled }}
                disabled={disabled}
                onPress={() => {
                  setup.setMode(mode);
                  onClose();
                }}
                style={({ pressed }) => [styles.modeRow, index > 0 && styles.divider, pressed && styles.pressed, disabled && styles.off]}
                testID={`ai-mode-${mode}`}
              >
                <IconTile icon={look.icon} tone={look.tone} size="sm" />
                <Text weight={selected ? 'semibold' : 'medium'} style={styles.flex}>
                  {t(`ai.new.modes.${mode}`)}
                </Text>
                {selected ? <Check size={18} color={c.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
        {caseAiOff ? <CaseAiUnavailableNotice /> : null}
        <View style={styles.field}>
          <Text variant="label">{t('ai.conversation.language')}</Text>
          <SegmentedControl<AiLanguage>
            label={t('ai.conversation.language')}
            value={setup.language}
            onChange={setup.setLanguage}
            options={[
              { value: 'auto', label: t('ai.languages.auto') },
              { value: 'en', label: t('ai.languages.en') },
              { value: 'hi', label: t('ai.languages.hi') },
            ]}
            testID="ai-language"
          />
        </View>
      </View>
    </BottomSheet>
  );
}

/**
 * New conversation about a case, a document or a law section: the chosen kind (with a way back to a general
 * question), the case / document and the prepared tasks, or the act and section to explain. Nothing for a
 * general question: that one is asked straight in the composer.
 */
export function NewConversationCard({
  setup,
  status,
  blocked,
  pending,
  pendingAction,
  onAction,
}: {
  setup: NewConversationSetup;
  status: AiStatus | undefined;
  blocked: boolean;
  pending: boolean;
  pendingAction?: AiAction;
  onAction: (action: AiAction, params?: AiActionParams) => void;
}) {
  const { t } = useTranslation();
  const act = setup.act.trim();
  const section = setup.section.trim();
  if (setup.mode === 'general' && !setup.loading && !setup.loadFailed) return null;
  const look = MODE_LOOK[setup.mode];

  return (
    <Card padding="md" testID="ai-new-setup">
      {setup.mode !== 'general' ? (
        <View style={styles.modeHead}>
          <IconTile icon={look.icon} tone={look.tone} size="sm" />
          <Text weight="semibold" style={styles.flex} testID="ai-setup-mode">
            {t(`ai.new.modes.${setup.mode}`)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ai.new.backToGeneral')}
            hitSlop={tokens.space.sm}
            onPress={() => setup.setMode('general')}
            style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
            testID="ai-setup-clear"
          >
            <X size={18} color={c.muted} />
          </Pressable>
        </View>
      ) : null}

      {setup.loadFailed ? <Notice tone="danger" message={t('ai.new.contextUnavailable')} testID="ai-context-unavailable" /> : null}
      {setup.loading ? <Text variant="small">{t('practice.loading')}</Text> : null}

      {setup.mode === 'case' || setup.mode === 'document' ? (
        <>
          <CasePicker label={t('ai.new.case')} value={setup.pickedCase} onChange={setup.setCase} />
          {setup.mode === 'document' && setup.pickedCase ? (
            <DocumentPicker caseUuid={setup.pickedCase.uuid} value={setup.pickedDocument} onChange={setup.setDocument} />
          ) : null}
          {setup.ready ? (
            <>
              <SearchModeNote status={status} />
              <ActionButtons actions={actionsFor(status, setup.kind)} onRun={(action) => onAction(action)} disabled={blocked || pending} pendingAction={pendingAction} />
            </>
          ) : null}
        </>
      ) : null}

      {setup.mode === 'law' ? (
        <View style={styles.field} testID="ai-law-form">
          <TextField label={t('ai.new.act')} placeholder={t('ai.new.actPlaceholder')} value={setup.act} onChangeText={setup.setAct} maxLength={120} autoCorrect={false} testID="ai-law-act" />
          <TextField
            label={t('ai.new.section')}
            placeholder={t('ai.new.sectionPlaceholder')}
            value={setup.section}
            onChangeText={setup.setSection}
            maxLength={20}
            autoCorrect={false}
            testID="ai-law-section"
          />
          <Button
            title={t('ai.actions.explain_law')}
            icon={BookOpenText}
            block
            disabled={blocked || pending || act === '' || section === ''}
            loading={pendingAction === 'explain_law'}
            onPress={() => onAction('explain_law', { act, section })}
            testID="ai-law-submit"
          />
        </View>
      ) : null}
    </Card>
  );
}

/**
 * Saved conversation: its kind, the case / document it is about (tap to open)
 * and, for case and document conversations, the prepared tasks.
 */
export function ConversationContextCard({
  conversation,
  status,
  blocked,
  pending,
  pendingAction,
  onAction,
}: {
  conversation: AiConversation;
  status: AiStatus | undefined;
  blocked: boolean;
  pending: boolean;
  pendingAction?: AiAction;
  onAction: (action: AiAction) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const kind = conversation.kind ?? 'general';
  const context = conversation.context ?? { case: null, document: null };
  // A general question has nothing to show here (2026-12-22).
  if (kind === 'general' && !context.case && !context.document) return null;
  return (
    <Card padding="md" testID="ai-context">
      <KindBadge kind={kind} testID="ai-kind" />
      {context.case ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('ai.context.openCase', { title: context.case.title })}
          onPress={() => router.push(practiceRoutes.case(context.case!.uuid))}
          style={({ pressed }) => [styles.contextRow, pressed && styles.pressed]}
          testID="ai-context-case"
        >
          <Briefcase size={16} color={c.primary} />
          <Text tone="primary" weight="semibold" style={styles.flex}>
            {[context.case.title, context.case.case_number].filter(Boolean).join(' · ')}
          </Text>
        </Pressable>
      ) : null}
      {context.document ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('ai.context.openDocument', { title: context.document.title })}
          onPress={() => router.push(documentRoutes.document(context.document!.uuid))}
          style={({ pressed }) => [styles.contextRow, pressed && styles.pressed]}
          testID="ai-context-document"
        >
          <FileText size={16} color={c.primary} />
          <Text tone="primary" weight="semibold" style={styles.flex}>
            {context.document.title}
          </Text>
        </Pressable>
      ) : null}
      {kind !== 'general' ? (
        <>
          {status && !status.case_ai_available ? <CaseAiUnavailableNotice /> : null}
          <Text variant="caption">{t('ai.context.localOnly')}</Text>
          <SearchModeNote status={status} />
          <ActionButtons actions={actionsFor(status, kind)} onRun={onAction} disabled={blocked || pending} pendingAction={pendingAction} />
        </>
      ) : null}
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
  field: { gap: tokens.space.xs + 2 },
  alignStart: { alignSelf: 'flex-start' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  picked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    padding: tokens.space.sm + 4,
    borderRadius: tokens.radius.control,
    backgroundColor: c.primarySoft,
  },
  results: { borderWidth: 1, borderColor: c.border, borderRadius: tokens.radius.control, overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingHorizontal: tokens.space.sm + 4, paddingVertical: tokens.space.sm + 2 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  pressed: { backgroundColor: c.primarySoft },
  contextRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.layout.touchTarget },
  sheet: { gap: tokens.space.md },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget + 8, paddingHorizontal: tokens.space.xs },
  modeHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 2 },
  clear: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.45 },
}));
