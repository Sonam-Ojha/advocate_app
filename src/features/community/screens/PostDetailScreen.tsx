/**
 * A community post (Phase 14): the full text, files, like / bookmark, follow the author, comments
 * with one level of replies, accept an answer (the author of a question), edit / delete own
 * content and report. Everything is plain text.
 */
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Bookmark, CheckCircle2, FileText, Flag, Heart, MessageCircle, Pencil, Reply, Send, Trash2, UserCheck, UserPlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice, TextField, useToast } from '@/components/ui';
import { ReportSheet } from '@/features/chat/sheets';
import type { ReportSubject } from '@/features/chat/types';
import { openProtectedFile } from '@/features/documents/files';
import { formatBytes } from '@/features/documents/format';
import { ConfirmAction, QueryState } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { AuthorLine } from '../components';
import { useAdvocateProfile, useCommentActions, useComments, useCommunityOverview, useFollow, usePost, usePostActions } from '../queries';
import { communityRoutes } from '../routes';
import type { CommunityComment, CommunityPost } from '../types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

function errorText(error: unknown, fallback: string): string | null {
  if (!error) return null;
  return error instanceof Error ? error.message : fallback;
}

function FollowButton({ author }: { author: string }) {
  const { t } = useTranslation();
  const profile = useAdvocateProfile(author);
  const follow = useFollow(author);
  if (!profile.data || profile.data.me) return null;
  const following = profile.data.followed_by_me;
  return (
    <Button
      title={following ? t('community.following') : t('community.follow')}
      icon={following ? UserCheck : UserPlus}
      size="sm"
      variant={following ? 'secondary' : 'primary'}
      loading={follow.isPending}
      onPress={() => follow.mutate(!following)}
      testID="follow-author"
    />
  );
}

