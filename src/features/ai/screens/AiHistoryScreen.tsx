import { Stack, router } from 'expo-router';
import { Briefcase, ChevronRight, FileText, MessageCircle, MessagesSquare, SearchX, SquarePen, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Card, EmptyState, IconTile, SearchBar } from '@/components/ui';
import type { Tone } from '@/components/ui/tones';
import { formatDateTime } from '@/features/dashboard/format';
import { ChoiceChips, Pager, QueryState, practiceStyles as s, ClearFiltersButton } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { AiAvailabilityNotice, AiAvatar, AiDisclaimer, ConsentCard, UsageMeter } from '../components';
import { uiAiLanguage } from '../format';
import { useAiConversations, useAiStatus } from '../queries';
import { aiRoutes } from '../routes';
import type { AiConversation, AiConversationKind } from '../types';

type KindFilter = '' | AiConversationKind;

const c = tokens.color;

const KIND_LOOK: Record<AiConversationKind, { icon: LucideIcon; tone: Tone }> = {
  general: { icon: MessageCircle, tone: 'primary' },
  case: { icon: Briefcase, tone: 'accent' },
  document: { icon: FileText, tone: 'warning' },
};

/** "Case title" / "Document title · case" under a conversation of that kind. */
function contextLine(conversation: AiConversation): string | null {
  const context = conversation.context;
  if (!context) return null;
  if (context.document) return context.document.title;
  if (context.case) return [context.case.title, context.case.case_number].filter(Boolean).join(' · ');
  return null;
}

/**
 * Legal AI history (/advocate/ai/history, 2026-12-23): opened from the history button in the chat's header.
 * A "New chat" button, the past chats with search and a kind filter, the provider notices and the usage.
 * Tablets put the status beside the list.
 */
export function AiHistoryScreen() {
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
  const appLanguage = uiAiLanguage(i18n.language);

  const newChat: ReactNode = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('ai.home.new')}
      accessibilityState={{ disabled: !canStart }}
      disabled={!canStart}
      onPress={() => router.push(aiRoutes.home)}
      style={({ pressed }) => [styles.newChat, pressed && styles.rowPressed, !canStart && styles.off]}
      testID="ai-new-conversation"
    >
      <AiAvatar size={40} />
      <Text weight="semibold" style={s.flex}>
        {t('ai.home.new')}
      </Text>
      <SquarePen size={20} color={c.primary} />
    </Pressable>
  );

  const notices: ReactNode = (
    <>
      <QueryState isPending={status.isPending} isError={status.isError} error={status.error} retrying={status.isFetching} onRetry={() => void status.refetch()} />
      {statusData ? <AiAvailabilityNotice status={statusData} /> : null}
      {statusData ? <ConsentCard status={statusData} allowWithdraw /> : null}
    </>
  );

  const usage: ReactNode = statusData ? <UsageMeter status={statusData} /> : null;
  const hasItems = Boolean(data && data.items.length > 0);

  const listColumn: ReactNode = (
    <View style={styles.section}>
      {hasItems || filtered ? (
        <>
          <SearchBar label={t('ai.home.search')} placeholder={t('ai.home.searchPlaceholder')} value={search} onChangeText={setSearch} autoCorrect={false} returnKeyType="search" testID="ai-search" />
          <ChoiceChips<KindFilter>
            label={t('ai.home.kindFilter')}
            hideLabel
            scrollable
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
        </>
      ) : null}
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
            {data.items.map((conversation, index) => {
              const itemKind = conversation.kind ?? 'general';
              const look = KIND_LOOK[itemKind];
              const context = contextLine(conversation);
              return (
                <Pressable
                  key={conversation.uuid}
                  accessibilityRole="link"
                  accessibilityLabel={conversation.title}
                  onPress={() => router.push(aiRoutes.conversation(conversation.uuid))}
                  style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.rowPressed]}
                  testID={`ai-conversation-${conversation.uuid}`}
                >
                  <IconTile icon={look.icon} tone={look.tone} />
                  <View style={styles.rowBody}>
                    <Text weight="semibold" numberOfLines={2}>
                      {conversation.title}
                    </Text>
                    {context ? (
                      <Text variant="small" numberOfLines={1}>
                        {context}
                      </Text>
                    ) : null}
                    <View style={styles.meta}>
                      <Text variant="caption" weight="medium" tone="primary" testID={`ai-conversation-kind-${conversation.uuid}`}>
                        {t(`ai.kinds.${itemKind}`)}
                      </Text>
                      {/* Only a language fixed to other than the app's is worth a badge. */}
                      {conversation.language !== 'auto' && conversation.language !== appLanguage ? <Badge tone="neutral" label={t(`ai.languages.${conversation.language}`)} /> : null}
                      <Text variant="caption">
                        {[
                          t('ai.home.messages', { count: conversation.message_count }),
                          conversation.last_message_at ? formatDateTime(conversation.last_message_at, i18n.language) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={18} color={c.muted} />
                </Pressable>
              );
            })}
          </Card>
        )
      ) : null}
      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </View>
  );

  return (
    <Screen
      testID="ai-history"
      refreshing={list.isRefetching || status.isRefetching}
      onRefresh={() => {
        void list.refetch();
        void status.refetch();
      }}
    >
      <Stack.Screen options={{ title: t('ai.history.title') }} />
      {wide ? (
        <View style={styles.columns} testID="ai-columns-two">
          <View style={styles.side}>
            {newChat}
            {notices}
            {usage}
            <AiDisclaimer />
          </View>
          <View style={styles.main}>{listColumn}</View>
        </View>
      ) : (
        <View style={styles.stack} testID="ai-columns-single">
          {newChat}
          {notices}
          {listColumn}
          {usage}
          <AiDisclaimer />
        </View>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => {
  return StyleSheet.create({
    columns: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
    stack: { gap: tokens.space.md },
    side: { flex: 2, minWidth: 0, gap: tokens.space.md },
    main: { flex: 3, minWidth: 0, gap: tokens.space.md },
    section: { gap: tokens.space.sm },
    newChat: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm + 4,
      padding: tokens.space.sm + 4,
      borderRadius: tokens.radius.card,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      boxShadow: tokens.shadow.card,
    },
    off: { opacity: 0.45 },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm + 6 },
    rowBody: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
    rowPressed: { backgroundColor: c.primarySoft },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm, marginTop: tokens.space.xxs },
  });
});
