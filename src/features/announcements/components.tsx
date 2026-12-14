/**
 * Announcement cards (Phase 16): the dashboard card (the announcements that still need attention) and the card of one
 * announcement with its acknowledge / hide actions. Title and body are rendered as text nodes only.
 */
import { Link } from 'expo-router';
import { Check, ChevronRight, ExternalLink, EyeOff, Megaphone } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, BottomSheet, Button, Card, Notice, type Tone } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import type { AppRole } from '@/features/shell/routes';
import { apiErrorText } from '@/lib/api/errorText';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { useAnnouncementActions, useAnnouncements } from './queries';
import { announcementRoutes } from './routes';
import { ANNOUNCEMENT_ERRORS, type Announcement, type AnnouncementPriority } from './types';

const PRIORITY_TONE: Record<AnnouncementPriority, Tone> = { low: 'neutral', normal: 'primary', high: 'warning', critical: 'danger' };

/** Marks unseen announcements as seen once they are on screen (one request per announcement). */
export function useMarkSeen(items: Announcement[] | undefined) {
  const { seen } = useAnnouncementActions();
  const sent = useRef(new Set<string>());
  const mutate = seen.mutate;
  useEffect(() => {
    for (const item of items ?? []) {
      if (item.seen_at || sent.current.has(item.uuid)) continue;
      sent.current.add(item.uuid);
      mutate(item.uuid);
    }
  }, [items, mutate]);
}

/** One announcement: type, priority, title, body and its actions (acknowledge when asked, hide when allowed). */
export function AnnouncementCard({ item, compact = false }: { item: Announcement; compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const { acknowledge, dismiss } = useAnnouncementActions();
  const needsAck = item.requires_acknowledgement && !item.acknowledged_at;
  const pendingAck = acknowledge.isPending && acknowledge.variables === item.uuid;
  const pendingDismiss = dismiss.isPending && dismiss.variables === item.uuid;
  const failure =
    (acknowledge.variables === item.uuid ? apiErrorText(acknowledge.error, t, 'announcements', ANNOUNCEMENT_ERRORS) : null) ??
    (dismiss.variables === item.uuid ? apiErrorText(dismiss.error, t, 'announcements', ANNOUNCEMENT_ERRORS) : null);
  const english = i18n.language.startsWith('hi') && item.content_locale === 'en';

  return (
    <Card padding="lg" style={styles.card} testID={`announcement-${item.uuid}`}>
      <View style={styles.badges}>
        <Badge label={item.type_label} tone="accent" icon={Megaphone} />
        {item.priority === 'high' || item.priority === 'critical' ? <Badge label={t(`announcements.priority.${item.priority}`)} tone={PRIORITY_TONE[item.priority]} /> : null}
        {item.acknowledged_at ? <Badge label={t('announcements.acknowledged')} tone="success" icon={Check} testID={`announcement-acknowledged-${item.uuid}`} /> : null}
      </View>
      <Text variant="heading" accessibilityRole="header">
        {item.title}
      </Text>
      <Text numberOfLines={compact ? 4 : undefined}>{item.body}</Text>
      <Text variant="caption">
        {[item.published_at ? t('announcements.published', { date: formatDateTime(item.published_at, i18n.language) }) : null, english ? t('announcements.englishOnly') : null]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <AnnouncementLink item={item} />
      {needsAck ? <Notice tone="warning" message={t('announcements.ackRequired')} /> : null}
      {failure ? (
        <View accessibilityLiveRegion="polite">
          <Notice tone="danger" message={failure} testID={`announcement-error-${item.uuid}`} />
        </View>
      ) : null}
      {needsAck || item.dismissible ? (
        <View style={styles.actions}>
          {needsAck ? (
            <Button title={t('announcements.acknowledge')} icon={Check} size="sm" loading={pendingAck} onPress={() => acknowledge.mutate(item.uuid)} testID={`announcement-ack-${item.uuid}`} />
          ) : null}
          {item.dismissible ? (
            <Button
              title={t('announcements.dismiss')}
              icon={EyeOff}
              size="sm"
              variant="secondary"
              loading={pendingDismiss}
              onPress={() => dismiss.mutate(item.uuid)}
              testID={`announcement-dismiss-${item.uuid}`}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

/**
 * Phase 18: the announcement's link button. Only https links, and never on a promotion: a promotion may advertise plans, and the
 * app must not send anyone to an outside payment page (Phase 17, D9).
 */
export function AnnouncementLink({ item }: { item: Announcement }) {
  const { t } = useTranslation();
  const link = item.link;
  if (!link || item.type === 'promotion' || !/^https:\/\//i.test(link.url)) return null;
  return (
    <Button
      title={link.label}
      size="sm"
      variant="secondary"
      icon={ExternalLink}
      accessibilityLabel={t('announcements.link', { label: link.label })}
      onPress={() => void Linking.openURL(link.url)}
      style={styles.link}
      testID={`announcement-link-${item.uuid}`}
    />
  );
}

/** Phase 18: an unseen popup announcement opens once in a sheet; closing it marks it seen. */
function AnnouncementPopup({ items }: { items: Announcement[] }) {
  const { t } = useTranslation();
  const [closed, setClosed] = useState<string[]>([]);
  const { seen } = useAnnouncementActions();
  const item = items.find((entry) => entry.placement === 'popup' && !entry.seen_at && !closed.includes(entry.uuid));
  if (!item) return null;
  const close = () => {
    setClosed((current) => [...current, item.uuid]);
    seen.mutate(item.uuid);
  };
  return (
    <BottomSheet visible onClose={close} title={item.title} testID="announcement-popup" footer={<Button title={t('announcements.close')} variant="secondary" block onPress={close} testID="announcement-popup-done" />}>
      <Text>{item.body}</Text>
      <AnnouncementLink item={item} />
    </BottomSheet>
  );
}

/** Dashboard: up to two live announcements (banners first) and a link to all of them, plus an unseen popup. Nothing while loading, on failure or when empty. */
export function DashboardAnnouncements({ role }: { role: AppRole }) {
  const { t } = useTranslation();
  const query = useAnnouncements();
  const all = query.data ?? [];
  const items = all.filter((item) => item.placement !== 'popup').sort((a, b) => Number(b.placement === 'banner') - Number(a.placement === 'banner'));
  const shown = items.slice(0, 2);
  useMarkSeen(shown.length > 0 ? shown : undefined);
  if (shown.length === 0) return <AnnouncementPopup items={all} />;
  return (
    <View style={styles.list} testID="dashboard-announcements">
      <AnnouncementPopup items={all} />
      {shown.map((item) => (
        <AnnouncementCard key={item.uuid} item={item} compact />
      ))}
      {items.length > shown.length ? (
        <Link href={announcementRoutes(role).home} asChild>
          <Button title={t('announcements.viewAll', { count: items.length })} variant="ghost" size="sm" iconRight={ChevronRight} testID="announcements-view-all" />
        </Link>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { gap: tokens.space.sm },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
    list: { gap: tokens.space.sm },
    link: { alignSelf: 'flex-start' },
  }),
);
