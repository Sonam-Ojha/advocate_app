/**
 * New chat (Phase 14): pick a contact (own clients, connections, chamber colleagues; clients see
 * their advocates). Advocates also reach New group, Discover groups and their group invitations.
 */
import { Stack, router } from 'expo-router';
import { Compass, MailPlus, MessageSquarePlus, SearchX, UsersRound } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Card, EmptyState, Notice, TextField } from '@/components/ui';
import { QueryState, LinkRow } from '@/features/practice/components';
import { useDebouncedValue } from '@/features/practice/hooks';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { Initials } from '../components';
import { presenceText } from '../format';
import { useContacts, useStartDirect } from '../queries';
import { chatRoutes, type ChatRole } from '../routes';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

export function NewChatScreen({ role }: { role: ChatRole }) {
  const { t, i18n } = useTranslation();
  const layout = useDeviceLayout();
  const routes = chatRoutes(role);
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim());
  const contacts = useContacts(q);
  const start = useStartDirect();
  const items = contacts.data?.items ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: t('chat.newChat') }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          {role === 'advocate' ? (
            <Card padding="none" style={styles.listCard}>
              <LinkRow href={routes.newGroup} first testID="new-group-link">
                <View style={styles.inline}>
                  <UsersRound size={20} color={c.primary} />
                  <Text weight="medium">{t('chat.groups.new')}</Text>
                </View>
              </LinkRow>
              <LinkRow href={routes.discoverGroups}>
                <View style={styles.inline}>
                  <Compass size={20} color={c.primary} />
                  <Text weight="medium">{t('chat.groups.discover')}</Text>
                </View>
              </LinkRow>
              <LinkRow href={routes.groupInvitations}>
                <View style={styles.inline}>
                  <MailPlus size={20} color={c.primary} />
                  <Text weight="medium">{t('chat.groups.invitations')}</Text>
                </View>
              </LinkRow>
            </Card>
          ) : null}
          <TextField label={t('chat.newChatSearch')} placeholder={t('chat.searchPlaceholder')} value={search} onChangeText={setSearch} autoCorrect={false} testID="contact-search" />
          {start.error ? <Notice tone="danger" message={start.error instanceof Error ? start.error.message : t('practice.loadError')} testID="start-error" /> : null}
          {!contacts.data ? (
            <QueryState isPending={contacts.isPending} isError={contacts.isError} error={contacts.error} retrying={contacts.isFetching} onRetry={() => void contacts.refetch()} />
          ) : items.length === 0 ? (
            <Card>
              <EmptyState
                icon={q ? SearchX : MessageSquarePlus}
                title={q ? t('chat.empty.searchTitle') : t('chat.contacts.emptyTitle')}
                description={role === 'advocate' ? t('chat.contacts.emptyAdvocate') : t('chat.contacts.emptyClient')}
              />
            </Card>
          ) : (
            <Card padding="none" style={styles.listCard} testID="contacts">
              {items.map((contact, index) => (
                <Pressable
                  key={contact.uuid}
                  accessibilityRole="button"
                  accessibilityLabel={t('chat.contacts.start', { name: contact.name })}
                  disabled={start.isPending}
                  onPress={() => start.mutate(contact.uuid, { onSuccess: (conversation) => router.replace(routes.conversation(conversation.uuid)) })}
                  style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
                  testID={`contact-${contact.uuid}`}
                >
                  <Initials text={contact.initials} size={40} />
                  <View style={styles.flex}>
                    <Text weight="medium" numberOfLines={1}>
                      {contact.name}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {presenceText(contact.presence, i18n.language, t) ?? t(`chat.roles.${contact.role}`)}
                    </Text>
                  </View>
                  <Badge label={t(`chat.contacts.relation.${contact.relation}`)} tone={contact.relation === 'client' ? 'accent' : 'primary'} />
                </Pressable>
              ))}
            </Card>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  content: { padding: tokens.space.md, alignItems: 'center' },
  column: { width: '100%', gap: tokens.space.md },
  listCard: { paddingVertical: tokens.space.xs, overflow: 'hidden' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget + 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  pressed: { backgroundColor: c.primarySoft },
  flex: { flex: 1, minWidth: 0 },
}));
