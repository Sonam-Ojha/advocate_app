import { Link, Stack } from 'expo-router';
import { MessageSquarePlus, MessagesSquare, SearchX } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, TextField } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { ChoiceChips, LinkRow, Pager, QueryState, practiceStyles as s, ClearFiltersButton } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { AiAvailabilityNotice, AiDisclaimer, ConsentCard, UsageMeter } from '../components';
import { KindBadge } from '../grounding';
import { useAiConversations, useAiStatus } from '../queries';
import { aiRoutes } from '../routes';
import type { AiConversation, AiConversationKind } from '../types';
import { themedStyles } from '@/theme/themedStyles';

type KindFilter = '' | AiConversationKind;

/** "Case title" / "Document title · case" under a conversation of that kind. */
function contextLine(conversation: AiConversation): string | null {
  const context = conversation.context;
  if (!context) return null;
  if (context.document) return context.document.title;
  if (context.case) return [context.case.title, context.case.case_number].filter(Boolean).join(' · ');
  return null;
}

/**
 * Legal AI assistant home (/advocate/settings/ai): availability, the
 * external-provider notice, usage, and the conversations (newest first) with
 * search, a kind filter (Phase 10) and pages. Tablets put the status column
 * beside the list.
 */
export function AiHomeScreen() {
  const { t, i18n } = useTranslation();
  const layout = useDeviceLayout();
  const status = useAiStatus();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [kind, setKind] = useState<KindFilter>('');
  const [page, setPage] = usePage(`${q}|${kind}`);
  const list = useAiConversations({ search: q, kind, page });
  const data = list.data;
  const statusData = status.data;
  // General questions need the assistant; case and document questions only the local AI model.
  const canStart = !statusData || statusData.available || statusData.case_ai_available;
  const filtered = Boolean(q || kind);
  const clearFilters = () => {
    setSearch('');
    setKind('');
  };
  const wide = layout.columns > 1;

  const statusTop: ReactNode = (
    <>
      <AiDisclaimer />
      <QueryState isPending={status.isPending} isError={status.isError} error={status.error} retrying={status.isFetching} onRetry={() => void status.refetch()} />
      {statusData ? <AiAvailabilityNotice status={statusData} /> : null}
      {statusData ? <ConsentCard status={statusData} allowWithdraw /> : null}
    </>
  );
  const usage: ReactNode = statusData ? <UsageMeter status={statusData} /> : null;

  const listColumn: ReactNode = (
    <>
      <Link href={aiRoutes.newConversation} asChild>
        <Button title={t('ai.home.new')} icon={MessageSquarePlus} disabled={!canStart} testID="ai-new-conversation" />
      </Link>
      <Card>
        <TextField
          label={t('ai.home.search')}
          placeholder={t('ai.home.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          returnKeyType="search"
          testID="ai-search"
        />
        <ChoiceChips<KindFilter>
          label={t('ai.home.kindFilter')}
          value={kind}
          onChange={setKind}
          options={[
            { value: '', label: t('ai.home.kindAll') },
            { value: 'general', label: t('ai.kinds.general') },
            { value: 'case', label: t('ai.kinds.case') },
            { value: 'document', label: t('ai.kinds.document') },
          ]}
          testID="ai-kind-filter"
        />
      </Card>
      <QueryState isPending={list.isPending} isError={list.isError} error={list.error} retrying={list.isFetching} onRetry={() => void list.refetch()} />
      {data ? (
        data.items.length === 0 ? (
          <Card>
            {filtered ? (
              <EmptyState icon={SearchX} title={t('ai.home.noMatchesTitle')} description={t('ai.home.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
            ) : (
              <EmptyState icon={MessagesSquare} title={t('ai.home.emptyTitle')} description={t('ai.home.emptyDescription')} />
            )}
          </Card>
        ) : (
          <Card padding="none" style={s.listCard} testID="ai-conversations">
            {data.items.map((conversation, index) => (
              <LinkRow
                key={conversation.uuid}
                href={aiRoutes.conversation(conversation.uuid)}
                first={index === 0}
                label={conversation.title}
                testID={`ai-conversation-${conversation.uuid}`}
              >
                <Text weight="semibold" numberOfLines={2}>
                  {conversation.title}
                </Text>
                {contextLine(conversation) ? (
                  <Text variant="small" numberOfLines={1}>
                    {contextLine(conversation)}
                  </Text>
                ) : null}
                <View style={s.wrapRow}>
                  <KindBadge kind={conversation.kind ?? 'general'} testID={`ai-conversation-kind-${conversation.uuid}`} />
                  <Badge tone="primary" label={t(`ai.languages.${conversation.language}`)} />
                  <Text variant="caption">
                    {[
                      t('ai.home.messages', { count: conversation.message_count }),
                      conversation.last_message_at ? formatDateTime(conversation.last_message_at, i18n.language) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              </LinkRow>
            ))}
          </Card>
        )
      ) : null}
      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </>
  );

  return (
    <Screen
      testID="ai-home"
      refreshing={list.isRefetching || status.isRefetching}
      onRefresh={() => {
        void list.refetch();
        void status.refetch();
      }}
    >
      <Stack.Screen options={{ title: t('ai.title') }} />
      <Text variant="small">{t('ai.home.description')}</Text>
      {wide ? (
        <View style={styles.row} testID="ai-columns-two">
          <View style={styles.side}>
            {statusTop}
            {usage}
          </View>
          <View style={styles.main}>{listColumn}</View>
        </View>
      ) : (
        <View style={styles.stack} testID="ai-columns-single">
          {statusTop}
          {listColumn}
          {usage}
        </View>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
  stack: { gap: tokens.space.md },
  side: { flex: 2, minWidth: 0, gap: tokens.space.md },
  main: { flex: 3, minWidth: 0, gap: tokens.space.md },
}));
