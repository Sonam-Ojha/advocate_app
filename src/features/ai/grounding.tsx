/**
 * Phase 10 answer grounding (docs/LEGAL_AI.md "Grounding and citations"):
 * the conversation kind, what the model was given (sources), the legal
 * references found in an answer with their check result, and the
 * limitations notice. Verified references open the library viewer or the
 * document; everything else is marked "not verified — check the source".
 */
import { useRouter } from 'expo-router';
import { Ban, BookOpen, Briefcase, ChevronDown, ChevronUp, ExternalLink, FileText, Link2, MessageSquare, ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Notice } from '@/components/ui';
import { documentRoutes } from '@/features/documents/routes';
import { formatDate } from '@/features/practice/format';
import { practiceRoutes } from '@/features/practice/routes';
import { tokens } from '@/theme/tokens';

import { aiRoutes } from './routes';
import type { AiCitation, AiConversationKind, AiLawStatus, AiMessage, AiSource } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

const KIND_ICONS = { general: MessageSquare, case: Briefcase, document: FileText } as const;
const KIND_TONES = { general: 'neutral', case: 'primary', document: 'accent' } as const;

/** "General question" / "About a case" / "About a document". */
export function KindBadge({ kind, testID }: { kind: AiConversationKind; testID?: string }) {
  const { t } = useTranslation();
  return <Badge tone={KIND_TONES[kind]} icon={KIND_ICONS[kind]} label={t(`ai.kinds.${kind}`)} testID={testID} />;
}

/** Shown with every conversation: AI answers can be wrong; unchecked references are marked. */
export function AiLimitationsNotice() {
  const { t } = useTranslation();
  return (
    <View style={styles.limitations} testID="ai-limitations">
      <ShieldAlert size={14} color={tokens.color.warningStrong} />
      <Text variant="caption" style={styles.limitationsText}>
        {t('ai.limitations.short')}
      </Text>
    </View>
  );
}

/** Where a verified citation is found, or null (not verified / no source). */
function citationTarget(citation: AiCitation) {
  const source = citation.status === 'verified' ? citation.source : null;
  if (!source) return null;
  return source.type === 'library' ? aiRoutes.library(source.uuid, source.section ?? citation.section ?? null) : documentRoutes.document(source.uuid);
}

function sourceTarget(source: AiSource) {
  if (source.type === 'document') return documentRoutes.document(source.uuid);
  if (source.type === 'library') return aiRoutes.library(source.uuid);
  return practiceRoutes.case(source.uuid);
}

/** "Repealed with effect from 1 Jul 2024 by …" (null when the act is not repealed). */
export function useRepealLine() {
  const { t, i18n } = useTranslation();
  return (law: { status?: AiLawStatus | null; repealed_on?: string | null; repealed_by?: string | null }): string | null => {
    if (law.status !== 'repealed') return null;
    const date = law.repealed_on ? formatDate(law.repealed_on, i18n.language) : null;
    if (date && law.repealed_by) return t('ai.law.repealedOnBy', { date, act: law.repealed_by });
    if (date) return t('ai.law.repealedOn', { date });
    return law.repealed_by ? t('ai.law.repealedBy', { act: law.repealed_by }) : t('ai.law.repealedPlain');
  };
}

