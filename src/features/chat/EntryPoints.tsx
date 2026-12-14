/**
 * "Message about this case" (Phase 14): opens (or creates) the case thread. Advocates go through
 * the selected practice; clients through their portal. The server decides who may open it.
 */
import { router } from 'expo-router';
import { MessagesSquare } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Notice } from '@/components/ui';
import { usePublicConfig } from '@/features/system/queries';
import { tokens } from '@/theme/tokens';

import { useCaseConversation } from './queries';
import { chatRoutes, type ChatRole } from './routes';

export function MessageAboutCase({ caseUuid, role }: { caseUuid: string; role: ChatRole }) {
  const { t } = useTranslation();
  const config = usePublicConfig();
  const open = useCaseConversation(role);
  if (config.data?.features?.messaging === false) return null;
  return (
    <View style={{ gap: tokens.space.sm }}>
      <Button
        title={t('chat.messageAboutCase')}
        icon={MessagesSquare}
        variant="secondary"
        loading={open.isPending}
        onPress={() => open.mutate(caseUuid, { onSuccess: (conversation) => router.push(chatRoutes(role).conversation(conversation.uuid)) })}
        testID="message-about-case"
      />
      {open.error ? <Notice tone="danger" message={open.error instanceof Error ? open.error.message : t('practice.loadError')} testID="case-chat-error" /> : null}
    </View>
  );
}
