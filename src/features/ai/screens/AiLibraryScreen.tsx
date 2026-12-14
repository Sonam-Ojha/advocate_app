import { Stack, useLocalSearchParams } from 'expo-router';
import { Ban, ExternalLink, Link2, ListTree } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, Notice } from '@/components/ui';
import { DetailRows, QueryState, Section, practiceStyles } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { tokens } from '@/theme/tokens';

import { useRepealLine } from '../grounding';
import { useAiLibrarySource } from '../queries';
import { themedStyles } from '@/theme/themedStyles';

/** Judgment text shown before "Show more" (the server sends only the beginning of a long judgment). */
const BODY_PREVIEW = 3000;

/**
 * Legal reference library entry (/advocate/settings/ai/library/:uuid[?section=]),
 * read-only (Phase 10): opened from a verified citation or a source. An act shows the
 * cited section (or all sections), its status (in force / repealed) and amendments; an
 * act that is only an official link says so; a judgment shows its citations, court,
 * date, summary and the beginning of its text. Texts were imported by the platform
 * administrator from official or openly licensed sources.
 */
export function AiLibraryScreen() {
  const { uuid = '', section: initialSection = '' } = useLocalSearchParams<{ uuid: string; section?: string }>();
  const { t, i18n } = useTranslation();
  const [section, setSection] = useState(initialSection);
  const [fullText, setFullText] = useState(false);
  const repeal = useRepealLine();
  const query = useAiLibrarySource(uuid, section);
  const data = query.data;

  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('ai.library.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const act = data.kind === 'act';
  const linkOnly = data.text_status === 'link_only';
  const sectionMissing = act && !linkOnly && section !== '' && data.sections.length === 0;
  const repealLine = repeal(data);
  const amendments = data.amendments ?? [];
  const body = data.body ?? '';
  const longBody = body.length > BODY_PREVIEW;

  return (
    <Screen testID="ai-library" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: data.short_name ?? t('ai.library.title') }} />
      <View style={practiceStyles.hero}>
        <Text variant="title" accessibilityRole="header">
          {data.title}
        </Text>
        <View style={styles.row}>
          <Badge tone={act ? 'primary' : 'accent'} label={t(`ai.library.kinds.${data.kind}`)} />
          {data.short_name ? <Badge label={data.short_name} /> : null}
          {data.status === 'repealed' ? <Badge tone="danger" icon={Ban} label={t('ai.law.repealed')} testID="ai-library-repealed" /> : null}
          {linkOnly ? <Badge tone="warning" icon={Link2} label={t('ai.law.linkOnly')} testID="ai-library-link-only" /> : null}
        </View>
      </View>
      {repealLine ? <Notice tone="warning" message={repealLine} testID="ai-library-repeal-line" /> : null}
      {linkOnly ? (
        <Notice tone="warning" message={t('ai.law.linkOnlyHint', { title: data.title })} testID="ai-library-link-only-note" />
      ) : (
        <Notice message={t('ai.library.notice')} testID="ai-library-notice" />
      )}

      <Card padding="lg">
        <DetailRows
          items={[
            { label: t('ai.library.citations'), value: data.citations.join(' · ') },
            { label: t('ai.library.caseNumber'), value: data.case_number },
            { label: t('ai.library.court'), value: data.court },
            { label: t('ai.library.bench'), value: data.bench },
            { label: t('ai.library.decidedOn'), value: data.decided_on ? formatDate(data.decided_on, i18n.language) : null },
            { label: t('ai.library.actNumber'), value: data.act_number && data.year ? t('ai.library.actNumberValue', { number: data.act_number, year: data.year }) : null },
            { label: t('ai.library.year'), value: data.act_number ? null : data.year },
            { label: t('ai.library.enactedOn'), value: data.enacted_on ? formatDate(data.enacted_on, i18n.language) : null },
            { label: t('ai.library.commencedOn'), value: data.commenced_on ? formatDate(data.commenced_on, i18n.language) : null },
            { label: t('ai.library.statusNote'), value: data.status_note },
            { label: t('ai.library.aliases'), value: data.aliases.join(' · ') },
            { label: t('ai.library.licence'), value: [data.license, data.attribution].filter(Boolean).join(' · ') },
          ]}
        />
        {data.source_url ? (
          <Button
            title={t('ai.library.officialSource')}
            variant="secondary"
            size="sm"
            icon={ExternalLink}
            onPress={() => void Linking.openURL(data.source_url!)}
            style={styles.alignStart}
            testID="ai-library-source"
          />
        ) : null}
      </Card>

      {data.summary ? (
        <Section title={t('ai.library.summary')}>
          <Text selectable>{data.summary}</Text>
        </Section>
      ) : null}

      {amendments.length > 0 && section === '' ? (
        <Section title={t('ai.law.amendments')} testID="ai-library-amendments">
          {amendments.map((amendment, index) => (
            <View key={`${index}:${amendment.title}`} style={[styles.section, index > 0 && styles.divider]}>
              <Text weight="semibold">{amendment.title}</Text>
              <Text variant="small">
                {[
                  amendment.effective_on ? t('ai.law.effectiveFrom', { date: formatDate(amendment.effective_on, i18n.language) }) : null,
                  amendment.sections.length > 0 ? t('ai.law.amendedSections', { sections: amendment.sections.join(', ') }) : null,
                  amendment.note,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          ))}
        </Section>
      ) : null}

      {body !== '' ? (
        <Section title={t('ai.law.judgmentText')} testID="ai-library-body">
          <Text selectable>{longBody && !fullText ? `${body.slice(0, BODY_PREVIEW)}…` : body}</Text>
          {longBody ? (
            <Button
              title={fullText ? t('ai.law.showLess') : t('ai.law.showMore')}
              variant="ghost"
              size="sm"
              onPress={() => setFullText(!fullText)}
              style={styles.alignStart}
              testID="ai-library-body-toggle"
            />
          ) : null}
          {data.body_truncated && (fullText || !longBody) ? <Text variant="caption">{t('ai.law.bodyTruncated')}</Text> : null}
        </Section>
      ) : null}

      {act && !linkOnly ? (
        <Section
          title={section ? t('ai.library.sectionTitle', { section }) : t('ai.library.sections', { count: data.sections_count })}
          testID="ai-library-sections"
        >
          {sectionMissing ? <Notice tone="warning" message={t('ai.library.sectionMissing', { section })} /> : null}
          {data.sections.map((item, index) => (
            <View key={`${index}:${item.number}`} style={[styles.section, index > 0 && styles.divider]} testID={`ai-library-section-${item.number}`}>
              <Text weight="semibold">{[t('ai.library.sectionNumber', { number: item.number }), item.heading].filter(Boolean).join(' — ')}</Text>
              {item.status && item.status !== 'in_force' ? <Badge tone="warning" label={t(`ai.law.sectionStatus.${item.status}`, { defaultValue: item.status })} style={styles.alignStart} /> : null}
              {item.effective_from || item.note ? (
                <Text variant="caption">
                  {[item.effective_from ? t('ai.law.effectiveFrom', { date: formatDate(item.effective_from, i18n.language) }) : null, item.note].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
              <Text selectable>{item.text}</Text>
            </View>
          ))}
          {section ? (
            <Button
              title={t('ai.library.allSections', { count: data.sections_count })}
              variant="ghost"
              size="sm"
              icon={ListTree}
              onPress={() => setSection('')}
              style={styles.alignStart}
              testID="ai-library-all"
            />
          ) : null}
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs + 2 },
  alignStart: { alignSelf: 'flex-start' },
  section: { gap: tokens.space.xs, paddingVertical: tokens.space.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
}));
