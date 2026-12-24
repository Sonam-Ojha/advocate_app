import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { Archive, ArchiveRestore, FolderPlus, Link2, MessageCircle, Pencil, Send, Share2, XCircle } from 'lucide-react-native';
import { Linking, Share, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Avatar, Button, Card, Notice } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { ClientAdvocateSection } from '@/features/chambers/AssignmentSections';
import { useCurrentPractice } from '@/features/chambers/queries';

import { ArchivedBadge, CaseStatusBadge, ConfirmAction, DetailRows, LinkRow, PortalBadge, QueryState, Section, practiceStyles as s } from '../components';
import { formatDate } from '../format';
import { useClient, useClientArchive, useInviteClient, useRevokeInvitation } from '../queries';
import type { Client, Invitation } from '../types';
import { practiceRoutes } from '../routes';

/** Advocate: client profile, client portal invitation and case history. */
export function ClientDetailScreen() {
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  const query = useClient(uuid);
  const archive = useClientArchive(uuid);
  const data = query.data;

  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('practice.clients.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }
  const client = data.client;
  const address = [client.address, client.city, client.state, client.pincode].filter(Boolean).join(', ');
  // Phase 08: editing, archiving and client invitations need cases.manage in the selected practice.
  const canManage = can('cases.manage');

  return (
    <Screen testID="client-detail" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: client.name }} />
      <View style={[s.hero, s.heroRow]}>
        <Avatar name={client.name} size={48} />
        <View style={[s.flex, s.gap]}>
          <Text variant="title" accessibilityRole="header">
            {client.name}
          </Text>
          <View style={s.wrapRow}>
            <PortalBadge status={client.portal.status} />
            {client.archived ? <ArchivedBadge /> : null}
          </View>
        </View>
      </View>

      {client.archived ? <Notice tone="warning" message={t('practice.clients.archivedNotice')} /> : null}

      {canManage ? (
      <View style={s.wrapRow}>
        {client.archived ? (
          <ConfirmAction
            label={t('practice.restore')}
            question={t('practice.clients.restoreConfirm')}
            confirmLabel={t('practice.restore')}
            icon={ArchiveRestore}
            pending={archive.isPending}
            onConfirm={() => archive.mutate(false)}
          />
        ) : (
          <>
            <Link href={practiceRoutes.editClient(client.uuid)} asChild>
              <Button title={t('practice.edit')} size="sm" icon={Pencil} testID="edit-client" />
            </Link>
            <Link href={practiceRoutes.newCaseFor(client.uuid)} asChild>
              <Button title={t('practice.cases.add')} size="sm" variant="secondary" icon={FolderPlus} />
            </Link>
            <ConfirmAction
              label={t('practice.archive')}
              question={t('practice.clients.archiveConfirm')}
              confirmLabel={t('practice.archive')}
              icon={Archive}
              variant="danger"
              pending={archive.isPending}
              onConfirm={() => archive.mutate(true)}
            />
          </>
        )}
      </View>
      ) : null}

      <Section title={t('practice.clients.sectionContact')}>
        <DetailRows
          items={[
            { label: t('practice.clients.type'), value: t(`practice.clientType.${client.type}`) },
            { label: t('practice.clients.phone'), value: client.phone },
            { label: t('practice.clients.alternatePhone'), value: client.alternate_phone },
            { label: t('practice.clients.email'), value: client.email },
            { label: t('practice.clients.address'), value: address },
            { label: t('practice.clients.advocate'), value: client.advocate?.name },
            { label: t('practice.clients.added'), value: formatDate(client.created_at, i18n.language) },
          ]}
        />
        {client.internal_notes ? (
          <View style={s.gap}>
            <Text variant="caption">{t('practice.clients.internalNotes')}</Text>
            <Text>{client.internal_notes}</Text>
          </View>
        ) : null}
      </Section>

      <ClientAdvocateSection key={client.advocate?.uuid ?? 'none'} client={client} />

      {canManage ? <InvitationSection client={client} invitations={data.invitations} /> : null}

      <Section
        title={t('practice.clients.caseHistory')}
        description={t('practice.clients.caseHistoryHint', { count: data.cases.length })}
        testID="client-cases"
      >
        {data.cases.length === 0 ? (
          <Text variant="small">{t('practice.clients.noCases')}</Text>
        ) : (
          <Card padding="none" style={s.listCard}>
            {data.cases.map((item, index) => (
              <LinkRow key={item.uuid} href={practiceRoutes.case(item.uuid)} first={index === 0} label={item.title}>
                <Text weight="semibold">{item.title}</Text>
                <View style={s.wrapRow}>
                  <CaseStatusBadge status={item.status} />
                  {item.archived ? <ArchivedBadge /> : null}
                  {item.case_number ? <Text variant="caption">{item.case_number}</Text> : null}
                </View>
              </LinkRow>
            ))}
          </Card>
        )}
      </Section>
    </Screen>
  );
}

