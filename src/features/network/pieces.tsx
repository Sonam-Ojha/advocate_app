/** Shared pieces of the network screens: figures, navigation cards and files picked for a referral. */
import { Link, type Href } from 'expo-router';
import { ChevronRight, FileUp, Trash2, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text, type TextTone } from '@/components/Text';
import { Button, IconTile, type Tone } from '@/components/ui';
import { FileTile, IconAction } from '@/features/documents/components';
import { pickDocuments } from '@/features/documents/files';
import { extensionOf, formatBytes } from '@/features/documents/format';
import type { PickedFile } from '@/features/documents/types';
import { practiceStyles as s } from '@/features/practice/components';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

const c = tokens.color;

export interface Stat {
  key: string;
  label: string;
  value: string;
  tone?: TextTone;
  note?: string;
}

/** Figures from the server, two to a row (they wrap to one on a narrow phone). */
export function StatGrid({ items, testID }: { items: Stat[]; testID?: string }) {
  return (
    <View style={styles.stats} testID={testID}>
      {items.map((item) => (
        <View key={item.key} style={styles.stat} accessible accessibilityLabel={`${item.label}: ${item.value}`} testID={`stat-${item.key}`}>
          <Text variant="caption">{item.label}</Text>
          <Text variant="heading" tone={item.tone ?? 'default'}>
            {item.value}
          </Text>
          {item.note ? <Text variant="caption">{item.note}</Text> : null}
        </View>
      ))}
    </View>
  );
}

export function NavCard({ href, icon, tone, title, description, testID }: { href: Href; icon: LucideIcon; tone?: Tone; title: string; description: string; testID?: string }) {
  return (
    <Link href={href} asChild>
      <NavPressable accessibilityRole="link" accessibilityLabel={title} testID={testID}>
        <IconTile icon={icon} tone={tone} size="sm" />
        <View style={s.flex}>
          <Text weight="semibold">{title}</Text>
          <Text variant="small">{description}</Text>
        </View>
        <ChevronRight size={18} color={c.muted} />
      </NavPressable>
    </Link>
  );
}

/** Builds its own pressed style: `Link asChild` drops style functions on the web. */
function NavPressable({ style: _linkStyle, ...props }: PressableProps) {
  return <Pressable {...props} style={({ pressed }) => [styles.nav, pressed && styles.navPressed]} />;
}

/** Files chosen on the device for an upload (referral documents), with "remove". */
export function PickedFiles({
  label,
  hint,
  files,
  onChange,
  max,
  errors = {},
  testID = 'picked-files',
}: {
  label: string;
  hint?: string;
  files: PickedFile[];
  onChange: (files: PickedFile[]) => void;
  max: number;
  /** Server validation errors (`files.0`, …). */
  errors?: Record<string, string>;
  testID?: string;
}) {
  const { t, i18n } = useTranslation();
  const choose = async () => {
    const picked = await pickDocuments();
    if (!picked) return;
    const seen = new Set(files.map((file) => `${file.name}:${file.size}`));
    onChange([...files, ...picked.filter((file) => !seen.has(`${file.name}:${file.size}`))].slice(0, max));
  };
  return (
    <View style={s.gap} testID={testID}>
      <Text variant="label">{label}</Text>
      {files.map((file, index) => (
        <View key={`${file.name}:${file.size}`} style={styles.file}>
          <FileTile extension={extensionOf(file.name)} />
          <View style={s.flex}>
            <Text weight="medium" numberOfLines={1}>
              {file.name}
            </Text>
            <Text variant="caption" tone={errors[`files.${index}`] ? 'danger' : 'muted'}>
              {errors[`files.${index}`] ?? (file.size !== null ? formatBytes(file.size, i18n.language) : '')}
            </Text>
          </View>
          <IconAction icon={Trash2} label={t('documents.upload.remove', { name: file.name })} onPress={() => onChange(files.filter((_, i) => i !== index))} />
        </View>
      ))}
      {errors.files ? (
        <Text variant="small" tone="danger">
          {errors.files}
        </Text>
      ) : null}
      <Button
        title={t('network.files.choose')}
        variant="secondary"
        size="sm"
        icon={FileUp}
        disabled={files.length >= max}
        onPress={() => void choose()}
        testID={`${testID}-choose`}
      />
      {hint ? <Text variant="small">{hint}</Text> : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm + 4 },
    stat: {
      flexGrow: 1,
      flexBasis: '45%',
      minWidth: 136,
      gap: tokens.space.xxs,
      padding: tokens.space.sm + 4,
      borderRadius: tokens.radius.control,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    nav: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm + 4,
      padding: tokens.space.sm + 4,
      minHeight: tokens.layout.touchTarget + 12,
      borderRadius: tokens.radius.control,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    navPressed: { backgroundColor: c.primarySoft, borderColor: c.primary },
    file: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  }),
);
