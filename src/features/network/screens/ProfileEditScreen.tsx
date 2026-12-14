import { Stack } from 'expo-router';
import { Camera, ImagePlus, Save, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Notice, TextField, type Tone } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { exceedsUploadLimit, pickImages, takePhoto, type PickOutcome } from '@/features/documents/files';
import { ToggleRow } from '@/features/finance/components';
import { ChoiceChips, ConfirmAction, Section, practiceStyles as s } from '@/features/practice/components';
import { CheckRow } from '@/features/practice/pickers';
import { CASE_CATEGORIES, type CaseCategory } from '@/features/practice/types';
import { tooLargeMessage, UploadLimitHint, useUploadLimitMb } from '@/features/system/uploadLimits';

import { AdvocatePhoto, NetworkState, StringListField, networkReady } from '../components';
import { useNetworkOverview, useOwnNetworkProfile, useProfilePhoto, useSaveNetworkProfile } from '../queries';
import { AVAILABILITIES, CONTACT_VISIBILITIES, type AdvocateAvailability, type ContactVisibility, type NetworkProfileInput, type OwnNetworkProfile, type VerificationStatus } from '../types';

const blank = (value: string) => (value.trim() === '' ? null : value.trim());
const PHONE = /^\+?[0-9 ()-]{6,20}$/;
const FIRST_YEAR = 1950;
const VERIFICATION_TONES: Record<VerificationStatus, Tone> = { unverified: 'neutral', pending: 'warning', verified: 'success', rejected: 'danger' };

/** Advocate network → My profile: what other advocates see, and whether the advocate is listed at all. */
export function ProfileEditScreen() {
  const { t } = useTranslation();
  const query = useOwnNetworkProfile();
  return (
    <Screen testID="network-profile-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('network.profile.title') }} />
      <Text variant="small">{t('network.profile.description')}</Text>
      <NetworkState query={query} />
      {query.data && networkReady(query) ? <ProfileForm profile={query.data} /> : null}
    </Screen>
  );
}

