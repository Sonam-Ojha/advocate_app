/** Shared pieces of the advocate network and referral screens (Phase 13). */
import { Image } from 'expo-image';
import { BadgeCheck, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Avatar, Badge, Button, TextField, type Tone } from '@/components/ui';
import { LoadState, type SkeletonPreset } from '@/components/ui/States';
import { IconAction } from '@/features/documents/components';
import { useProtectedImage } from '@/features/documents/queries';
import { LinkRow, practiceStyles as s } from '@/features/practice/components';
import { ApiError } from '@/lib/api/client';
import { tokens } from '@/theme/tokens';

import { photoPath } from './queries';
import { networkRoutes } from './routes';
import type { AdvocateAvailability, AdvocateCard, ConnectionState, ReferralStatus } from './types';
import { themedStyles } from '@/theme/themedStyles';

/** Entries a list on the profile may hold (courts, qualifications, languages; the server checks again). */
export const MAX_LIST_ITEMS = 12;

/**
 * The advocate's photo when they have one (fetched with the session, never a public URL),
 * otherwise their initials. Nothing is requested when `has_photo` is false.
 */
export function AdvocatePhoto({ advocate, size = 48 }: { advocate: Pick<AdvocateCard, 'uuid' | 'name' | 'has_photo' | 'photo_version'>; size?: number }) {
  const image = useProtectedImage(photoPath(advocate));
  const [failed, setFailed] = useState(false);
  if (!image.source || image.isError || failed) return <Avatar name={advocate.name} size={size} />;
  return (
    <Image
      source={image.source}
      accessibilityLabel={advocate.name}
      contentFit="cover"
      // Never write protected files to the shared image disk cache.
      cachePolicy="memory"
      onError={() => setFailed(true)}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      testID={`advocate-photo-${advocate.uuid}`}
    />
  );
}

/** Shown only when the platform has verified the advocate: the client never decides this. */
export function VerifiedBadge({ advocate }: { advocate: Pick<AdvocateCard, 'uuid' | 'verification'> }) {
  const { t } = useTranslation();
  if (advocate.verification.verified !== true) return null;
  return <Badge tone="success" icon={BadgeCheck} label={t('network.verified')} testID={`verified-${advocate.uuid}`} />;
}

const AVAILABILITY_TONES: Record<AdvocateAvailability, Tone> = { available: 'success', limited: 'warning', unavailable: 'neutral' };

export function AvailabilityBadge({ availability }: { availability: AdvocateAvailability }) {
  const { t } = useTranslation();
  return <Badge tone={AVAILABILITY_TONES[availability] ?? 'neutral'} label={t(`network.availability.${availability}`)} />;
}

/** The reader's connection with this advocate (nothing for "none" and for their own card). */
export function ConnectionBadge({ state, testID }: { state: ConnectionState; testID?: string }) {
  const { t } = useTranslation();
  if (state === 'none' || state === 'self') return null;
  return <Badge tone={state === 'connected' ? 'primary' : 'warning'} label={t(`network.connectionState.${state}`)} testID={testID} />;
}

const REFERRAL_TONES: Record<ReferralStatus, Tone> = { pending: 'warning', accepted: 'success', rejected: 'danger', withdrawn: 'neutral', completed: 'primary' };

export function ReferralStatusBadge({ status, testID }: { status: ReferralStatus; testID?: string }) {
  const { t } = useTranslation();
  return <Badge tone={REFERRAL_TONES[status] ?? 'neutral'} label={t(`referrals.status.${status}`)} testID={testID} />;
}

/** "Lucknow, Uttar Pradesh" from what the advocate filled in. */
export function placeOf(advocate: Pick<AdvocateCard, 'city' | 'state'>): string {
  return [advocate.city, advocate.state].filter(Boolean).join(', ');
}

/** Photo, name, badges and the lines of a profile card. */
export function AdvocateSummary({ advocate, size = 48 }: { advocate: AdvocateCard; size?: number }) {
  const { t } = useTranslation();
  const place = placeOf(advocate);
  const areas = advocate.practice_areas.map((area) => t(`practice.category.${area}`, { defaultValue: area })).join(', ');
  return (
    <View style={styles.summary}>
      <AdvocatePhoto advocate={advocate} size={size} />
      <View style={styles.summaryText}>
        <Text weight="semibold">{advocate.name}</Text>
        {advocate.headline ? (
          <Text variant="small" numberOfLines={2}>
            {advocate.headline}
          </Text>
        ) : null}
        <View style={s.wrapRow}>
          <VerifiedBadge advocate={advocate} />
          <AvailabilityBadge availability={advocate.availability} />
          <ConnectionBadge state={advocate.connection.state} testID={`connection-state-${advocate.uuid}`} />
        </View>
        {place ? <Text variant="caption">{place}</Text> : null}
        {areas ? (
          <Text variant="caption" numberOfLines={2}>
            {areas}
          </Text>
        ) : null}
        {advocate.experience_years !== null ? <Text variant="caption">{t('network.experience', { count: advocate.experience_years })}</Text> : null}
      </View>
    </View>
  );
}

