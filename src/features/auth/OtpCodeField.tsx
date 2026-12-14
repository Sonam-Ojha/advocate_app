import { RotateCw } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Notice, TextField } from '@/components/ui';
import { tokens } from '@/theme/tokens';

import type { OtpSent } from './api';
import { themedStyles } from '@/theme/themedStyles';

interface OtpCodeFieldProps {
  sent: OtpSent;
  length: number;
  code: string;
  onCodeChange: (code: string) => void;
  error?: string;
  resendIn: number;
  resending: boolean;
  onResend: () => void;
  onChangeNumber: () => void;
}

/** Code entry after a one-time code was sent: test-mode notice, code input, resend. */
export function OtpCodeField({ sent, length, code, onCodeChange, error, resendIn, resending, onResend, onChangeNumber }: OtpCodeFieldProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.wrap}>
      {'test_code' in sent ? (
        <Notice
          tone="warning"
          title={t('auth.testModeTitle')}
          message={sent.test_code ? `${t('auth.testModeCode')} ${sent.test_code}` : t('auth.testModeNoCode')}
          testID="otp-test-mode"
        />
      ) : null}
      <TextField
        label={t('auth.code')}
        hint={t('auth.codeHint', { length, phone: sent.phone })}
        error={error}
        value={code}
        onChangeText={(text) => onCodeChange(text.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        autoFocus
        style={styles.code}
        testID="otp-code"
      />
      <View style={styles.row}>
        <Button variant="ghost" size="sm" title={t('auth.changeNumber')} onPress={onChangeNumber} />
        <Button
          variant="ghost"
          size="sm"
          icon={RotateCw}
          title={resendIn > 0 ? t('auth.resendIn', { seconds: resendIn }) : t('auth.resend')}
          onPress={onResend}
          disabled={resendIn > 0}
          loading={resending}
        />
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { gap: tokens.space.md - 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: tokens.space.sm },
  code: { fontSize: tokens.fontSize.lg, letterSpacing: 8 },
}));