/** A WhatsApp chat with this number and the message typed in (wa.me takes the number in digits only). */
function whatsAppUrl(phone: string, message: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}

/**
 * Client portal access: create an invitation link (shown once; emailed when
 * the client has an email; SMS waits for an SMS provider), share or revoke it.
 * With a mobile number the client just signs in with it in the app (2026-12-23):
 * "Invite on WhatsApp" makes the invitation and opens WhatsApp with a message
 * in the client's language.
 */
function InvitationSection({ client, invitations }: { client: Client; invitations: Invitation[] }) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const invite = useInviteClient(client.uuid);
  const revoke = useRevokeInvitation(client.uuid);
  const status = client.portal.status;
  const created = invite.data;
  const error = formError(invite.error ?? revoke.error, t('practice.saveError'), t('auth.networkError'));
  const canInvite = !client.archived && status !== 'linked' && Boolean(client.phone || client.email);
  const phone = client.phone;

  const inviteOnWhatsApp = (number: string) =>
    invite.mutate(undefined, {
      onSuccess: ({ link }) => {
        const inClientLanguage = i18n.getFixedT(client.preferred_locale === 'hi' ? 'hi' : 'en');
        const message = inClientLanguage('practice.invite.whatsappMessage', { name: client.name, advocate: user?.name ?? '', phone: number, link });
        void Linking.openURL(whatsAppUrl(number, message)).catch(() => undefined);
      },
    });

  return (
    <Section title={t('practice.invite.title')} description={t('practice.invite.description')} testID="invitation-panel">
      {error ? <Notice tone="danger" message={error} /> : null}
      {status === 'linked' ? <Notice tone="success" message={t('practice.invite.linked')} /> : null}
      {status === 'invited' && client.portal.invitation && !created ? (
        <Text variant="small">{t('practice.invite.pendingUntil', { date: formatDateTime(client.portal.invitation.expires_at, i18n.language) })}</Text>
      ) : null}
      {status === 'expired' ? <Text variant="small">{t('practice.invite.expired')}</Text> : null}
      {!client.phone && !client.email && status !== 'linked' ? <Notice tone="warning" message={t('practice.invite.needsContact')} /> : null}

      {created ? (
        <Card testID="invitation-link">
          <Text weight="semibold">{t('practice.invite.linkReady')}</Text>
          <Text selectable tone="primary" testID="invitation-link-text">
            {created.link}
          </Text>
          <Button
            title={t('practice.invite.share')}
            variant="secondary"
            size="sm"
            icon={Share2}
            onPress={() => void Share.share({ message: created.link }).catch(() => undefined)}
          />
          {created.invitation.email ? (
            <Text variant="small">
              {created.invitation.email_status === 'sent' ? t('practice.invite.emailSent', { email: created.invitation.email }) : t('practice.invite.emailFailed')}
            </Text>
          ) : null}
          {created.invitation.phone ? (
            <Text variant="small">{t('practice.invite.phoneHint', { phone: created.invitation.phone })}</Text>
          ) : (
            <Text variant="small">{t('practice.invite.shareHint')}</Text>
          )}
        </Card>
      ) : null}

      {canInvite && phone && !created ? <Text variant="small">{t('practice.invite.phoneHint', { phone })}</Text> : null}
      <View style={s.wrapRow}>
        {canInvite && phone ? (
          <Button title={t('practice.invite.whatsapp')} size="sm" icon={MessageCircle} loading={invite.isPending} onPress={() => inviteOnWhatsApp(phone)} testID="invite-whatsapp" />
        ) : null}
        {canInvite ? (
          <Button
            title={status === 'none' ? t('practice.invite.send') : t('practice.invite.newLink')}
            size="sm"
            variant={phone ? 'secondary' : 'primary'}
            icon={status === 'none' ? Send : Link2}
            loading={invite.isPending}
            onPress={() => invite.mutate()}
            testID="create-invitation"
          />
        ) : null}
        {status === 'invited' ? (
          <ConfirmAction
            label={t('practice.invite.revoke')}
            question={t('practice.invite.revokeConfirm')}
            confirmLabel={t('practice.invite.revoke')}
            icon={XCircle}
            variant="danger"
            pending={revoke.isPending}
            onConfirm={() => {
              invite.reset();
              revoke.mutate();
            }}
          />
        ) : null}
      </View>

      {invitations.length > 0 ? (
        <View style={s.gap}>
          <Text variant="caption">{t('practice.invite.history')}</Text>
          {invitations.map((item) => (
            <View key={item.uuid} style={s.between}>
              <Text variant="small">{formatDateTime(item.sent_at, i18n.language)}</Text>
              <Text variant="small">{t(`practice.invite.status.${item.status}`)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Section>
  );
}
