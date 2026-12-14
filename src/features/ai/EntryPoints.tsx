/**
 * "Ask AI about this case / document" (Phase 10) on the advocate's case and
 * document screens. Shown only to advocates who may use the assistant
 * (`ai.assistant.use`) while the feature is on; when the local AI model is not
 * available the button stays disabled with the reason (case data never goes
 * to external providers).
 */
import { Link } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { tokens } from '@/theme/tokens';

import { useAiStatus } from './queries';
import { aiRoutes } from './routes';
import { themedStyles } from '@/theme/themedStyles';

/** Advocates may use the Legal AI assistant (Phase 09). */
const AI_PERMISSION = 'ai.assistant.use';

function AskAiButton({ target, label, testID }: { target: { case: string } | { document: string }; label: string; testID: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const allowed = Boolean(user?.permissions.includes(AI_PERMISSION));
  const status = useAiStatus(allowed);
  const data = status.data;
  if (!allowed || !data || data.reason === 'disabled') return null;
  const href = 'case' in target ? aiRoutes.newCaseConversation(target.case) : aiRoutes.newDocumentConversation(target.document);

  if (!data.case_ai_available) {
    return (
      <View style={styles.box}>
        <Button title={label} variant="secondary" size="sm" icon={Sparkles} disabled style={styles.alignStart} testID={testID} />
        <Text variant="caption" testID={`${testID}-unavailable`}>
          {t('ai.caseAi.unavailableShort')}
        </Text>
      </View>
    );
  }
  return (
    <Link href={href} asChild>
      <Button title={label} variant="secondary" size="sm" icon={Sparkles} style={styles.alignStart} testID={testID} />
    </Link>
  );
}

export function AskAiAboutCase({ caseUuid }: { caseUuid: string }) {
  const { t } = useTranslation();
  return <AskAiButton target={{ case: caseUuid }} label={t('ai.entry.case')} testID="ask-ai-case" />;
}

export function AskAiAboutDocument({ documentUuid }: { documentUuid: string }) {
  const { t } = useTranslation();
  return <AskAiButton target={{ document: documentUuid }} label={t('ai.entry.document')} testID="ask-ai-document" />;
}

const styles = themedStyles(() => StyleSheet.create({
  box: { gap: tokens.space.xs },
  alignStart: { alignSelf: 'flex-start' },
}));
