import { Link, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Briefcase, ChevronRight, Plus, ScanLine, Upload, X, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, IconTile, Notice, SegmentedControl, TextField, type Tone } from '@/components/ui';
import { IconAction } from '@/features/documents/components';
import { practiceStyles as s } from '@/features/practice/components';
import { useDebouncedValue } from '@/features/practice/hooks';
import { useCase, useCases } from '@/features/practice/queries';
import { practiceRoutes } from '@/features/practice/routes';
import { tokens } from '@/theme/tokens';

import { useFolders } from '../queries';
import { documentRoutes } from '../routes';
import { ScanSection } from '../ScanSection';
import { UploadSection } from '../UploadSection';
import { themedStyles } from '@/theme/themedStyles';

type Mode = 'upload' | 'scan';

/** Search the advocate's open cases and pick one (documents always belong to a case). */
function CaseChooser({ onPick }: { onPick: (uuid: string) => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search, 250);
  const results = useCases({ q, state: 'active', sort: 'recent', per_page: 8 });
  const items = results.data?.items ?? [];
  const searching = q.trim() !== '';

  // No open case at all: say so and offer to create one, without a search box.
  if (!searching && items.length === 0 && !results.isFetching) {
    return (
      <View style={styles.none} testID="add-doc-no-cases">
        <Text variant="small" style={styles.noneText}>
          {t('documents.addPage.noCasesYet')}
        </Text>
        <Link href={practiceRoutes.newCase} asChild>
          <Button title={t('practice.cases.add')} icon={Plus} size="sm" style={styles.center} testID="add-doc-new-case" />
        </Link>
      </View>
    );
  }

  return (
    <View style={s.gap}>
      <TextField
        label={t('documents.addPage.findCase')}
        hideLabel
        placeholder={t('practice.cases.searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        returnKeyType="search"
        testID="case-search"
      />
      <View accessibilityLabel={t('documents.addPage.caseResults')}>
        {items.length === 0 ? (
          <Text variant="small" style={styles.empty}>
            {results.isFetching ? t('practice.loading') : t('documents.addPage.noCases')}
          </Text>
        ) : (
          items.map((item, index) => (
            <Pressable
              key={item.uuid}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => onPick(item.uuid)}
              style={({ pressed }) => [styles.result, index > 0 && styles.divider, pressed && styles.pressed]}
              testID={`pick-case-${item.uuid}`}
            >
              <IconTile icon={Briefcase} tone="neutral" size="sm" />
              <View style={s.flex}>
                <Text weight="semibold" numberOfLines={1}>
                  {item.title}
                </Text>
                {item.case_number || item.court_name ? (
                  <Text variant="caption" numberOfLines={1}>
                    {[item.case_number, item.court_name].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </View>
              <ChevronRight size={18} color={tokens.color.muted} />
            </Pressable>
          ))
        )}
      </View>
    </View>
  );
}

/** A card with an icon and a title (redesign 2026-12-23: no descriptions). */
function StepCard({ icon, tone = 'primary', title, children, testID }: { icon: LucideIcon; tone?: Tone; title: string; children: ReactNode; testID?: string }) {
  return (
    <Card padding="lg" testID={testID}>
      <View style={styles.cardHead}>
        <IconTile icon={icon} tone={tone} size="sm" />
        <Text variant="heading" accessibilityRole="header" style={s.flex} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {children}
    </Card>
  );
}

/**
 * Advocate: add documents to a case by uploading files or scanning pages with
 * the camera. Opened from the documents list, a case (?case=…&folder=…) or the
 * dashboard's quick action. First the case, then how to add.
 */
export function DocumentAddScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ case?: string; folder?: string; mode?: string }>();
  const [caseUuid, setCaseUuid] = useState(params.case ?? '');
  const [mode, setMode] = useState<Mode>(params.mode === 'scan' ? 'scan' : 'upload');
  const initialFolder = caseUuid === params.case ? (params.folder ?? '') : '';
  const record = useCase(caseUuid);
  const folders = useFolders(caseUuid).data ?? [];
  const archived = record.data?.case.archived ?? false;

  return (
    <Screen testID="document-add">
      <Stack.Screen options={{ title: t('documents.addPage.title') }} />

      <StepCard icon={Briefcase} title={t('documents.addPage.case')}>
        {caseUuid ? (
          <View style={styles.chosen} testID="chosen-case">
            <IconTile icon={Briefcase} tone="primary" size="sm" />
            <View style={s.flex}>
              <Text weight="semibold" numberOfLines={1}>
                {record.data?.case.title ?? t('practice.loading')}
              </Text>
              {record.data?.case.case_number ? <Text variant="caption">{record.data.case.case_number}</Text> : null}
            </View>
            <IconAction icon={X} label={t('documents.addPage.changeCase')} onPress={() => setCaseUuid('')} testID="change-case" />
          </View>
        ) : (
          <CaseChooser onPick={setCaseUuid} />
        )}
        {record.isError ? <Notice tone="danger" message={t('documents.addPage.caseNotFound')} /> : null}
      </StepCard>

      {caseUuid && archived ? <Notice tone="warning" message={t('documents.addPage.caseArchived')} /> : null}

      {caseUuid && record.data && !archived ? (
        <StepCard icon={mode === 'upload' ? Upload : ScanLine} tone="accent" title={t('documents.addPage.how')}>
          <SegmentedControl<Mode>
            label={t('documents.addPage.how')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'upload', label: t('documents.addPage.upload'), icon: Upload },
              { value: 'scan', label: t('documents.addPage.scan'), icon: ScanLine },
            ]}
            testID="add-mode"
          />
          {mode === 'upload' ? (
            <UploadSection
              key={`upload-${caseUuid}`}
              caseUuid={caseUuid}
              folders={folders}
              initialFolder={initialFolder}
              onDone={(items) => {
                if (items.length === 1) router.replace(documentRoutes.document(items[0].uuid));
              }}
            />
          ) : (
            <ScanSection
              key={`scan-${caseUuid}`}
              caseUuid={caseUuid}
              folders={folders}
              initialFolder={initialFolder}
              onDone={(detail) => router.replace(documentRoutes.document(detail.document.uuid))}
            />
          )}
        </StepCard>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 2 },
  chosen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm + 2,
    padding: tokens.space.sm + 2,
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.color.primarySoft,
  },
  none: { alignItems: 'center', gap: tokens.space.sm + 4, paddingVertical: tokens.space.md },
  noneText: { textAlign: 'center' },
  center: { alignSelf: 'center' },
  empty: { paddingVertical: tokens.space.sm, textAlign: 'center' },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm + 2,
    paddingVertical: tokens.space.sm + 2,
    paddingHorizontal: tokens.space.xs,
    minHeight: tokens.layout.touchTarget,
    borderRadius: tokens.radius.control,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  pressed: { backgroundColor: tokens.color.primarySoft },
}));
