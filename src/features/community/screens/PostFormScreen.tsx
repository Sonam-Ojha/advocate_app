/**
 * New or edited community post (Phase 14). The guidelines are shown first; the author must
 * confirm that the post identifies no client or case (the switch is required), and the server's
 * `community_confidential` refusal (a CNR, phone number or email found) is shown as it is.
 */
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { FileText, ImageIcon, Send, ShieldAlert, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Text } from '@/components/Text';
import { Button, Card, Notice, TextField, useToast } from '@/components/ui';
import { pickDocuments, pickImages } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { ToggleRow } from '@/features/finance/components';
import { ChoiceChips, QueryState, practiceStyles } from '@/features/practice/components';
import { ApiError } from '@/lib/api/client';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { useCommunityOverview, usePost, useSavePost } from '../queries';
import { communityRoutes } from '../routes';
import { POST_KINDS, type CommunityPost, type PostKind } from '../types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

/** The server's refusal, with the kind of detail it found (cnr / phone / email) when it says so. */
export function postError(error: unknown, t: TFunction): { message: string; confidential: boolean; fields: Record<string, string[]> } | null {
  if (!error) return null;
  if (error instanceof ApiError) {
    if (error.code === 'community_confidential') {
      const found = typeof error.meta?.found === 'string' ? error.meta.found : null;
      return { message: error.message || t(`community.form.confidential.${found ?? 'generic'}`), confidential: true, fields: {} };
    }
    return { message: error.message, confidential: false, fields: error.errors ?? {} };
  }
  return { message: error instanceof Error ? error.message : t('practice.loadError'), confidential: false, fields: {} };
}

export function PostFormScreen({ mode }: { mode: 'new' | 'edit' }) {
  const { uuid: raw } = useLocalSearchParams<{ uuid?: string }>();
  const uuid = mode === 'edit' ? String(raw ?? '') : '';
  const post = usePost(uuid);
  const { t } = useTranslation();
  if (mode === 'edit' && !post.data) {
    return (
      <SafeAreaView style={styles.safe} edges={['left', 'right']}>
        <Stack.Screen options={{ title: t('community.form.editTitle') }} />
        <View style={styles.content}>
          <QueryState isPending={post.isPending} isError={post.isError} error={post.error} retrying={post.isFetching} skeleton="form" onRetry={() => void post.refetch()} />
        </View>
      </SafeAreaView>
    );
  }
  return <PostForm key={uuid || 'new'} existing={mode === 'edit' ? (post.data ?? null) : null} />;
}

