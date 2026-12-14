import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Briefcase, ScanLine, Upload, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, Notice, SegmentedControl, TextField } from '@/components/ui';
import { IconAction } from '@/features/documents/components';
import { Section, practiceStyles as s } from '@/features/practice/components';
import { useDebouncedValue } from '@/features/practice/hooks';
import { useCase, useCases } from '@/features/practice/queries';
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
  return (
    <View style={s.gap}>
      <TextField
        label={t('documents.addPage.findCase')}
        placeholder={t('practice.cases.searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        returnKeyType="search"
        testID="case-search"
      />
      <View style={styles.results} accessibilityLabel={t('documents.addPage.caseResults')}>
        {items.length === 0 ? (
          <Text variant="small" style={styles.result}>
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
              <View style={[s.wrapRow, { flexWrap: 'nowrap' }]}>
                <Briefcase size={16} color={tokens.color.muted} />
                <View style={s.flex}>
                  <Text weight="semibold" numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {[item.case_number, item.court_name].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </View>
            </Pressable>
          ))
        )}
      </View>
    </View>
  );
}

/**
 * Advocate: add documents to a case by uploading files or scanning pages with
 * the camera. Opened from the documents list, a case (?case=…&folder=…) or the
 * dashboard's quick action.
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
      <Text variant="small">{t('documents.addPage.description')}</Text>

      <Section title={t('documents.addPage.case')}>
        {caseUuid ? (
          <View style={[s.wrapRow, { flexWrap: 'nowrap' }]} testID="chosen-case">
            <Briefcase size={18} color={tokens.color.primary} />
            <View style={s.flex}>
              <Text weight="semibold">{record.data?.case.title ?? t('practice.loading')}</Text>
              {record.data?.case.case_number ? <Text variant="caption">{record.data.case.case_number}</Text> : null}
            </View>
            <IconAction icon={X} label={t('documents.addPage.changeCase')} onPress={() => setCaseUuid('')} testID="change-case" />
          </View>
        ) : (
          <CaseChooser onPick={setCaseUuid} />
        )}
        {record.isError ? <Notice tone="danger" message={t('documents.addPage.caseNotFound')} /> : null}
      </Section>

      {caseUuid && archived ? <Notice tone="warning" message={t('documents.addPage.caseArchived')} /> : null}

      {caseUuid && record.data && !archived ? (
        <Card padding="lg">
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
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  results: { borderWidth: 1, borderColor: tokens.color.border, borderRadius: tokens.radius.control },
  result: { paddingHorizontal: tokens.space.sm, paddingVertical: tokens.space.sm, minHeight: tokens.layout.touchTarget, justifyContent: 'center' },
  divider: { borderTopWidth: 1, borderTopColor: tokens.color.border },
  pressed: { backgroundColor: tokens.color.primarySoft },
}));
