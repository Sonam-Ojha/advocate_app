import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { ChoiceChips } from '@/features/practice/components';
import { useDebouncedValue } from '@/features/practice/hooks';

import { courtStyles as s } from './components';
import { courtLabel } from './format';
import { useAddCourt, useAddCourtroom, useCourts } from './queries';
import { COURT_TYPES, type Court, type CourtroomRef, type CourtType } from './types';

export type PickedRoom = CourtroomRef & { court: Court };

/**
 * Choose a court room from the shared directory: search a court, pick it, pick the room.
 * A court or room that is not listed yet can be added on the spot (the same list serves every advocate).
 */
export function CourtroomPicker({ onChange, error }: { onChange: (room: PickedRoom | null) => void; error?: string }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim());
  const courts = useCourts({ q, per_page: 12 });
  const [court, setCourt] = useState<Court | null>(null);
  const [roomUuid, setRoomUuid] = useState('');
  const [adding, setAdding] = useState<'court' | 'room' | null>(null);

  const items = courts.data?.items ?? [];
  const options = court && !items.some((c) => c.uuid === court.uuid) ? [court, ...items] : items;
  const rooms = court?.courtrooms ?? [];

  const chooseCourt = (next: Court | null) => {
    setCourt(next);
    setRoomUuid('');
    setAdding(null);
    onChange(null);
  };
  const chooseRoom = (uuid: string, from: Court | null = court) => {
    setRoomUuid(uuid);
    const room = from?.courtrooms?.find((r) => r.uuid === uuid);
    onChange(room && from ? { ...room, court: from } : null);
  };

  return (
    <View style={s.gap} testID="courtroom-picker">
      <TextField label={t('courts.picker.search')} placeholder={t('courts.picker.searchPlaceholder')} value={search} onChangeText={setSearch} testID="court-search" />
      {options.length > 0 ? (
        <ChoiceChips
          label={t('courts.picker.court')}
          value={court?.uuid ?? ''}
          options={options.map((c) => ({ value: c.uuid, label: courtLabel(c) }))}
          onChange={(uuid) => chooseCourt(options.find((c) => c.uuid === uuid) ?? null)}
          testID="court-options"
        />
      ) : courts.data ? (
        <Text variant="small">{t('courts.picker.noCourts')}</Text>
      ) : null}
      {court ? (
        rooms.length > 0 ? (
          <ChoiceChips
            label={t('courts.picker.room')}
            value={roomUuid}
            options={rooms.map((r) => ({ value: r.uuid, label: [r.name, r.judge_name].filter(Boolean).join(' · ') }))}
            onChange={(uuid) => chooseRoom(uuid)}
            error={error}
            testID="room-options"
          />
        ) : (
          <Text variant="small">{t('courts.picker.noRooms')}</Text>
        )
      ) : null}
      {error && (!court || rooms.length === 0) ? (
        <Text variant="small" tone="danger">
          {error}
        </Text>
      ) : null}
      <View style={s.wrap}>
        <Button title={t('courts.picker.addCourt')} variant="ghost" size="sm" icon={Plus} onPress={() => setAdding(adding === 'court' ? null : 'court')} testID="add-court" />
        {court ? (
          <Button title={t('courts.picker.addRoom')} variant="ghost" size="sm" icon={Plus} onPress={() => setAdding(adding === 'room' ? null : 'room')} testID="add-room" />
        ) : null}
      </View>
      {adding === 'court' ? (
        <AddCourtForm
          initialName={search.trim()}
          onAdded={(added) => {
            chooseCourt(added);
            setSearch('');
          }}
        />
      ) : null}
      {adding === 'room' && court ? (
        <AddRoomForm
          court={court}
          onAdded={(room) => {
            const next = { ...court, courtrooms: [...(court.courtrooms ?? []).filter((r) => r.uuid !== room.uuid), room] };
            setCourt(next);
            setAdding(null);
            chooseRoom(room.uuid, next);
          }}
        />
      ) : null}
    </View>
  );
}

/** Add a court to the shared directory (or get the one already listed under that name and city). */
function AddCourtForm({ initialName = '', onAdded }: { initialName?: string; onAdded: (court: Court) => void }) {
  const { t } = useTranslation();
  const add = useAddCourt();
  const [name, setName] = useState(initialName);
  const [type, setType] = useState<CourtType>('district_court');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const errors = fieldErrors(add.error);
  const message = formError(add.error, t('practice.saveError'), t('auth.networkError'));

  return (
    <View style={s.form} testID="add-court-form">
      <Text variant="small">{t('courts.picker.sharedNote')}</Text>
      {message && Object.keys(errors).length === 0 ? <Notice tone="danger" message={message} /> : null}
      <TextField label={t('courts.picker.courtName')} placeholder={t('courts.picker.courtNamePlaceholder')} value={name} maxLength={200} onChangeText={setName} error={errors.name} testID="court-name" />
      <ChoiceChips label={t('courts.picker.courtType')} value={type} options={COURT_TYPES.map((value) => ({ value, label: t(`courts.type.${value}`) }))} onChange={setType} error={errors.type} />
      <TextField label={t('courts.picker.city')} value={city} maxLength={100} onChangeText={setCity} error={errors.city} testID="court-city" />
      <TextField label={t('courts.picker.state')} value={state} maxLength={100} onChangeText={setState} error={errors.state} />
      <Button
        title={t('courts.picker.saveCourt')}
        variant="secondary"
        size="sm"
        loading={add.isPending}
        disabled={name.trim().length < 3}
        testID="save-court"
        onPress={() => add.mutate({ name: name.trim(), type, city: city.trim() || null, state: state.trim() || null }, { onSuccess: onAdded })}
      />
    </View>
  );
}

function AddRoomForm({ court, onAdded }: { court: Court; onAdded: (room: CourtroomRef) => void }) {
  const { t } = useTranslation();
  const add = useAddCourtroom();
  const [name, setName] = useState('');
  const [judge, setJudge] = useState('');
  const errors = fieldErrors(add.error);
  const message = formError(add.error, t('practice.saveError'), t('auth.networkError'));

  return (
    <View style={s.form} testID="add-room-form">
      <Text variant="small">{t('courts.picker.roomFor', { court: courtLabel(court) })}</Text>
      {message && Object.keys(errors).length === 0 ? <Notice tone="danger" message={message} /> : null}
      <TextField label={t('courts.picker.roomName')} placeholder={t('courts.picker.roomNamePlaceholder')} value={name} maxLength={100} onChangeText={setName} error={errors.name} testID="room-name" />
      <TextField label={t('courts.picker.judge')} value={judge} maxLength={150} onChangeText={setJudge} error={errors.judge_name} />
      <Button
        title={t('courts.picker.saveRoom')}
        variant="secondary"
        size="sm"
        loading={add.isPending}
        disabled={name.trim() === ''}
        testID="save-room"
        onPress={() => add.mutate({ court: court.uuid, name: name.trim(), judge_name: judge.trim() || null }, { onSuccess: (room) => onAdded(room) })}
      />
    </View>
  );
}