function PostForm({ existing }: { existing: CommunityPost | null }) {
  const { t } = useTranslation();
  const toast = useToast();
  const layout = useDeviceLayout();
  const overview = useCommunityOverview();
  const save = useSavePost(existing?.uuid ?? null);
  const [category, setCategory] = useState(existing?.category?.slug ?? '');
  const [kind, setKind] = useState<PostKind>(existing?.kind ?? 'discussion');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [tried, setTried] = useState(false);
  const limits = overview.data?.limits ?? { max_title: 150, max_body: 10000, max_comment: 2000, max_files: 4 };
  const categories = overview.data?.categories ?? [];
  const failure = postError(save.error, t);
  const field = (name: string) => failure?.fields[name]?.[0];

  const submit = () => {
    setTried(true);
    if (!confirmed || !category) return;
    save.mutate(
      { input: { category, kind, title: title.trim(), body: body.trim(), no_client_details: confirmed }, files },
      { onSuccess: (saved) => { toast.show({ message: t('ux.toast.saved'), tone: 'success' }); if (existing) router.back();
          else router.replace(communityRoutes.post(saved.uuid));
        } },
    );
  };

  const addFiles = (picked: PickedFile[] | null) => {
    if (!picked) return;
    setFiles((current) => [...current, ...picked].slice(0, limits.max_files));
  };

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: existing ? t('community.form.editTitle') : t('community.form.newTitle') }} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
            <Notice
              tone="warning"
              title={t('community.form.guidelinesTitle')}
              message={overview.data?.guidelines.text || t('community.form.guidelinesFallback')}
              testID="community-guidelines"
            />
            <Card style={styles.gap}>
              {categories.length > 0 ? (
                <ChoiceChips<string>
                  label={t('community.category')}
                  value={category}
                  onChange={setCategory}
                  options={categories.map((item) => ({ value: item.slug, label: item.name }))}
                  error={tried && !category ? t('community.form.categoryRequired') : field('category')}
                  testID="post-category"
                />
              ) : (
                <QueryState isPending={overview.isPending} isError={overview.isError} error={overview.error} retrying={overview.isFetching} skeleton="form" onRetry={() => void overview.refetch()} />
              )}
              <ChoiceChips<PostKind>
                label={t('community.kind')}
                value={kind}
                onChange={setKind}
                options={POST_KINDS.map((value) => ({ value, label: t(`community.kinds.${value}`) }))}
                testID="post-kind"
              />
              <TextField label={t('community.form.title')} value={title} onChangeText={setTitle} maxLength={limits.max_title} error={field('title')} testID="post-title" />
              <TextField
                label={t('community.form.body')}
                value={body}
                onChangeText={setBody}
                multiline
                maxLength={limits.max_body}
                hint={t('community.form.bodyHint')}
                error={field('body')}
                style={practiceStyles.multiline}
                testID="post-body"
              />
              {existing ? null : (
                <View style={styles.gap}>
                  <View style={styles.row}>
                    <Button title={t('chat.composer.photos')} size="sm" variant="secondary" icon={ImageIcon} disabled={files.length >= limits.max_files} onPress={async () => {
                      const outcome = await pickImages(Math.max(1, limits.max_files - files.length)).catch(() => null);
                      addFiles(outcome && 'files' in outcome ? outcome.files : null);
                    }} />
                    <Button title={t('chat.composer.documents')} size="sm" variant="secondary" icon={FileText} disabled={files.length >= limits.max_files} onPress={async () => addFiles(await pickDocuments().catch(() => null))} />
                  </View>
                  <Text variant="caption">{t('community.form.filesHint', { count: limits.max_files })}</Text>
                  {files.map((file, index) => (
                    <View key={`${file.uri}-${index}`} style={styles.file}>
                      <Text variant="small" numberOfLines={1} style={styles.flex}>
                        {file.name}
                      </Text>
                      <Pressable accessibilityRole="button" accessibilityLabel={t('chat.composer.removeFile', { name: file.name })} onPress={() => setFiles((current) => current.filter((_, i) => i !== index))} hitSlop={8}>
                        <X size={16} color={c.muted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
              <ToggleRow
                label={t('community.form.noClientDetails')}
                description={t('community.form.noClientDetailsHint')}
                value={confirmed}
                onChange={setConfirmed}
                error={tried && !confirmed ? t('community.form.noClientDetailsRequired') : field('no_client_details')}
                testID="no-client-details"
              />
              {failure ? (
                <View accessibilityLiveRegion="assertive">
                  <Notice
                    tone="danger"
                    title={failure.confidential ? t('community.form.confidentialTitle') : undefined}
                    message={failure.message}
                    testID={failure.confidential ? 'community-confidential' : 'post-error'}
                  />
                </View>
              ) : null}
              <Button
                title={existing ? t('community.form.save') : t('community.form.publish')}
                icon={failure?.confidential ? ShieldAlert : Send}
                loading={save.isPending}
                disabled={!confirmed}
                onPress={submit}
                block
                testID="publish-post"
              />
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  flex: { flex: 1, minWidth: 0 },
  content: { padding: tokens.space.md, alignItems: 'center' },
  column: { width: '100%', gap: tokens.space.md },
  gap: { gap: tokens.space.sm + 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  file: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, padding: tokens.space.sm, borderRadius: tokens.radius.control, backgroundColor: c.surfaceMuted },
}));
