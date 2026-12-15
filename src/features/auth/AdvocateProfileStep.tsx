import { useMutation } from '@tanstack/react-query';
import { Camera, ImagePlus, Save } from 'lucide-react-native';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Avatar, Button, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import type { AuthUser, TokenSession } from '@/features/auth/types';
import { appendFile, exceedsUploadLimit, pickImages, takePhoto } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { usePublicConfig } from '@/features/system/queries';
import { tooLargeMessage, useUploadLimitMb } from '@/features/system/uploadLimits';
import { apiRequest } from '@/lib/api/client';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

interface ProfileInput {
  name: string;
  email: string;
  enrollment: string;
  council: string;
  photo: PickedFile | null;
}

/**
 * Saves the profile step with the new account's token (the advocate is signed in on this device only afterwards):
 * name and optional email, the professional details, then the optional photo (shown on the advocate's network profile).
 */
async function saveProfile(token: string, input: ProfileInput): Promise<AuthUser> {
  const email = input.email.trim();
  let user = await apiRequest<AuthUser>('/account/profile', {
    method: 'PATCH',
    token,
    body: { name: input.name.trim(), ...(email !== '' ? { email } : {}) },
  });
  user = await apiRequest<AuthUser>('/account/advocate-profile', {
    method: 'PATCH',
    token,
    body: { enrollment_number: input.enrollment.trim() || null, bar_council: input.council.trim() || null },
  });
  if (input.photo) {
    const form = new FormData();
    appendFile(form, 'photo', input.photo);
    await apiRequest('/network/profile/photo', { method: 'POST', token, body: form });
  }
  return user;
}

/**
 * Step 2 of advocate sign-up (owner rule 2026-12-15): after the mobile number and OTP made the account, the advocate gives
 * their name, an optional email, the Bar enrolment number and State Bar Council, and may add a photo. `onDone` signs in.
 */
export function AdvocateProfileStep({ session, onDone }: { session: TokenSession; onDone: (session: TokenSession) => Promise<void> | void }) {
  const { t } = useTranslation();
  const config = usePublicConfig().data;
  const verificationRequired = config?.auth?.advocate_verification_required ?? false;
  const photoLimit = useUploadLimitMb('photo');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [enrollment, setEnrollment] = useState('');
  const [council, setCouncil] = useState('');
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (input: ProfileInput) => saveProfile(session.token, input),
    onSuccess: (user) => onDone({ ...session, user }),
  });
  const errors = fieldErrors(save.error);
  const message = formError(save.error, t('auth.genericError'), t('auth.networkError'));

  const choose = async (source: 'library' | 'camera') => {
    setProblem(null);
    const outcome = source === 'camera' ? await takePhoto() : await pickImages(1);
    if (!outcome) return;
    if ('denied' in outcome) {
      setProblem(t('auth.profileStep.photoDenied'));
      return;
    }
    const picked = outcome.files[0];
    if (!picked) return;
    if (exceedsUploadLimit(picked, photoLimit)) {
      setProblem(tooLargeMessage([picked], photoLimit, t));
      return;
    }
    setPhoto(picked);
  };

  const submit = () => {
    if (name.trim().length < 2) {
      setProblem(t('auth.profileStep.nameRequired'));
      return;
    }
    if (verificationRequired && (enrollment.trim() === '' || council.trim() === '')) {
      setProblem(t('auth.profileStep.professionalRequired'));
      return;
    }
    setProblem(null);
    save.mutate({ name, email, enrollment, council, photo });
  };

  return (
    <View style={styles.form} testID="advocate-profile-step">
      {message ? <Notice tone="danger" message={message} /> : null}
      {problem ? <Notice tone="warning" message={problem} testID="profile-step-problem" /> : null}

      <View style={styles.photoRow}>
        {photo ? (
          <Image source={{ uri: photo.uri }} style={styles.photo} accessibilityIgnoresInvertColors accessibilityLabel={t('auth.profileStep.photo')} testID="profile-photo-preview" />
        ) : (
          <Avatar name={name.trim() || null} size={72} />
        )}
        <View style={styles.photoActions}>
          <Text weight="semibold">{t('auth.profileStep.photo')}</Text>
          <Text variant="small">{t('auth.profileStep.photoHint')}</Text>
          <View style={styles.photoButtons}>
            <Button variant="secondary" size="sm" icon={ImagePlus} title={photo ? t('auth.profileStep.changePhoto') : t('auth.profileStep.choosePhoto')} onPress={() => choose('library')} testID="profile-photo-choose" />
            <Button variant="ghost" size="sm" icon={Camera} title={t('auth.profileStep.takePhoto')} onPress={() => choose('camera')} />
          </View>
        </View>
      </View>

      <TextField label={t('auth.profileStep.name')} value={name} onChangeText={setName} error={errors.name} autoComplete="name" textContentType="name" testID="profile-name" />
      <TextField label={t('auth.emailOptional')} value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" testID="profile-email" />
      <TextField label={t('auth.enrollmentNumber')} value={enrollment} onChangeText={setEnrollment} error={errors.enrollment_number} autoCapitalize="characters" testID="profile-enrollment" />
      <TextField label={t('auth.barCouncil')} value={council} onChangeText={setCouncil} error={errors.bar_council} testID="profile-council" />
      <Text variant="small">{verificationRequired ? t('auth.professionalRequired') : t('auth.professionalOptional')}</Text>

      <Button title={t('auth.profileStep.submit')} icon={Save} loading={save.isPending} block onPress={submit} testID="profile-step-submit" />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  form: { gap: tokens.space.md },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md },
  photo: { width: 72, height: 72, borderRadius: 36 },
  photoActions: { flex: 1, gap: tokens.space.xxs },
  photoButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs, marginTop: tokens.space.xs },
}));
