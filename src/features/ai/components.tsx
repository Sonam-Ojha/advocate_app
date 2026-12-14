import { Bot, RotateCcw, ShieldAlert, Sparkles, User as UserIcon } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, Notice } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { ConfirmAction } from '@/features/practice/components';
import { tokens } from '@/theme/tokens';

import { actionLabel, aiRequestError, messageErrorText, usageLabel, usagePercent } from './format';
import { AnswerGrounding } from './grounding';
import { useAiConsent } from './queries';
import type { AiMessage, AiStatus, AiUsageWindow } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

type RichBlock = { kind: 'p'; lines: string[] } | { kind: 'ul' | 'ol'; items: string[] };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

/** Splits plain answer text into paragraphs and simple bullet / numbered lists (same rules as the web). */
export function richBlocks(text: string): RichBlock[] {
  const result: RichBlock[] = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    const last = result[result.length - 1];
    if (bullet || numbered) {
      const kind = bullet ? 'ul' : 'ol';
      const item = (bullet ?? numbered)![1];
      if (last && last.kind === kind) last.items.push(item);
      else result.push({ kind, items: [item] });
    } else if (line.trim() === '') {
      result.push({ kind: 'p', lines: [] });
    } else if (last && last.kind === 'p' && last.lines.length > 0) {
      last.lines.push(line);
    } else {
      result.push({ kind: 'p', lines: [line] });
    }
  }
  return result.filter((block) => (block.kind === 'p' ? block.lines.length > 0 : block.items.length > 0));
}

/** `**bold**` as nested semibold text; everything else stays plain text. */
function inline(text: string) {
  return text.split(/(\*\*[^*\n]+\*\*)/g).map((part, index) =>
    part.length > 4 && part.startsWith('**') && part.endsWith('**') ? (
      <Text key={index} weight="semibold">
        {part.slice(2, -2)}
      </Text>
    ) : (
      part
    ),
  );
}