function CommentItem({
  comment,
  post,
  reply,
  onReply,
  onReport,
}: {
  comment: CommunityComment;
  post: CommunityPost;
  reply?: boolean;
  onReply?: () => void;
  onReport: () => void;
}) {
  const { t } = useTranslation();
  const actions = useCommentActions(post.uuid);
  const postActions = usePostActions(post.uuid);
  const accepted = post.accepted_comment === comment.uuid;
  const canAccept = post.mine && post.kind === 'question' && !reply && !comment.mine;
  return (
    <View style={[styles.comment, reply && styles.reply, accepted && styles.accepted]} testID={`comment-${comment.uuid}`}>
      <AuthorLine author={comment.author} at={comment.created_at} />
      {accepted ? <Badge label={t('community.acceptedAnswer')} tone="success" icon={CheckCircle2} /> : null}
      <Text selectable>{comment.body}</Text>
      {comment.edited ? <Text variant="caption">{t('community.edited')}</Text> : null}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={comment.liked ? t('community.unlike') : t('community.like')}
          accessibilityState={{ selected: comment.liked }}
          onPress={() => actions.like.mutate({ uuid: comment.uuid, on: !comment.liked })}
          style={styles.action}
        >
          <Heart size={16} color={comment.liked ? c.danger : c.muted} fill={comment.liked ? c.danger : 'transparent'} />
          <Text variant="caption">{comment.like_count}</Text>
        </Pressable>
        {onReply ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('community.reply')} onPress={onReply} style={styles.action} testID={`reply-${comment.uuid}`}>
            <Reply size={16} color={c.muted} />
            <Text variant="caption">{t('community.reply')}</Text>
          </Pressable>
        ) : null}
        {canAccept ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={accepted ? t('community.unaccept') : t('community.accept')}
            onPress={() => postActions.accept.mutate(accepted ? null : comment.uuid)}
            style={styles.action}
            testID={`accept-${comment.uuid}`}
          >
            <CheckCircle2 size={16} color={accepted ? c.success : c.muted} />
            <Text variant="caption">{accepted ? t('community.unaccept') : t('community.accept')}</Text>
          </Pressable>
        ) : null}
        {comment.mine ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('community.deleteComment')} onPress={() => actions.remove.mutate(comment.uuid)} style={styles.action}>
            <Trash2 size={16} color={c.muted} />
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={t('community.reportComment')} onPress={onReport} style={styles.action}>
            <Flag size={16} color={c.muted} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function PostDetailScreen() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { uuid: raw } = useLocalSearchParams<{ uuid: string }>();
  const uuid = String(raw ?? '');
  const layout = useDeviceLayout();
  const post = usePost(uuid);
  const comments = useComments(uuid);
  const overview = useCommunityOverview();
  const actions = usePostActions(uuid);
  const commentActions = useCommentActions(uuid);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<CommunityComment | null>(null);
  const [report, setReport] = useState<{ type: ReportSubject; id: string } | null>(null);
  const [fileError, setFileError] = useState(false);
  const data = post.data;
  const maxComment = overview.data?.limits.max_comment ?? 2000;

  const all = comments.data?.items ?? [];
  const top = all.filter((comment) => comment.parent === null);
  const repliesOf = (parent: string) => all.filter((comment) => comment.parent === parent);

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    commentActions.create.mutate(
      { body, parent: replyTo?.uuid ?? null },
      {
        onSuccess: () => {
          setText('');
          setReplyTo(null);
        },
      },
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: t('community.post') }} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
            {!data ? (
              post.isError ? (
                <Card>
                  <EmptyState icon={MessageCircle} title={t('community.notFoundTitle')} description={t('community.notFoundDescription')} />
                </Card>
              ) : (
                <QueryState isPending={post.isPending} isError={false} onRetry={() => void post.refetch()} />
              )
            ) : (
              <>
                <Card style={styles.gap} testID="post-detail">
                  <View style={styles.between}>
                    <View style={styles.flex}>
                      <AuthorLine author={data.author} at={data.created_at} onOpen={(author) => router.push(communityRoutes.advocate(author))} />
                    </View>
                    {data.author && !data.mine ? <FollowButton author={data.author.uuid} /> : null}
                  </View>
                  <View style={styles.badges}>
                    <Badge label={t(`community.kinds.${data.kind}`)} tone={data.kind === 'question' ? 'warning' : data.kind === 'knowledge' ? 'accent' : 'primary'} />
                    {data.category ? <Badge label={data.category.name} /> : null}
                    {data.answered ? <Badge label={t('community.answered')} tone="success" icon={CheckCircle2} /> : null}
                  </View>
                  {data.status === 'removed' ? <Notice tone="warning" message={data.removed_reason ?? t('community.removed')} /> : null}
                  <Text variant="heading" accessibilityRole="header">
                    {data.title}
                  </Text>
                  <Text selectable>{data.body}</Text>
                  {data.edited ? <Text variant="caption">{t('community.edited')}</Text> : null}
                  {data.attachments.map((file) => (
                    <Pressable
                      key={file.uuid}
                      accessibilityRole="button"
                      accessibilityLabel={t('chat.attachment.open', { name: file.name })}
                      onPress={() => {
                        setFileError(false);
                        openProtectedFile(`/community/files/${file.uuid}${file.kind === 'image' ? '' : '?download=1'}`, file.name).catch(() => setFileError(true));
                      }}
                      style={styles.file}
                    >
                      <FileText size={18} color={c.primary} />
                      <View style={styles.flex}>
                        <Text variant="label" numberOfLines={1}>
                          {file.name}
                        </Text>
                        <Text variant="caption">{file.size_bytes ? formatBytes(file.size_bytes, i18n.language) : ''}</Text>
                      </View>
                    </Pressable>
                  ))}
                  {fileError ? <Notice tone="danger" message={t('chat.attachment.openFailed')} /> : null}
                  <View style={styles.actions}>
                    <Button
                      title={`${data.like_count}`}
                      icon={Heart}
                      size="sm"
                      variant={data.liked ? 'primary' : 'secondary'}
                      accessibilityLabel={data.liked ? t('community.unlike') : t('community.like')}
                      onPress={() => actions.like.mutate(!data.liked)}
                      testID="like-post"
                    />
                    <Button
                      title={data.bookmarked ? t('community.bookmarked') : t('community.bookmark')}
                      icon={Bookmark}
                      size="sm"
                      variant={data.bookmarked ? 'primary' : 'secondary'}
                      onPress={() => actions.bookmark.mutate(!data.bookmarked)}
                      testID="bookmark-post"
                    />
                    {data.mine ? (
                      <Button title={t('community.edit')} icon={Pencil} size="sm" variant="secondary" onPress={() => router.push(communityRoutes.editPost(uuid))} testID="edit-post" />
                    ) : (
                      <Button title={t('community.report')} icon={Flag} size="sm" variant="ghost" onPress={() => setReport({ type: 'post', id: uuid })} testID="report-post" />
                    )}
                  </View>
                  {data.mine ? (
                    <ConfirmAction
                      label={t('community.delete')}
                      question={t('community.deleteConfirm')}
                      confirmLabel={t('community.delete')}
                      icon={Trash2}
                      variant="ghost"
                      pending={actions.remove.isPending}
                      onConfirm={() => actions.remove.mutate(undefined, { onSuccess: () => { toast.show({ message: t('ux.toast.deleted'), tone: 'success' }); router.replace(communityRoutes.feed); } })}
                    />
                  ) : null}
                  {errorText(actions.like.error ?? actions.bookmark.error ?? actions.accept.error ?? actions.remove.error, t('practice.loadError')) ? (
                    <Notice tone="danger" message={errorText(actions.like.error ?? actions.bookmark.error ?? actions.accept.error ?? actions.remove.error, t('practice.loadError')) ?? ''} />
                  ) : null}
                </Card>

                <Card style={styles.gap} testID="comments">
                  <Text variant="heading" accessibilityRole="header">
                    {t('community.comments', { count: data.comment_count })}
                  </Text>
                  {comments.isPending ? <QueryState isPending isError={false} onRetry={() => undefined} /> : null}
                  {top.length === 0 && !comments.isPending ? <Text variant="small">{t('community.noComments')}</Text> : null}
                  {top.map((comment) => (
                    <View key={comment.uuid} style={styles.thread}>
                      <CommentItem comment={comment} post={data} onReply={() => setReplyTo(comment)} onReport={() => setReport({ type: 'comment', id: comment.uuid })} />
                      {repliesOf(comment.uuid).map((child) => (
                        <CommentItem key={child.uuid} comment={child} post={data} reply onReport={() => setReport({ type: 'comment', id: child.uuid })} />
                      ))}
                    </View>
                  ))}
                </Card>
              </>
            )}
          </View>
        </ScrollView>
        {data && data.status !== 'removed' ? (
          <View style={styles.composer}>
            <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
              {replyTo ? (
                <View style={styles.replyBar}>
                  <Text variant="caption" tone="primary" style={styles.flex} numberOfLines={1}>
                    {t('community.replyingTo', { name: replyTo.author?.name ?? '' })}
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('chat.composer.cancelReply')} onPress={() => setReplyTo(null)} hitSlop={8}>
                    <X size={16} color={c.muted} />
                  </Pressable>
                </View>
              ) : null}
              {commentActions.create.error ? <Notice tone="danger" message={errorText(commentActions.create.error, t('practice.loadError')) ?? ''} testID="comment-error" /> : null}
              <View style={styles.composerRow}>
                <View style={styles.flex}>
                  <TextField label={t('community.addComment')} value={text} onChangeText={setText} multiline maxLength={maxComment} testID="comment-input" />
                </View>
                <Button title={t('community.send')} icon={Send} disabled={text.trim() === ''} loading={commentActions.create.isPending} onPress={submit} testID="send-comment" />
              </View>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
      <ReportSheet visible={report !== null} onClose={() => setReport(null)} subject={report} />
    </SafeAreaView>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  flex: { flex: 1, minWidth: 0 },
  content: { padding: tokens.space.md, alignItems: 'center' },
  column: { width: '100%', gap: tokens.space.md },
  gap: { gap: tokens.space.sm + 4 },
  between: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, flexWrap: 'wrap' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm },
  action: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, minHeight: tokens.layout.touchTarget - 8, paddingHorizontal: tokens.space.xs },
  file: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, padding: tokens.space.sm, borderRadius: tokens.radius.control, backgroundColor: c.surfaceMuted },
  thread: { gap: tokens.space.xs, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: tokens.space.sm },
  comment: { gap: tokens.space.xs, padding: tokens.space.xs, borderRadius: tokens.radius.control },
  reply: { marginLeft: tokens.space.lg, paddingLeft: tokens.space.sm, borderLeftWidth: 2, borderLeftColor: c.border },
  accepted: { backgroundColor: c.successSoft },
  composer: { padding: tokens.space.sm, backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, alignItems: 'center' },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: tokens.space.sm },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingHorizontal: tokens.space.sm },
}));
