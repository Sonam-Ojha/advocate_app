/** An advocate's community profile (Phase 14): headline, counts, follow / unfollow. */
import { Stack, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, UserCheck, UserPlus } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, Notice } from '@/components/ui';
import { Initials } from '@/features/chat/components';
import { QueryState } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { useAdvocateProfile, useFollow } from '../queries';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

export function AdvocateProfileScreen() {
  const { t } = useTranslation();
  const { uuid: raw } = useLocalSearchParams<{ uuid: string }>();
  const uuid = String(raw ?? '');
  const layout = useDeviceLayout();
  const profile = useAdvocateProfile(uuid);
  const follow = useFollow(uuid);
  const data = profile.data;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: data?.name ?? t('community.profile') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          {!data ? (
            <QueryState isPending={profile.isPending} isError={profile.isError} error={profile.error} retrying={profile.isFetching} skeleton="detail" onRetry={() => void profile.refetch()} />
          ) : (
            <Card style={styles.card} testID="advocate-profile">
              <Initials text={data.initials} size={72} />
              <View style={styles.inline}>
                <Text variant="title">{data.name}</Text>
                {data.verified ? <BadgeCheck size={20} color={c.primary} accessibilityLabel={t('community.verified')} /> : null}
              </View>
              {data.headline || data.city ? <Text variant="small">{[data.headline, data.city].filter(Boolean).join(' · ')}</Text> : null}
              <View style={styles.stats}>
                {(['posts', 'followers', 'following'] as const).map((key) => (
                  <View key={key} style={styles.stat}>
                    <Text weight="semibold">{data[key]}</Text>
                    <Text variant="caption">{t(`community.stats.${key}`)}</Text>
                  </View>
                ))}
              </View>
              {data.me ? null : (
                <Button
                  title={data.followed_by_me ? t('community.following') : t('community.follow')}
                  icon={data.followed_by_me ? UserCheck : UserPlus}
                  variant={data.followed_by_me ? 'secondary' : 'primary'}
                  loading={follow.isPending}
                  onPress={() => follow.mutate(!data.followed_by_me)}
                  testID="follow"
                />
              )}
              {follow.error ? <Notice tone="danger" message={follow.error instanceof Error ? follow.error.message : t('practice.loadError')} /> : null}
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
  card: { alignItems: 'center', gap: tokens.space.sm + 4 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, flexWrap: 'wrap', justifyContent: 'center' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: tokens.space.lg },
  stat: { alignItems: 'center' },
}));