/** One advocate in a list: the whole row opens their profile. */
export function AdvocateRow({ advocate, first }: { advocate: AdvocateCard; first?: boolean }) {
  return (
    <LinkRow href={networkRoutes.advocate(advocate.uuid)} first={first} label={advocate.name} testID={`advocate-row-${advocate.uuid}`}>
      <AdvocateSummary advocate={advocate} />
    </LinkRow>
  );
}

/** True when the network (or referrals) is not in the advocate's plan, or switched off: the server said so. */
export function isRefused(error: unknown): error is ApiError {
  return error instanceof ApiError && (error.status === 402 || error.status === 403);
}

/**
 * Loading (a skeleton), refusal (402: not in the plan, 403: switched off or not allowed — with the
 * server's own message) and error (Retry) states of a network query.
 */
export function NetworkState({
  query,
  skeleton = 'list',
}: {
  query: { isPending: boolean; isError: boolean; isFetching?: boolean; error: unknown; data?: unknown; refetch: () => unknown; fetchStatus?: string };
  skeleton?: SkeletonPreset;
}) {
  if (query.data !== undefined && !isRefused(query.error)) return null;
  return (
    <LoadState
      isPending={query.isPending && query.fetchStatus !== 'idle'}
      isError={query.isError}
      error={query.error}
      retrying={query.isFetching}
      skeleton={skeleton}
      errorTestID={isRefused(query.error) ? 'network-refused' : 'query-error'}
      onRetry={() => void query.refetch()}
    />
  );
}

/** Data is present and the last answer was not a refusal. */
export function networkReady(query: { data?: unknown; error: unknown }): boolean {
  return query.data !== undefined && !isRefused(query.error);
}

/** A short list of texts (courts, qualifications, languages): add one, remove one. */
export function StringListField({
  label,
  hint,
  addLabel,
  values,
  onChange,
  max = MAX_LIST_ITEMS,
  maxLength = 120,
  error,
  testID,
}: {
  label: string;
  hint?: string;
  addLabel: string;
  values: string[];
  onChange: (values: string[]) => void;
  max?: number;
  maxLength?: number;
  error?: string;
  testID: string;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const text = draft.trim();
  const full = values.length >= max;
  const duplicate = values.some((value) => value.toLowerCase() === text.toLowerCase());

  const add = () => {
    if (text === '' || full || duplicate) return;
    onChange([...values, text]);
    setDraft('');
  };

  return (
    <View style={styles.list} testID={testID}>
      <Text variant="label" weight="medium">
        {label}
      </Text>
      {values.length === 0 ? <Text variant="small">{t('network.profile.listEmpty')}</Text> : null}
      {values.map((value, index) => (
        <View key={`${value}-${index}`} style={styles.listRow}>
          <Text style={s.flex}>{value}</Text>
          <IconAction
            icon={X}
            label={t('network.profile.removeItem', { item: value })}
            onPress={() => onChange(values.filter((_, i) => i !== index))}
            testID={`${testID}-remove-${index}`}
          />
        </View>
      ))}
      {full ? (
        <Text variant="small">{t('network.profile.listFull', { count: max })}</Text>
      ) : (
        <>
          <TextField label={addLabel} hint={hint} value={draft} onChangeText={setDraft} onSubmitEditing={add} maxLength={maxLength} error={error} testID={`${testID}-input`} />
          <Button title={t('network.profile.addItem')} variant="secondary" size="sm" icon={Plus} disabled={text === '' || duplicate} onPress={add} style={styles.alignStart} testID={`${testID}-add`} />
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  summary: { flexDirection: 'row', gap: tokens.space.md, alignItems: 'flex-start' },
  summaryText: { flex: 1, minWidth: 0, gap: tokens.space.xs },
  list: { gap: tokens.space.sm },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  alignStart: { alignSelf: 'flex-start' },
}));