/** Assistant answer: text nodes only (never HTML), with paragraphs, simple lists and bold. */
export function AiRichText({ text }: { text: string }) {
  return (
    <View style={styles.rich} testID="ai-rich-text">
      {richBlocks(text).map((block, index) =>
        block.kind === 'p' ? (
          <Text key={index} selectable>
            {inline(block.lines.join('\n'))}
          </Text>
        ) : (
          <View key={index} style={styles.list}>
            {block.items.map((item, i) => (
              <View key={i} style={styles.listItem}>
                <Text tone="muted">{block.kind === 'ul' ? '•' : `${i + 1}.`}</Text>
                <Text selectable style={styles.listText}>
                  {inline(item)}
                </Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

/** Short reminder of what the assistant is (and is not). Always shown. */
export function AiDisclaimer() {
  const { t } = useTranslation();
  return <Notice tone="info" title={t('ai.disclaimer.title')} message={t('ai.disclaimer.body')} testID="ai-disclaimer" />;
}

/** The external-provider notice is needed before messages may leave the platform. */
export function needsConsent(status: AiStatus | undefined): boolean {
  return Boolean(status && status.uses_external_provider && !status.external_consent_at);
}

/** Honest notice when the assistant cannot answer (`disabled`, `not_configured`, `consent_required`). */
export function AiAvailabilityNotice({ status }: { status: AiStatus }) {
  const { t } = useTranslation();
  if (status.available) return null;
  const reason = status.reason ?? 'not_configured';
  return (
    <Notice
      tone={reason === 'consent_required' ? 'info' : 'warning'}
      title={t('ai.unavailable.title')}
      message={t(`ai.unavailable.${reason}`)}
      testID="ai-unavailable"
    />
  );
}

/**
 * External-provider notice: which providers receive the messages, that no
 * practice data is sent automatically, and not to paste confidential client
 * information. Confirming once (POST /ai/consent) allows external providers;
 * `allowWithdraw` shows the withdraw control once confirmed.
 */
export function ConsentCard({ status, allowWithdraw = false }: { status: AiStatus; allowWithdraw?: boolean }) {
  const { t, i18n } = useTranslation();
  const consent = useAiConsent();
  const [understood, setUnderstood] = useState(false);
  const error = aiRequestError(consent.error, t, i18n.language);
  if (!status.uses_external_provider) return null;
  const providers = status.providers.filter((p) => p.external).map((p) => p.label);
  const list = providers.length > 0 ? providers.join(', ') : t('ai.consent.unknownProvider');

  if (status.external_consent_at) {
    if (!allowWithdraw) return null;
    return (
      <Card padding="lg" testID="ai-consent-given">
        <Text variant="small">{t('ai.consent.given', { date: formatDateTime(status.external_consent_at, i18n.language), providers: list })}</Text>
        {error ? <Notice tone="danger" message={error} /> : null}
        <ConfirmAction
          label={t('ai.consent.withdraw')}
          question={t('ai.consent.withdrawQuestion')}
          confirmLabel={t('ai.consent.withdrawConfirm')}
          variant="danger"
          pending={consent.isPending}
          onConfirm={() => consent.mutate(false)}
        />
      </Card>
    );
  }

  return (
    <Card padding="lg" testID="ai-consent">
      <View style={styles.headerRow}>
        <ShieldAlert size={20} color={c.warningStrong} />
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>
          {t('ai.consent.title')}
        </Text>
      </View>
      <Text>{t('ai.consent.providers', { providers: list })}</Text>
      <Text variant="small">{t('ai.consent.noPracticeData')}</Text>
      <Text variant="small" tone="warning">
        {t('ai.consent.confidential')}
      </Text>
      <View style={styles.switchRow}>
        <Text variant="label" style={styles.flex}>
          {t('ai.consent.checkbox')}
        </Text>
        <Switch
          value={understood}
          onValueChange={setUnderstood}
          accessibilityLabel={t('ai.consent.checkbox')}
          trackColor={{ true: c.primary, false: c.border }}
          testID="ai-consent-switch"
        />
      </View>
      {error ? <Notice tone="danger" message={error} /> : null}
      <Button
        title={t('ai.consent.accept')}
        disabled={!understood}
        loading={consent.isPending}
        onPress={() => consent.mutate(true)}
        testID="ai-consent-accept"
      />
    </Card>
  );
}

function UsageLine({ label, window, testID }: { label: string; window: AiUsageWindow; testID: string }) {
  const { t, i18n } = useTranslation();
  const percent = usagePercent(window);
  const text = usageLabel(window, t);
  return (
    <View style={styles.usage} testID={testID}>
      <View style={styles.between}>
        <Text variant="label">{label}</Text>
        <Text variant="small">{text}</Text>
      </View>
      {percent !== null ? (
        <View
          style={styles.track}
          accessibilityRole="progressbar"
          accessibilityLabel={label}
          accessibilityValue={{ min: 0, max: 100, now: percent, text }}
        >
          <View style={[styles.fill, percent >= 100 && styles.fillFull, { width: `${percent}%` }]} />
        </View>
      ) : null}
      {typeof window.remaining_requests === 'number' ? <Text variant="caption">{t('ai.usage.remaining', { count: window.remaining_requests })}</Text> : null}
      {(window.extra_requests ?? 0) > 0 ? <Text variant="caption">{t('ai.usage.extra', { count: window.extra_requests })}</Text> : null}
      {window.resets_at && percent !== null ? <Text variant="caption">{t('ai.usage.resets', { time: formatDateTime(window.resets_at, i18n.language) })}</Text> : null}
    </View>
  );
}

/** Today's (and this month's) requests against the user's limits; "no limit" when there is none. */
export function UsageMeter({ status }: { status: AiStatus }) {
  const { t } = useTranslation();
  return (
    <Card padding="lg" testID="ai-usage">
      <Text variant="label" weight="semibold" accessibilityRole="header">
        {t('ai.usage.title')}
      </Text>
      <UsageLine label={t('ai.usage.today')} window={status.usage.daily} testID="ai-usage-daily" />
      <UsageLine label={t('ai.usage.month')} window={status.usage.monthly} testID="ai-usage-monthly" />
    </Card>
  );
}

/** A user message: its text, or the translated prepared task (Phase 10) when it has none. */
export function questionText(message: Pick<AiMessage, 'content' | 'action' | 'params'>, t: TFunction): string {
  if (message.content) return message.content;
  return message.action ? actionLabel(message.action, message.params, t) : '';
}

/**
 * One message. The user's questions sit on the right; answers on the left
 * with the provider and a note when a fallback provider answered. A failed
 * answer shows the translated error and, for the latest one, "Try again".
 */
export function MessageBubble({ message, onRetry, retrying }: { message: AiMessage; onRetry?: () => void; retrying?: boolean }) {
  const { t, i18n } = useTranslation();
  const mine = message.role === 'user';
  const failed = message.status === 'failed';
  const time = formatDateTime(message.created_at, i18n.language);

  return (
    <View style={[styles.bubbleRow, mine && styles.bubbleRowMine]} testID={`ai-message-${message.uuid}`}>
      {mine ? null : (
        <View style={styles.avatar}>
          <Bot size={16} color={c.primary} />
        </View>
      )}
      <View style={[styles.bubble, mine ? styles.bubbleMine : failed ? styles.bubbleFailed : styles.bubbleAssistant]}>
        {failed ? (
          <>
            <Text weight="semibold" tone="danger">
              {t('ai.message.failed')}
            </Text>
            <Text variant="small" tone="danger" testID="ai-message-error">
              {messageErrorText(message.error_code, t)}
            </Text>
            {onRetry ? (
              <Button title={t('ai.message.retry')} variant="secondary" size="sm" icon={RotateCcw} loading={retrying} onPress={onRetry} style={styles.alignStart} testID="ai-retry" />
            ) : null}
          </>
        ) : (
          mine ? (
            <Text tone="inverse" selectable>
              {questionText(message, t)}
            </Text>
          ) : (
            <>
              <AiRichText text={message.content ?? ''} />
              <AnswerGrounding message={message} />
            </>
          )
        )}
        <View style={styles.meta}>
          {!mine && (message.provider === 'library' || message.provider_label) ? (
            <Text variant="caption" tone={failed ? 'danger' : 'muted'} testID="ai-message-provider">
              {message.provider === 'library' ? t('ai.message.providerLibrary') : t('ai.message.provider', { provider: message.provider_label })}
            </Text>
          ) : null}
          {!mine && message.used_fallback ? <Badge tone="warning" label={t('ai.message.fallback')} testID="ai-fallback" /> : null}
          {time ? (
            <Text variant="caption" tone={mine ? 'inverse' : 'muted'}>
              {time}
            </Text>
          ) : null}
        </View>
      </View>
      {mine ? (
        <View style={styles.avatar}>
          <UserIcon size={16} color={c.primary} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * The question on its way and the answer while it is written: the streamed
 * text (Phase 10) as it arrives, or "thinking" until the first words (and for
 * the plain JSON request).
 */
export function PendingTurn({ content, liveText, sourceCount = 0 }: { content: string; liveText?: string; sourceCount?: number }) {
  const { t } = useTranslation();
  const writing = Boolean(liveText);
  return (
    <>
      <View style={[styles.bubbleRow, styles.bubbleRowMine]} testID="ai-pending-question">
        <View style={[styles.bubble, styles.bubbleMine]}>
          <Text tone="inverse">{content}</Text>
        </View>
        <View style={styles.avatar}>
          <UserIcon size={16} color={c.primary} />
        </View>
      </View>
      <View style={styles.bubbleRow} accessibilityLiveRegion="polite" testID={writing ? 'ai-streaming' : 'ai-thinking'}>
        <View style={styles.avatar}>
          <Sparkles size={16} color={c.primary} />
        </View>
        {writing ? (
          <View style={[styles.bubble, styles.bubbleAssistant]}>
            <AiRichText text={liveText ?? ''} />
            <View style={styles.thinking}>
              <ActivityIndicator color={c.primary} size="small" />
              <Text variant="caption">{t('ai.message.writing')}</Text>
            </View>
          </View>
        ) : (
          <View style={[styles.bubble, styles.bubbleAssistant, styles.thinking]}>
            <ActivityIndicator color={c.primary} size="small" />
            <Text variant="small">{sourceCount > 0 ? t('ai.message.readingSources', { count: sourceCount }) : t('ai.message.thinking')}</Text>
          </View>
        )}
      </View>
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  rich: { gap: tokens.space.sm },
  list: { gap: tokens.space.xs },
  listItem: { flexDirection: 'row', gap: tokens.space.sm },
  listText: { flex: 1, minWidth: 0 },
  flex: { flex: 1, minWidth: 0 },
  alignStart: { alignSelf: 'flex-start' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.layout.touchTarget },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  usage: { gap: tokens.space.xs },
  track: { height: 8, borderRadius: tokens.radius.pill, backgroundColor: c.surfaceMuted, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: tokens.radius.pill, backgroundColor: c.primary },
  fillFull: { backgroundColor: c.danger },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: tokens.space.sm, maxWidth: '100%' },
  bubbleRowMine: { justifyContent: 'flex-end' },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: tokens.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.primarySoft,
  },
  bubble: { flexShrink: 1, maxWidth: '85%', gap: tokens.space.xs, padding: tokens.space.sm + 4, borderRadius: tokens.radius.card },
  bubbleMine: { backgroundColor: c.primary, borderBottomRightRadius: tokens.radius.sm },
  bubbleAssistant: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderBottomLeftRadius: tokens.radius.sm },
  bubbleFailed: { backgroundColor: c.dangerSoft, borderBottomLeftRadius: tokens.radius.sm },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm },
}));
