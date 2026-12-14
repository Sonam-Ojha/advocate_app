import { Link } from 'expo-router';
import { FilePlus2, FileText, FolderPlus, Pencil, ScanLine, SearchX, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, EmptyState, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { ChoiceChips, ConfirmAction, Pager, QueryState, practiceStyles as s } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';

import { DocumentRow } from './components';
import { useDocuments, useFolderMutations, useFolders } from './queries';
import { documentRoutes } from './routes';

/** A case's documents: folders, search, the list and links to upload or scan more. */
export function CaseDocumentsSection({ caseUuid, readOnly, total }: { caseUuid: string; readOnly: boolean; total?: number }) {
  const { t } = useTranslation();
  const [folder, setFolder] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [page, setPage] = usePage(JSON.stringify([folder, q]));
  const [form, setForm] = useState<'new' | 'rename' | null>(null);
  const [name, setName] = useState('');
  const folders = useFolders(caseUuid);
  const mutations = useFolderMutations(caseUuid);
  const query = useDocuments({ case: caseUuid, folder, q, page, sort: 'recent' });
  const data = query.data;
  const current = (folders.data ?? []).find((f) => f.uuid === folder);
  const activeMutation = form === 'new' ? mutations.create : mutations.rename;
  const folderError = fieldErrors(activeMutation.error).name ?? formError(activeMutation.error, t('practice.saveError'), t('auth.networkError')) ?? undefined;
  const removeError = formError(mutations.remove.error, t('practice.saveError'), t('auth.networkError'));
  const target = folder && folder !== 'none' ? folder : undefined;

  const openForm = (mode: 'new' | 'rename') => {
    setName(mode === 'rename' ? (current?.name ?? '') : '');
    setForm(mode);
  };
  const saveFolder = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (form === 'new') {
      mutations.create.mutate(trimmed, {
        onSuccess: (created) => {
          setForm(null);
          setFolder(created.uuid);
        },
      });
    } else if (current) {
      mutations.rename.mutate({ uuid: current.uuid, name: trimmed }, { onSuccess: () => setForm(null) });
    }
  };

  return (
    <View style={s.gap} testID="case-documents">
      {!readOnly ? (
        <View style={s.wrapRow}>
          <Link href={documentRoutes.newDocument({ case: caseUuid, folder: target })} asChild>
            <Button title={t('documents.addPage.upload')} size="sm" icon={FilePlus2} testID="case-upload" />
          </Link>
          <Link href={documentRoutes.newDocument({ case: caseUuid, folder: target, mode: 'scan' })} asChild>
            <Button title={t('documents.addPage.scan')} size="sm" variant="secondary" icon={ScanLine} testID="case-scan" />
          </Link>
          <Button title={t('documents.folders.new')} size="sm" variant="secondary" icon={FolderPlus} onPress={() => openForm('new')} testID="new-folder" />
        </View>
      ) : null}

      {form ? (
        <Card>
          <TextField label={t('documents.folders.name')} value={name} maxLength={80} onChangeText={setName} error={folderError} autoFocus testID="folder-name" />
          <View style={s.wrapRow}>
            <Button title={t('practice.cancel')} variant="ghost" size="sm" onPress={() => setForm(null)} />
            <Button title={t('documents.folders.save')} size="sm" loading={activeMutation.isPending} disabled={name.trim() === ''} onPress={saveFolder} testID="save-folder" />
          </View>
        </Card>
      ) : null}

      <Card>
        <TextField
          label={t('documents.search')}
          placeholder={t('documents.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          returnKeyType="search"
        />
        <ChoiceChips<string>
          label={t('documents.folders.title')}
          value={folder}
          onChange={(value) => {
            setFolder(value);
            setForm(null);
          }}
          options={[
            { value: '', label: total !== undefined ? `${t('documents.folders.all')} (${total})` : t('documents.folders.all') },
            { value: 'none', label: t('documents.folders.unfiled') },
            ...(folders.data ?? []).map((f) => ({ value: f.uuid, label: `${f.name} (${f.documents_count})` })),
          ]}
          testID="folder-filter"
        />
        {current && !readOnly ? (
          <View style={s.wrapRow}>
            <Button title={t('practice.edit')} variant="ghost" size="sm" icon={Pencil} accessibilityLabel={t('documents.folders.rename', { name: current.name })} onPress={() => openForm('rename')} />
            {current.documents_count === 0 ? (
              <ConfirmAction
                label={t('documents.folders.delete')}
                question={t('documents.folders.deleteConfirm', { name: current.name })}
                confirmLabel={t('documents.folders.delete')}
                icon={Trash2}
                variant="danger"
                pending={mutations.remove.isPending}
                onConfirm={() => mutations.remove.mutate(current.uuid, { onSuccess: () => setFolder('') })}
              />
            ) : (
              <Text variant="caption">{t('documents.folders.notEmpty')}</Text>
            )}
          </View>
        ) : null}
        {removeError ? <Notice tone="danger" message={removeError} /> : null}
      </Card>

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {data ? (
        data.items.length === 0 ? (
          <Card>
            {folder || q ? (
              <EmptyState icon={SearchX} title={t('documents.noMatchesTitle')} description={t('documents.case.noneHere')} />
            ) : (
              <EmptyState icon={FileText} title={t('documents.case.emptyTitle')} description={t('documents.case.emptyDescription')} />
            )}
          </Card>
        ) : (
          <Card padding="none" style={s.listCard} testID="case-documents-list">
            {data.items.map((item, index) => (
              <DocumentRow key={item.uuid} item={item} first={index === 0} showCase={false} />
            ))}
          </Card>
        )
      ) : null}
      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </View>
  );
}