function ProfileForm({ profile }: { profile: OwnNetworkProfile }) {
  const { t } = useTranslation();
  const overview = useNetworkOverview();
  const save = useSaveNetworkProfile();
  const [listed, setListed] = useState(profile.is_listed);
  const [text, setText] = useState({
    headline: profile.headline ?? '',
    about: profile.about ?? '',
    city: profile.city ?? '',
    state: profile.state ?? '',
    practicing_since: profile.practicing_since ? String(profile.practicing_since) : '',
    availability_note: profile.availability_note ?? '',
    contact_phone: profile.contact_phone ?? '',
    contact_email: profile.contact_email ?? '',
    office_address: profile.office_address ?? '',
  });
  const [availability, setAvailability] = useState<AdvocateAvailability>(profile.availability);
  const [phoneVisibility, setPhoneVisibility] = useState<ContactVisibility>(profile.phone_visibility);
  const [emailVisibility, setEmailVisibility] = useState<ContactVisibility>(profile.email_visibility);
  const [areas, setAreas] = useState<CaseCategory[]>(profile.practice_areas);
  const [courts, setCourts] = useState(profile.courts);
  const [qualifications, setQualifications] = useState(profile.qualifications);
  const [languages, setLanguages] = useState(profile.languages);
  const [local, setLocal] = useState<Record<string, string>>({});
  const errors = { ...fieldErrors(save.error), ...local };
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));
  const areaOptions = overview.data?.options.practice_areas ?? CASE_CATEGORIES;
  const availabilities = overview.data?.options.availability ?? AVAILABILITIES;

  type Key = keyof typeof text;
  const field = (key: Key) => ({
    value: text[key],
    onChangeText: (value: string) => setText((current) => ({ ...current, [key]: value })),
    error: errors[key],
  });

  const submit = () => {
    const found: Record<string, string> = {};
    const year = text.practicing_since.trim();
    if (year !== '' && !(/^\d{4}$/.test(year) && Number(year) >= FIRST_YEAR && Number(year) <= new Date().getFullYear())) {
      found.practicing_since = t('network.profile.errors.year', { from: FIRST_YEAR });
    }
    if (text.contact_phone.trim() !== '' && !PHONE.test(text.contact_phone.trim())) found.contact_phone = t('network.profile.errors.phone');
    setLocal(found);
    if (Object.keys(found).length > 0) return;

    const input: NetworkProfileInput = {
      is_listed: listed,
      headline: blank(text.headline),
      about: blank(text.about),
      city: blank(text.city),
      state: blank(text.state),
      practicing_since: year === '' ? null : Number(year),
      availability,
      availability_note: blank(text.availability_note),
      phone_visibility: phoneVisibility,
      email_visibility: emailVisibility,
      contact_phone: blank(text.contact_phone),
      contact_email: blank(text.contact_email),
      office_address: blank(text.office_address),
      practice_areas: areas,
      courts,
      qualifications,
      languages,
    };
    save.mutate(input);
  };

  const visibilityOptions = CONTACT_VISIBILITIES.map((value) => ({ value, label: t(`network.visibility.${value}`) }));

  return (
    <>
      {message ? <Notice tone="danger" message={message} testID="profile-error" /> : null}
      {save.isSuccess ? <Notice tone="success" message={t('network.profile.saved')} testID="profile-saved" /> : null}

      <Section title={t('network.profile.listing')} description={t('network.profile.listingHint')} testID="listing-section">
        <ToggleRow label={t('network.profile.isListed')} description={t('network.profile.isListedHint')} value={listed} onChange={setListed} error={errors.is_listed} testID="is-listed" />
        {profile.complete ? null : <Notice message={t('network.profile.incomplete')} testID="profile-incomplete" />}
      </Section>

      <Section title={t('network.profile.verification')} testID="verification-section">
        <View style={s.wrapRow}>
          <Badge tone={VERIFICATION_TONES[profile.verification.status] ?? 'neutral'} label={t(`network.verification.${profile.verification.status}`)} testID="verification-status" />
        </View>
        <Text variant="small">{t('network.profile.verificationNote')}</Text>
      </Section>

      <PhotoSection profile={profile} />

      <Section title={t('network.profile.about')} testID="about-section">
        <TextField label={t('network.fields.headline')} hint={t('network.profile.headlineHint')} maxLength={160} {...field('headline')} />
        <TextField label={t('network.fields.about')} multiline style={s.multiline} maxLength={2000} {...field('about')} />
        <TextField label={t('network.fields.city')} maxLength={100} {...field('city')} />
        <TextField label={t('network.fields.state')} maxLength={100} {...field('state')} />
        <TextField label={t('network.fields.practicingSince')} hint={t('network.profile.yearHint')} keyboardType="number-pad" inputMode="numeric" maxLength={4} {...field('practicing_since')} />
      </Section>

      <Section title={t('network.fields.practiceAreas')} description={t('network.profile.areasHint')} testID="areas-section">
        {errors.practice_areas ? <Notice tone="danger" message={errors.practice_areas} /> : null}
        <View testID="practice-areas">
          {areaOptions.map((area) => (
            <CheckRow
              key={area}
              label={t(`practice.category.${area}`, { defaultValue: area })}
              checked={areas.includes(area)}
              onChange={(checked) => setAreas((current) => (checked ? [...current.filter((item) => item !== area), area] : current.filter((item) => item !== area)))}
              testID={`area-${area}`}
            />
          ))}
        </View>
      </Section>

      <Section title={t('network.profile.experience')} testID="lists-section">
        <StringListField label={t('network.fields.courts')} addLabel={t('network.profile.addCourt')} values={courts} onChange={setCourts} maxLength={200} error={errors.courts} testID="courts" />
        <StringListField
          label={t('network.fields.qualifications')}
          addLabel={t('network.profile.addQualification')}
          values={qualifications}
          onChange={setQualifications}
          maxLength={200}
          error={errors.qualifications}
          testID="qualifications"
        />
        <StringListField label={t('network.fields.languages')} addLabel={t('network.profile.addLanguage')} values={languages} onChange={setLanguages} maxLength={60} error={errors.languages} testID="languages" />
      </Section>

      <Section title={t('network.fields.availability')} testID="availability-section">
        <ChoiceChips<AdvocateAvailability>
          label={t('network.fields.availability')}
          value={availability}
          onChange={setAvailability}
          error={errors.availability}
          options={availabilities.map((value) => ({ value, label: t(`network.availability.${value}`) }))}
          testID="availability"
        />
        <TextField label={t('network.fields.availabilityNote')} maxLength={160} {...field('availability_note')} />
      </Section>

      <Section title={t('network.profile.contact')} description={t('network.profile.contactHint')} testID="contact-section">
        <TextField
          label={t('network.fields.phone')}
          hint={profile.account_phone ? t('network.profile.accountValue', { value: profile.account_phone }) : undefined}
          keyboardType="phone-pad"
          autoCorrect={false}
          maxLength={20}
          {...field('contact_phone')}
        />
        <ChoiceChips<ContactVisibility>
          label={t('network.profile.phoneVisibility')}
          value={phoneVisibility}
          onChange={setPhoneVisibility}
          error={errors.phone_visibility}
          options={visibilityOptions}
          testID="phone-visibility"
        />
        <TextField
          label={t('network.fields.email')}
          hint={profile.account_email ? t('network.profile.accountValue', { value: profile.account_email }) : undefined}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={190}
          {...field('contact_email')}
        />
        <ChoiceChips<ContactVisibility>
          label={t('network.profile.emailVisibility')}
          value={emailVisibility}
          onChange={setEmailVisibility}
          error={errors.email_visibility}
          options={visibilityOptions}
          testID="email-visibility"
        />
        <TextField label={t('network.fields.officeAddress')} multiline style={s.multiline} maxLength={300} {...field('office_address')} />
      </Section>

      <Button title={t('practice.saveChanges')} icon={Save} block loading={save.isPending} disabled={save.isPending} onPress={submit} testID="save-network-profile" />
    </>
  );
}

