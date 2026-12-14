/** Chat settings (Phase 14): who sees my last seen, read receipts, and the people I blocked. */
import { Stack } from 'expo-router';
import { ShieldOff } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice } from '@/components/ui';
import { ToggleRow } from '@/features/finance/components';
import { ChoiceChips, QueryState, Section } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { Initials } from '../components';
import { useBlockActions, useBlocks, useChatSettings, useSaveChatSettings } from '../queries';
import type { LastSeenVisibility } from '../types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

export function ChatSettingsScreen() {
  const { t } = useTranslation();
  const layout = useDeviceLayout();
  const settings = useChatSettings();
  const save = useSaveChatSettings();
  const blocks = useBlocks();
  const { unblock } = useBlockActions();
  const data = settings.data;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: t('chat.settings.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          {!data ? (
            <QueryState isPending={settings.isPending} isError={settings.isError} error={settings.error} retrying={settings.isFetching} skeleton="detail" onRetry={() => void settings.refetch()} />
          ) : (
            <Section title={t('chat.settings.privacy')} testID="chat-privacy">
              <View style={styles.gap}>
                <ChoiceChips<LastSeenVisibility>
                  label={t('chat.settings.lastSeen')}
                  value={data.last_seen_visibility}
                  onChange={(value) => save.mutate({ last_seen_visibility: value })}
                  hint={t('chat.settings.lastSeenHint')}
                  options={(['everyone', 'contacts', 'nobody'] as LastSeenVisibility[]).map((value) => ({ value, label: t(`chat.settings.lastSeenOptions.${value}`) }))}
                  testID="last-seen"
                />
                <ToggleRow
                  label={t('chat.settings.readReceipts')}
                  description={t('chat.settings.readReceiptsHint')}
                  value={data.read_receipts}
                  onChange={(value) => save.mutate({ read_receipts: value })}
                  testID="read-receipts"
                />
                {save.error ? <Notice tone="danger" message={save.error instanceof Error ? save.error.message : t('practice.loadError')} /> : null}
              </View>
            </Section>
          )}
          <Section title={t('chat.settings.blocked')} testID="blocked-people">
            {blocks.data?.items.length === 0 ? <Text variant="small">{t('chat.settings.noBlocked')}</Text> : null}
            {blocks.data?.items.map((person) => (
              <View key={person.uuid} style={styles.row}>
                <Initials text={person.initials} size={36} />
                <Text weight="medium" style={styles.flex}>
                  {person.name}
                </Text>
                <Button title={t('chat.settings.unblock')} size="sm" variant="secondary" icon={ShieldOff} onPress={() => unblock.mutate(person.uuid)} />
              </View>
            ))}
          </Section>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  content: { padding: tokens.space.md, alignItems: 'center' },
  column: { width: '100%', gap: tokens.space.md },
  gap: { gap: tokens.space.sm + 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget + 8 },
  flex: { flex: 1, minWidth: 0 },
}));
