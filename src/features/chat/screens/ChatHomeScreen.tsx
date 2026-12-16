/**
 * Chat home (Phase 14): Chats / Groups / Community for advocates (clients: chats only), search
 * (conversations and messages), filters, inbox rows with unread badges, skeletons, empty states,
 * pull to refresh and pages. On tablets the list and the open conversation sit side by side.
 * The "New chat" (or "New group" / "New post") button floats at the bottom right.
 */
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Compass, Inbox, MailPlus, MessageSquarePlus, MessagesSquare, PenSquare, Plus, SearchX, Settings2, UsersRound } from 'lucide-react-native';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice, SearchBar, SegmentedControl } from '@/components/ui';
import { LoadState } from '@/components/ui/States';
import { communityRoutes } from '@/features/community/routes';
import { CommunityFeed } from '@/features/community/screens/CommunityFeed';
import { Pager } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';
import { bottomBarHeight } from '@/features/shell/fab';
import { usePublicConfig } from '@/features/system/queries';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { ChatHero, HeroPills, HeroSearch, type HeroTab } from '../ChatHero';
import { ConversationRow, SkeletonRows } from '../components';
import { previewText } from '../format';
import { markDelivered, sendHeartbeat, useGroupInvitations, useInbox, useMessageSearch } from '../queries';
import { chatRoutes, type ChatRole, type ChatSection } from '../routes';
import type { Conversation, InboxFilter } from '../types';
import { ConversationView } from './ConversationScreen';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;
const ADVOCATE_FILTERS: InboxFilter[] = ['all', 'unread', 'direct', 'case', 'group', 'archived'];
const CLIENT_FILTERS: InboxFilter[] = ['all', 'unread', 'direct', 'case', 'archived'];

/** Delivered ticks for the senders of what the inbox just showed (once per message). */
const deliveredSeen = new Set<string>();
function useDeliveredFromInbox(items: Conversation[] | undefined) {
  useEffect(() => {
    for (const conversation of items ?? []) {
      const last = conversation.last_message;
      if (!last || last.mine || conversation.unread_count <= 0 || deliveredSeen.has(last.uuid)) continue;
      deliveredSeen.add(last.uuid);
      void markDelivered(conversation.uuid, last.uuid);
    }
  }, [items]);
}

function sectionOf(value: string | undefined, role: ChatRole): ChatSection {
  if (role === 'advocate' && (value === 'groups' || value === 'community')) return value;
  return 'chats';
}