/** The profile photo: sent as soon as it is chosen (its own endpoint), shown through the protected photo route. */
function PhotoSection({ profile }: { profile: OwnNetworkProfile }) {
  const { t } = useTranslation();
  const { upload, remove } = useProfilePhoto();
  const [denied, setDenied] = useState<string | null>(null);
  const [tooLarge, setTooLarge] = useState<string | null>(null);
  const maxMb = useUploadLimitMb('photo');
  const errors = fieldErrors(upload.error);
  const message = errors.photo ?? formError(upload.error ?? remove.error, t('practice.saveError'), t('auth.networkError'));

  const choose = async (outcome: PickOutcome, deniedKey: string) => {
    setDenied(null);
    setTooLarge(null);
    if (!outcome) return;
    if ('denied' in outcome) {
      setDenied(t(deniedKey));
      return;
    }
    const [photo] = outcome.files;
    if (!photo) return;
    // Phase 19 (D6): refused here when over the photo limit (the server still decides).
    if (exceedsUploadLimit(photo, maxMb)) {
      setTooLarge(tooLargeMessage([photo], maxMb, t));
      return;
    }
    upload.mutate(photo);
  };

  return (
    <Section title={t('network.profile.photo')} description={t('network.profile.photoHint')} testID="photo-section">
      <AdvocatePhoto advocate={profile} size={72} />
      {denied ? <Notice tone="warning" message={denied} /> : null}
      {tooLarge ? <Notice tone="danger" message={tooLarge} testID="photo-too-large" /> : null}
      {message && !tooLarge ? <Notice tone="danger" message={message} testID="photo-error" /> : null}
      <View style={s.wrapRow}>
        <Button
          title={t('network.profile.choosePhoto')}
          variant="secondary"
          size="sm"
          icon={ImagePlus}
          loading={upload.isPending}
          disabled={upload.isPending || remove.isPending}
          onPress={async () => choose(await pickImages(1), 'network.profile.photosDenied')}
          testID="choose-photo"
        />
        <Button
          title={t('network.profile.takePhoto')}
          variant="secondary"
          size="sm"
          icon={Camera}
          disabled={upload.isPending || remove.isPending}
          onPress={async () => choose(await takePhoto(), 'network.profile.cameraDenied')}
          testID="take-photo"
        />
        {profile.has_photo ? (
          <ConfirmAction
            label={t('network.profile.removePhoto')}
            question={t('network.profile.removePhotoQuestion')}
            confirmLabel={t('network.profile.removePhoto')}
            variant="danger"
            icon={Trash2}
            pending={remove.isPending}
            onConfirm={() => remove.mutate()}
          />
        ) : null}
      </View>
      <UploadLimitHint maxMb={maxMb} testID="photo-upload-limit" />
    </Section>
  );
}
