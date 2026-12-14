/** Community pieces (Phase 14): post card, author line, counters. Text is rendered as plain text. */
import { Bookmark, BadgeCheck, CheckCircle2, Heart, MessageCircle } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Card } from '@/components/ui';
import { Initials } from '@/features/chat/components';
import { inboxTime } from '@/features/chat/format';
import { tokens } from '@/theme/tokens';

import type { CommunityAuthor, CommunityPost } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

export function AuthorLine({ author, at, onOpen }: { author: CommunityAuthor | null; at: string | null; onOpen?: (uuid: string) => void }) {
  const { t, i18n } = useTranslation();
  const name = author?.name ?? t('community.formerMember');
  const content = (
    <>
      <Initials text={author?.initials ?? '?'} size={36} />
      <View style={styles.flex}>
        <View style={styles.inline}>
          <Text variant="label" weight="semibold" numberOfLines={1} style={styles.shrink}>
            {name}
          </Text>
          {author?.verified ? <BadgeCheck size={14} color={c.primary} accessibilityLabel={t('community.verified')} /> : null}
        </View>
        <Text variant="caption" numberOfLines={1}>
          {[author?.headline, author?.city, inboxTime(at, i18n.language, t)].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </>
  );
  if (!onOpen || !author) return <View style={styles.author}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('community.openProfile', { name })} onPress={() => onOpen(author.uuid)} style={styles.author} testID="open-author">
      {content}
    </Pressable>
  );
}

export function PostCard({ post, onPress }: { post: CommunityPost; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Card padding="none" style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${post.title}, ${t(`community.kinds.${post.kind}`)}`}
        onPress={onPress}
        style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}
        testID={`post-${post.uuid}`}
      >
        <AuthorLine author={post.author} at={post.created_at} />
        <View style={styles.badges}>
          <Badge label={t(`community.kinds.${post.kind}`)} tone={post.kind === 'question' ? 'warning' : post.kind === 'knowledge' ? 'accent' : 'primary'} />
          {post.category ? <Badge label={post.category.name} tone="neutral" /> : null}
          {post.answered ? <Badge label={t('community.answered')} tone="success" icon={CheckCircle2} /> : null}
        </View>
        <Text weight="semibold">{post.title}</Text>
        <Text variant="small" numberOfLines={3}>
          {post.body}
        </Text>
        <Counters post={post} />
      </Pressable>
    </Card>
  );
}

export function Counters({ post }: { post: Pick<CommunityPost, 'like_count' | 'comment_count' | 'liked' | 'bookmarked'> }) {
  const { t } = useTranslation();
  return (
    <View style={styles.counters} accessibilityLabel={t('community.counts', { likes: post.like_count, comments: post.comment_count })}>
      <View style={styles.inline}>
        <Heart size={14} color={post.liked ? c.danger : c.muted} fill={post.liked ? c.danger : 'transparent'} />
        <Text variant="caption">{post.like_count}</Text>
      </View>
      <View style={styles.inline}>
        <MessageCircle size={14} color={c.muted} />
        <Text variant="caption">{post.comment_count}</Text>
      </View>
      {post.bookmarked ? <Bookmark size={14} color={c.primary} fill={c.primary} /> : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
  author: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  card: { overflow: 'hidden' },
  cardBody: { padding: tokens.space.md, gap: tokens.space.sm },
  pressed: { backgroundColor: c.primarySoft },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs },
  counters: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md },
}));