export function ChatHomeScreen({ role }: { role: ChatRole }) {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ tab?: string; c?: string }>();
  const layout = useDeviceLayout();
  const routes = chatRoutes(role);
  const config = usePublicConfig();
  const [section, setSection] = useState<ChatSection>(sectionOf(params.tab, role));
  const [selected, setSelected] = useState<string | null>(typeof params.c === 'string' ? params.c : null);
  const split = layout.columns > 1 && section !== 'community';

  // A link to another section (e.g. "Community" from More) switches the section.
  const paramSection = sectionOf(params.tab, role);
  const [lastParam, setLastParam] = useState(paramSection);
  if (paramSection !== lastParam) {
    setLastParam(paramSection);
    setSection(paramSection);
  }

  useEffect(() => {
    void sendHeartbeat();
  }, []);

  // The "+" of the hero: a new chat, group or post (tablets: a button in the list header).
  const action = useMemo(
    () =>
      section === 'community'
        ? { label: t('community.newPost'), icon: PenSquare, href: communityRoutes.newPost }
        : section === 'groups'
          ? { label: t('chat.groups.new'), icon: UsersRound, href: routes.newGroup }
          : { label: t('chat.newChat'), icon: Plus, href: routes.newChat },
    [section, t, routes.newChat, routes.newGroup],
  );
  const insets = useSafeAreaInsets();
  // Light status bar text over the dark hero while this screen is in front (phones).
  useFocusEffect(
    useCallback(() => {
      if (split) return undefined;
      setStatusBarStyle('light');
      return () => setStatusBarStyle('auto');
    }, [split]),
  );

  const changeSection = (next: ChatSection) => {
    setSection(next);
    router.setParams({ tab: next === 'chats' ? undefined : next });
  };

  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    void queryClient.invalidateQueries({ queryKey: section === 'community' ? ['community'] : ['chat'] }).finally(() => setRefreshing(false));
  };
  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.primary} colors={[c.primary]} />;

  const messagingOff = config.data?.features?.messaging === false;
  const communityOff = config.data?.features?.community === false;

  const sectionTabs: HeroTab<ChatSection>[] =
    role === 'advocate'
      ? [
          { value: 'chats', label: t('chat.sections.chats') },
          { value: 'groups', label: t('chat.sections.groups') },
          { value: 'community', label: t('chat.sections.community') },
        ]
      : [];

  // Tablets: the section switch above the list.
  const sections =
    role === 'advocate' ? (
      <SegmentedControl<ChatSection>
        label={t('chat.sections.label')}
        value={section}
        onChange={changeSection}
        options={sectionTabs}
        testID="chat-sections"
        scrollable
      />
    ) : null;

  const renderHero = (subtitle: string | undefined, below?: ReactNode) => (
    <ChatHero<ChatSection>
      tabs={sectionTabs}
      tab={section}
      onTab={changeSection}
      title={t(`chat.sections.${section}`)}
      subtitle={subtitle}
      actionLabel={action.label}
      actionIcon={action.icon}
      onAction={() => router.push(action.href)}
      onSettings={section === 'community' ? undefined : () => router.push(routes.settings)}
    >
      {below}
    </ChatHero>
  );

  const open = (uuid: string) => {
    if (split) setSelected(uuid);
    else router.push(routes.conversation(uuid));
  };

  const list =
    section === 'community' ? (
      communityOff ? (
        <Notice tone="info" message={t('community.off')} />
      ) : (
        <CommunityFeed />
      )
    ) : (
      <InboxList role={role} section={section} selected={split ? selected : null} onOpen={open} split={split} />
    );

  if (messagingOff) {
    return (
      <SafeAreaView style={styles.safe} edges={['left', 'right']}>
        <Stack.Screen options={{ title: t('chat.title') }} />
        <View style={styles.pad}>
          <Notice tone="info" message={t('chat.off')} testID="chat-off" />
        </View>
      </SafeAreaView>
    );
  }

  if (split) {
    return (
      <SafeAreaView style={styles.safe} edges={['left', 'right']} testID="chat-home">
        <Stack.Screen options={{ title: t('chat.title') }} />
        <View style={styles.split}>
          <View style={styles.splitList}>
            <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
              {sections}
              <View style={styles.headerButtons}>
                <Button title={t('chat.newChat')} size="sm" icon={MessageSquarePlus} onPress={() => router.push(section === 'groups' ? routes.newGroup : routes.newChat)} testID="new-chat-header" />
                <Button title={t('chat.settings.title')} size="sm" variant="secondary" icon={Settings2} onPress={() => router.push(routes.settings)} />
              </View>
              {list}
            </ScrollView>
          </View>
          <View style={styles.splitConversation}>
            {selected ? (
              <ConversationView key={selected} uuid={selected} role={role} embedded />
            ) : (
              <View style={styles.placeholder}>
                <EmptyState icon={MessagesSquare} title={t('chat.selectTitle')} description={t('chat.selectDescription')} />
              </View>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.safe} testID="chat-home">
      <Stack.Screen options={{ title: t('chat.title'), headerShown: false }} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomBarHeight(insets.bottom) + tokens.space.lg }}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        testID="chat-scroll"
      >
        {section === 'community' ? (
          <>
            {renderHero(t('chat.hero.community'))}
            <View style={[styles.body, { maxWidth: layout.contentMaxWidth }]}>{list}</View>
          </>
        ) : (
          <InboxList role={role} section={section} selected={null} onOpen={open} split={false} renderHero={renderHero} />
        )}
      </ScrollView>
    </View>
  );
}

