import { Link, Stack } from 'expo-router';
import { Building2, Mail, MailCheck, Plus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice } from '@/components/ui';
import { LinkRow, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { InvitationOffer, PracticeSwitcher, RoleBadge } from '../components';
import { useCurrentPractice, useMyChamberInvitations } from '../queries';
import { chamberRoutes } from '../routes';
import { themedStyles } from '@/theme/themedStyles';

/** Settings → Chambers: invitations to answer, the chambers you belong to, and "Create chamber". */
export function ChambersHomeScreen() {
  const { t } = useTranslation();
  const layout = useDeviceLayout();
  const invitations = useMyChamberInvitations();
  const current = useCurrentPractice();
  const chambers = current.practices.filter((practice) => practice.type !== 'individual_practice');
  const wide = layout.columns > 1;
  // Phones: invitations (or the verify-your-email hint) first, an empty inbox after the chambers.
  const invitationsFirst = Boolean(invitations.data && (invitations.data.items.length > 0 || invitations.data.email_verification_needed));

  const invitationsSection = (
    <Section title={t('chambers.home.invitationsTitle')} description={t('chambers.home.invitationsDescription')} testID="my-chamber-invitations">
      <QueryState isPending={invitations.isPending} isError={invitations.isError} error={invitations.error} retrying={invitations.isFetching} onRetry={() => void invitations.refetch()} />
      {invitations.data?.email_verification_needed ? (
        <View style={s.gap} testID="email-verification-needed">
          <Notice tone="warning" message={t('chambers.home.verifyEmail')} />
          <Link href={chamberRoutes.settings} asChild>
            <Button title={t('chambers.home.verifyEmailAction')} variant="secondary" size="sm" icon={MailCheck} style={styles.alignStart} testID="verify-email-link" />
          </Link>
        </View>
      ) : null}
      {invitations.data && invitations.data.items.length === 0 ? <Text variant="small">{t('chambers.home.noInvitations')}</Text> : null}
      {invitations.data?.items.map((invitation) => <InvitationOffer key={invitation.uuid} invitation={invitation} />)}
    </Section>
  );

  const chambersSection = (
    <Section title={t('chambers.home.mineTitle')} description={t('chambers.home.mineDescription')} testID="my-chambers">
      <Link href={chamberRoutes.newChamber} asChild>
        <Button title={t('chambers.home.create')} icon={Plus} testID="create-chamber" />
      </Link>
      {current.isLoading ? <QueryState isPending isError={false} onRetry={() => undefined} /> : null}
      {!current.isLoading && chambers.length === 0 ? (
        <EmptyState icon={Building2} title={t('chambers.home.emptyTitle')} description={t('chambers.home.emptyDescription')} />
      ) : null}
      {chambers.length > 0 ? (
        <Card padding="none" style={s.listCard}>
          {chambers.map((chamber, index) => (
            <LinkRow key={chamber.uuid} href={chamberRoutes.chamber(chamber.uuid)} first={index === 0} label={chamber.name} testID={`chamber-row-${chamber.uuid}`}>
              <Text weight="semibold">{chamber.name}</Text>
              <View style={s.wrapRow}>
                <RoleBadge role={chamber.role} />
                {current.practice?.uuid === chamber.uuid ? <Badge tone="success" label={t('chambers.home.current')} /> : null}
                <Text variant="caption">{t('chambers.home.members', { count: chamber.members })}</Text>
              </View>
            </LinkRow>
          ))}
        </Card>
      ) : null}
    </Section>
  );

  return (
    <Screen testID="chambers-screen" refreshing={invitations.isRefetching} onRefresh={() => void invitations.refetch()}>
      <Stack.Screen options={{ title: t('chambers.title') }} />
      <Text variant="small">{t('chambers.home.description')}</Text>
      <PracticeSwitcher />
      <Notice message={t('chambers.home.isolation')} />
      {wide ? (
        <View style={styles.row}>
          <View style={styles.half}>{invitationsSection}</View>
          <View style={styles.half}>{chambersSection}</View>
        </View>
      ) : (
        <>
          {invitationsFirst ? invitationsSection : null}
          {chambersSection}
          {invitationsFirst ? null : invitationsSection}
        </>
      )}
      <View style={s.wrapRow}>
        <Mail size={16} color={tokens.color.muted} />
        <Text variant="caption" style={s.flex}>
          {t('chambers.home.matchingNote')}
        </Text>
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
  half: { flex: 1, gap: tokens.space.md },
  alignStart: { alignSelf: 'flex-start' },
}));