function LinkLine({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} hitSlop={tokens.space.xs} style={({ pressed }) => [styles.link, pressed && styles.pressed]} testID={testID}>
      <ExternalLink size={14} color={c.primary} />
      <Text variant="small" tone="primary" weight="semibold" style={styles.flex}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The references found in an answer, each verified (with a link to where) or "not verified". */
export function CitationList({ citations }: { citations: AiCitation[] }) {
  const { t } = useTranslation();
  const router = useRouter();
  const repeal = useRepealLine();
  const verified = citations.filter((citation) => citation.status === 'verified').length;
  return (
    <View style={styles.block} testID="ai-citations">
      <Text variant="label" weight="semibold">
        {t('ai.citations.title')}
      </Text>
      <Text variant="caption">{t('ai.citations.summary', { verified, notVerified: citations.length - verified })}</Text>
      {citations.map((citation, index) => {
        const target = citationTarget(citation);
        const source = citation.status === 'verified' ? citation.source : null;
        const where = source ? [source.title, source.section ? t('ai.citations.section', { section: source.section }) : null, source.heading].filter(Boolean).join(' · ') : null;
        // What the library knows about the act named, verified or not (repealed, only a link, its official page).
        const law = citation.law ?? null;
        const repealLine = law ? repeal(law) : null;
        const lawUrl = !source && law?.url ? law.url : null;
        return (
          <View key={`${index}:${citation.text}`} style={styles.item} testID={`ai-citation-${index}`}>
            <Text variant="small" tone="default" selectable>
              {citation.text}
            </Text>
            {citation.status === 'verified' ? (
              <Badge tone="success" icon={ShieldCheck} label={t('ai.citations.verified')} testID={`ai-citation-status-${index}`} />
            ) : (
              <Badge tone="warning" icon={TriangleAlert} label={t('ai.citations.notVerified')} testID={`ai-citation-status-${index}`} />
            )}
            {law?.status === 'repealed' || (!source && law?.text_status === 'link_only') || source?.section_status ? (
              <View style={styles.badges}>
                {law?.status === 'repealed' ? <Badge tone="danger" icon={Ban} label={t('ai.law.repealed')} testID={`ai-citation-repealed-${index}`} /> : null}
                {!source && law?.text_status === 'link_only' ? <Badge tone="warning" icon={Link2} label={t('ai.law.linkOnly')} testID={`ai-citation-link-only-${index}`} /> : null}
                {source?.section_status ? <Badge tone="warning" label={t(`ai.law.sectionStatus.${source.section_status}`, { defaultValue: source.section_status })} /> : null}
              </View>
            ) : null}
            {law && repealLine ? (
              <Text variant="caption" tone="danger" testID={`ai-citation-repeal-line-${index}`}>
                {t('ai.law.actLine', { title: law.title, line: repealLine })}
              </Text>
            ) : null}
            {law && !source ? (
              <Text variant="caption" testID={`ai-citation-law-${index}`}>
                {t(law.text_status === 'link_only' ? 'ai.law.linkOnlyHint' : 'ai.law.sectionMissing', { title: law.title })}
              </Text>
            ) : null}
            {lawUrl ? <LinkLine label={t('ai.library.officialSource')} onPress={() => void Linking.openURL(lawUrl)} testID={`ai-citation-official-${index}`} /> : null}
            {target && where ? (
              <LinkLine label={t('ai.citations.open', { where })} onPress={() => router.push(target)} testID={`ai-citation-open-${index}`} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** What the model was given (case record, document passages, library sections), folded by default. */
export function SourceList({ sources }: { sources: AiSource[] }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.block} testID="ai-sources">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={open ? t('ai.sources.hide') : t('ai.sources.show', { count: sources.length })}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        testID="ai-sources-toggle"
      >
        <BookOpen size={16} color={c.primary} />
        <Text variant="small" tone="primary" weight="semibold" style={styles.flex}>
          {open ? t('ai.sources.hide') : t('ai.sources.show', { count: sources.length })}
        </Text>
        {open ? <ChevronUp size={16} color={c.primary} /> : <ChevronDown size={16} color={c.primary} />}
      </Pressable>
      {open
        ? sources.map((source, index) => (
            <View key={`${index}:${source.uuid}:${source.label}`} style={styles.item} testID={`ai-source-${index}`}>
              <Text variant="caption">{`${t(`ai.sources.types.${source.type}`)} · ${source.label}`}</Text>
              <Text variant="small" tone="default" weight="semibold">
                {source.title}
              </Text>
              {source.excerpt ? (
                <Text variant="small" selectable>
                  {source.excerpt}
                </Text>
              ) : null}
              <LinkLine label={t(`ai.sources.open.${source.type}`)} onPress={() => router.push(sourceTarget(source))} testID={`ai-source-open-${index}`} />
            </View>
          ))
        : null}
    </View>
  );
}

/** Under a completed answer: the partial-reading note, the checked references and the sources. */
export function AnswerGrounding({ message }: { message: AiMessage }) {
  const { t } = useTranslation();
  const citations = message.citations ?? [];
  const sources = message.sources ?? [];
  if (!message.partial && citations.length === 0 && sources.length === 0) return null;
  return (
    <View style={styles.grounding}>
      {message.partial ? <Notice tone="warning" message={t('ai.message.partial')} testID="ai-partial" /> : null}
      {citations.length > 0 ? <CitationList citations={citations} /> : null}
      {sources.length > 0 ? <SourceList sources={sources} /> : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // A centred system note at the top of a chat, like a messaging app (2026-12-23).
  limitations: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    maxWidth: '92%',
    gap: tokens.space.xs + 2,
    paddingHorizontal: tokens.space.sm + 4,
    paddingVertical: tokens.space.sm,
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.color.surfaceMuted,
  },
  limitationsText: { flexShrink: 1, textAlign: 'center' },
  grounding: { gap: tokens.space.sm, marginTop: tokens.space.xs },
  block: {
    gap: tokens.space.xs,
    paddingTop: tokens.space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
  },
  item: {
    gap: tokens.space.xs,
    padding: tokens.space.sm,
    borderRadius: tokens.radius.control,
    backgroundColor: c.surfaceMuted,
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, minHeight: tokens.layout.touchTarget },
  link: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, minHeight: tokens.layout.touchTarget - 12 },
  pressed: { opacity: 0.7 },
}));