/** Search, filters and the conversation list of the Chats or Groups section. */
function InboxList({
  role,
  section,
  selected,
  onOpen,
  split,
  renderHero,
}: {
  role: ChatRole;
  section: ChatSection;
  selected: string | null;
  onOpen: (uuid: string) => void;
  split: boolean;
  /** Phones: the search and the filters go into the dark hero, the rows sit on the page. */
  renderHero?: (subtitle: string | undefined, below: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation();
  const routes = chatRoutes(role);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');
  const q = useDebouncedValue(search.trim());
  const effectiveFilter: InboxFilter = section === 'groups' ? (filter === 'archived' ? 'archived' : 'group') : filter;
  const [page, setPage] = usePage(`${section}|${effectiveFilter}|${q}`);
  const inbox = useInbox({ filter: effectiveFilter, q, page });
  const hits = useMessageSearch(section === 'chats' ? q : '');
  const invitations = useGroupInvitations(role === 'advocate' && section === 'groups');
  useDeliveredFromInbox(inbox.data?.items);
  const data = inbox.data;
  const filters = role === 'advocate' ? ADVOCATE_FILTERS : CLIENT_FILTERS;
  const pendingInvitations = invitations.data?.items.length ?? 0;

  const emptyState = data && data.items.length === 0 ? (
    <Card>
      {q ? (
        <EmptyState icon={SearchX} title={t('chat.empty.searchTitle')} description={t('chat.empty.searchDescription')} />
      ) : section === 'groups' ? (
        <EmptyState
          icon={UsersRound}
          title={t('chat.empty.groupsTitle')}
          description={t('chat.empty.groupsDescription')}
          action={<Button title={t('chat.groups.discover')} variant="secondary" icon={Compass} onPress={() => router.push(routes.discoverGroups)} />}
        />
      ) : (
        <EmptyState
          icon={Inbox}
          title={t(`chat.empty.${filter === 'all' ? 'allTitle' : 'filterTitle'}`)}
          description={t(filter === 'all' ? (role === 'advocate' ? 'chat.empty.allDescription' : 'chat.empty.allDescriptionClient') : 'chat.empty.filterDescription')}
        />
      )}
    </Card>
  ) : null;

  if (renderHero) {
    const unreadChats = data?.unread.conversations ?? 0;
    const unreadItems = data?.items.filter((item) => item.unread_count > 0) ?? [];
    const subtitle = !data
      ? undefined
      : unreadChats === 1 && unreadItems.length === 1
        ? t('chat.hero.unreadFrom', { count: unreadItems[0].unread_count, name: unreadItems[0].title })
        : unreadChats > 0
          ? t('chat.hero.unreadChats', { count: unreadChats })
          : t('chat.hero.caughtUp');
    const pills =
      section === 'chats' ? (
        <HeroPills
          radio
          label={t('chat.filters.label')}
          testID="chat-filters"
          pills={filters.map((value) => ({
            key: value,
            label: t(`chat.filters.${value}`),
            count: value === 'unread' ? unreadChats : undefined,
            selected: value === filter,
            onPress: () => setFilter(value),
            testID: `chat-filter-${value}`,
          }))}
        />
      ) : (
        <HeroPills
          label={t('chat.sections.groups')}
          pills={[
            { key: 'discover', label: t('chat.groups.discover'), onPress: () => router.push(routes.discoverGroups), testID: 'discover-groups' },
            { key: 'invitations', label: t('chat.groups.invitations'), count: pendingInvitations, onPress: () => router.push(routes.groupInvitations), testID: 'group-invitations' },
          ]}
        />
      );
    return (
      <>
        {renderHero(
          subtitle,
          <>
            <HeroSearch
              label={section === 'groups' ? t('chat.groups.search') : t('chat.search')}
              placeholder={section === 'groups' ? t('chat.groups.search') : t('chat.search')}
              value={search}
              onChangeText={setSearch}
              testID="chat-search"
            />
            {pills}
          </>,
        )}
        <View style={styles.body}>
          {inbox.isError && !data ? (
            <LoadState isPending={false} isError error={inbox.error} retrying={inbox.isFetching} onRetry={() => void inbox.refetch()} errorTestID="inbox-error" />
          ) : null}

          {inbox.isPending && !data ? (
            <Card padding="none">
              <SkeletonRows />
            </Card>
          ) : null}

          {emptyState}
          {data && data.items.length > 0 ? (
            <View style={styles.airyList} testID="conversation-list">
              <RefreshableHint refreshing={inbox.isRefetching} />
              {data.items.map((conversation) => (
                <ConversationRow key={conversation.uuid} variant="airy" conversation={conversation} onPress={() => onOpen(conversation.uuid)} />
              ))}
            </View>
          ) : null}
          {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
          {section === 'chats' && q.length >= 2 && hits.data && hits.data.items.length > 0 ? (
            <View style={styles.gap} testID="message-hits">
              <Text variant="label" weight="semibold">
                {t('chat.searchMessages')}
              </Text>
              <Card padding="none" style={styles.listCard}>
                {hits.data.items.map((hit, index) => (
                  <Pressable
                    key={hit.message.uuid}
                    accessibilityRole="button"
                    onPress={() => onOpen(hit.conversation.uuid)}
                    style={({ pressed }) => [styles.hit, index > 0 && styles.divider, pressed && styles.pressed]}
                  >
                    <Text weight="medium" numberOfLines={1}>
                      {hit.conversation.title ?? t('chat.title')}
                    </Text>
                    <Text variant="small" numberOfLines={2}>
                      {previewText(hit.message, t, hit.conversation.type === 'group')}
                    </Text>
                  </Pressable>
                ))}
              </Card>
            </View>
          ) : null}
        </View>
      </>
    );
  }

  return (
    <View style={styles.gap}>
      <SearchBar
        label={section === 'groups' ? t('chat.groups.search') : t('chat.search')}
        placeholder={t('chat.searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        testID="chat-search"
      />
      {section === 'chats' ? (
        <FilterPills label={t('chat.filters.label')} value={filter} onChange={setFilter} options={filters.map((value) => ({ value, label: t(`chat.filters.${value}`) }))} />
      ) : (
        <View style={styles.headerButtons}>
          <Button title={t('chat.groups.discover')} size="sm" variant="secondary" icon={Compass} onPress={() => router.push(routes.discoverGroups)} testID="discover-groups" />
          <Button title={t('chat.groups.invitations')} size="sm" variant="secondary" icon={MailPlus} onPress={() => router.push(routes.groupInvitations)} testID="group-invitations" />
          {pendingInvitations > 0 ? <Badge tone="warning" label={t('chat.groups.pendingInvitations', { count: pendingInvitations })} testID="pending-group-invitations" /> : null}
        </View>
      )}

      {inbox.isError && !data ? (
        <LoadState isPending={false} isError error={inbox.error} retrying={inbox.isFetching} onRetry={() => void inbox.refetch()} errorTestID="inbox-error" />
      ) : null}

      {inbox.isPending && !data ? (
        <Card padding="none">
          <SkeletonRows />
        </Card>
      ) : null}

      {data ? (
        data.items.length === 0 ? (
          emptyState
        ) : (
          <Card padding="none" style={styles.listCard} testID="conversation-list">
            <RefreshableHint refreshing={inbox.isRefetching} />
            {data.items.map((conversation, index) => (
              <ConversationRow key={conversation.uuid} conversation={conversation} first={index === 0} selected={split && selected === conversation.uuid} onPress={() => onOpen(conversation.uuid)} />
            ))}
          </Card>
        )
      ) : null}
      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}

      {section === 'chats' && q.length >= 2 && hits.data && hits.data.items.length > 0 ? (
        <View style={styles.gap} testID="message-hits">
          <Text variant="label" weight="semibold">
            {t('chat.searchMessages')}
          </Text>
          <Card padding="none" style={styles.listCard}>
            {hits.data.items.map((hit, index) => (
              <Pressable
                key={hit.message.uuid}
                accessibilityRole="button"
                onPress={() => onOpen(hit.conversation.uuid)}
                style={({ pressed }) => [styles.hit, index > 0 && styles.divider, pressed && styles.pressed]}
              >
                <Text weight="medium" numberOfLines={1}>
                  {hit.conversation.title ?? t('chat.title')}
                </Text>
                <Text variant="small" numberOfLines={2}>
                  {previewText(hit.message, t, hit.conversation.type === 'group')}
                </Text>
              </Pressable>
            ))}
          </Card>
        </View>
      ) : null}
    </View>
  );
}

/** The inbox filters as one row of pills that scrolls sideways (a radio group for screen readers). */
function FilterPills({ label, value, options, onChange }: { label: string; value: InboxFilter; options: { value: InboxFilter; label: string }[]; onChange: (value: InboxFilter) => void }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.pills}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID="chat-filters"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected, selected }}
            onPress={() => onChange(option.value)}
            style={[styles.pill, selected && styles.pillOn]}
          >
            <Text variant="label" weight="semibold" style={{ color: selected ? c.primaryForeground : c.mutedStrong }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Pull-to-refresh replacement inside a card: a thin "Refreshing…" line while the inbox reloads. */
function RefreshableHint({ refreshing }: { refreshing: boolean }) {
  const { t } = useTranslation();
  if (!refreshing) return null;
  return (
    <View style={styles.refreshing}>
      <Text variant="caption" tone="primary">
        {t('chat.refreshing')}
      </Text>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  pad: { padding: tokens.space.md, gap: tokens.space.md, alignItems: 'center' },
  column: { width: '100%', gap: tokens.space.md },
  gap: { gap: tokens.space.sm + 4, width: '100%' },
  listCard: { paddingVertical: tokens.space.xs, overflow: 'hidden' },
  headerButtons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm, width: '100%' },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { minWidth: tokens.layout.touchTarget, minHeight: tokens.layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  split: { flex: 1, flexDirection: 'row' },
  splitList: { width: 380, maxWidth: '45%', borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: c.border },
  splitConversation: { flex: 1, minWidth: 0 },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: tokens.space.lg },
  hit: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm + 4, gap: tokens.space.xxs },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  pressed: { backgroundColor: c.primarySoft },
  refreshing: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.xs },
  body: { width: '100%', alignSelf: 'center', paddingHorizontal: tokens.space.sm, gap: tokens.space.md, marginTop: -tokens.space.sm },
  airyList: { gap: tokens.space.xxs },
  pills: { gap: tokens.space.sm, paddingVertical: 2 },
  pill: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm, borderRadius: 999, backgroundColor: c.surface, boxShadow: tokens.shadow.card },
  pillOn: { backgroundColor: c.primary },
}));
