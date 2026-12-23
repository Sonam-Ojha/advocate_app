import { Link, Stack } from 'expo-router';
import { Building2, ChevronRight, Mail, MailCheck, Plus, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, IconTile } from '@/components/ui';
import { QueryState } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { InvitationOffer, PracticeSwitcher, RoleBadge } from '../components';
import { useCurrentPractice, useMyChamberInvitations } from '../queries';
import { chamberRoutes } from '../routes';

const c = tokens.color;

/**
 * Settings → Chambers: the chambers you belong to (with "Create chamber") and the invitations to answer.
 * Redesigned 2026-12-22: no explanations, one card each; invitations come first while one is waiting.
 */
export function ChambersHomeScreen() {
  const { t } = useTranslation();
  const layout = useDeviceLayout();
  const invitations = useMyChamberInvitations();
  const current = useCurrentPractice();
  const chambers = current.practices.filter((practice) => practice.type !== 'individual_practice');
  const waiting = invitations.data?.items ?? [];
  const wide = layout.columns > 1;
  // Invitations (or the verify-your-email hint) first while there is something to do; an empty inbox goes last.
  const invitationsFirst = Boolean(invitations.data && (waiting.length > 0 || invitations.data.email_verification_needed));

  const invitationsSection = (
    <Group icon={Mail} tone="warning" title={t('chambers.home.invitationsTitle')} count={waiting.length} testID="my-chamber-invitations">
      <QueryState isPending={invitations.isPending} isError={invitations.isError} error={invitations.error} retrying={invitations.isFetching} onRetry={() => void invitations.refetch()} />
      {invitations.data?.email_verification_needed ? (
        <View style={styles.verify} testID="email-verification-needed">
          <MailCheck size={18} color={c.warningStrong} />
          <Text variant="small" tone="default" style={styles.flex}>
            {t('chambers.home.verifyEmail')}
          </Text>
          <Link href={chamberRoutes.settings} asChild>
            <Button title={t('chambers.home.verifyEmailAction')} variant="secondary" size="sm" testID="verify-email-link" />
          </Link>
        </View>
      ) : null}
      {invitations.data && waiting.length === 0 ? (
        <Text variant="small" style={styles.empty}>
          {t('chambers.home.noInvitations')}
        </Text>
      ) : null}
      {waiting.map((invitation) => (
        <InvitationOffer key={invitation.uuid} invitation={invitation} />
      ))}
    </Group>
  );

  const chambersSection = (
    <Group icon={Building2} title={t('chambers.home.mineTitle')} count={chambers.length} testID="my-chambers">
      {current.isLoading ? <QueryState isPending isError={false} onRetry={() => undefined} /> : null}
      {!current.isLoading && chambers.length === 0 ? (
        <View style={styles.emptyBox}>
          <IconTile icon={Building2} tone="neutral" size="lg" />
          <Text weight="semibold">{t('chambers.home.emptyTitle')}</Text>
          <Text variant="small" style={styles.center}>
            {t('chambers.home.emptyDescription')}
          </Text>
        </View>
      ) : null}
      {chambers.length > 0 ? (
        <View style={styles.list}>
          {chambers.map((chamber, index) => {
            const here = current.practice?.uuid === chamber.uuid;
            return (
              <Link key={chamber.uuid} href={chamberRoutes.chamber(chamber.uuid)} asChild>
                <RowPressable accessibilityRole="link" accessibilityLabel={chamber.name} testID={`chamber-row-${chamber.uuid}`} divider={index > 0}>
                  <IconTile icon={Building2} tone={here ? 'success' : 'primary'} />
                  <View style={styles.rowText}>
                    <Text weight="semibold" numberOfLines={1}>
                      {chamber.name}
                    </Text>
                    <View style={styles.meta}>
                      <RoleBadge role={chamber.role} />
                      {here ? <Badge tone="success" label={t('chambers.home.current')} /> : null}
                      <Text variant="caption">{t('chambers.home.members', { count: chamber.members })}</Text>
                    </View>
                  </View>
                  <ChevronRight size={18} color={c.muted} />
                </RowPressable>
              </Link>
            );
          })}
        </View>
      ) : null}
      <Link href={chamberRoutes.newChamber} asChild>
        <Button title={t('chambers.home.create')} icon={Plus} block testID="create-chamber" />
      </Link>
    </Group>
  );

  return (
    <Screen testID="chambers-screen" refreshing={invitations.isRefetching} onRefresh={() => void invitations.refetch()}>
      <Stack.Screen options={{ title: t('chambers.title') }} />
      <PracticeSwitcher />
      {wide ? (
        <View style={styles.columns}>
          <View style={styles.half}>{chambersSection}</View>
          <View style={styles.half}>{invitationsSection}</View>
        </View>
      ) : (
        <>
          {invitationsFirst ? invitationsSection : null}
          {chambersSection}
          {invitationsFirst ? null : invitationsSection}
        </>
      )}
    </Screen>
  );
}

/** A card with an icon, a title and a count; no description. */
function Group({
  icon,
  tone = 'primary',
  title,
  count,
  children,
  testID,
}: {
  icon: LucideIcon;
  tone?: 'primary' | 'warning';
  title: string;
  count: number;
  children: ReactNode;
  testID: string;
}) {
  return (
    <Card padding="lg" testID={testID}>
      <View style={styles.header}>
        <IconTile icon={icon} tone={tone} />
        <Text variant="heading" accessibilityRole="header" style={styles.flex} numberOfLines={1}>
          {title}
        </Text>
        {count > 0 ? (
          <View>
            <Badge tone={tone} label={String(count)} />
          </View>
        ) : null}
      </View>
      {children}
    </Card>
  );
}

/** Builds its own pressed style: `Link asChild` drops style functions on the web. */
function RowPressable({ style: _linkStyle, divider, ...props }: PressableProps & { divider: boolean }) {
  return <Pressable {...props} style={({ pressed }) => [styles.row, divider && styles.rowDivider, pressed && styles.rowPressed]} />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    flex: { flex: 1 },
    center: { textAlign: 'center' },
    columns: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
    half: { flex: 1, gap: tokens.space.md },
    header: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
    verify: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: tokens.space.sm,
      padding: tokens.space.sm + 4,
      borderRadius: tokens.radius.control,
      backgroundColor: c.warningSoft,
    },
    empty: { textAlign: 'center', paddingVertical: tokens.space.xs },
    emptyBox: { alignItems: 'center', gap: tokens.space.xs, paddingVertical: tokens.space.sm },
    list: { marginHorizontal: -tokens.space.xs },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm + 4,
      paddingVertical: tokens.space.sm + 2,
      paddingHorizontal: tokens.space.xs,
      borderRadius: tokens.radius.control,
    },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, borderRadius: 0 },
    rowPressed: { backgroundColor: c.primarySoft },
    rowText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.xs },
  }),
);
