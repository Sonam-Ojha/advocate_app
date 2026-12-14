/**
 * Voice messages (Phase 14, D10): recorded with `expo-audio` (M4A on phones and tablets; the web
 * build records WebM) up to `limits.voice_max_seconds`, and played from the protected file
 * (bearer header on native; an in-memory object URL on the web). Nothing is played from a
 * public link.
 */
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import type { PickedFile } from '@/features/documents/types';
import { apiBlob, apiUrl, authHeaders } from '@/lib/api/client';
import { tokens } from '@/theme/tokens';

import { formatDuration } from './format';
import type { Attachment } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

export function VoicePlayer({ attachment, mine }: { attachment: Attachment; mine: boolean }) {
  const { t } = useTranslation();
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const objectUrl = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  const toggle = async () => {
    setError(false);
    try {
      if (status.playing) {
        player.pause();
        return;
      }
      if (!loaded) {
        const path = `/chat/attachments/${attachment.uuid}`;
        if (Platform.OS === 'web') {
          objectUrl.current = URL.createObjectURL(await apiBlob(path));
          player.replace({ uri: objectUrl.current });
        } else {
          player.replace({ uri: apiUrl(path), headers: authHeaders() });
        }
        setLoaded(true);
      } else if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration)) {
        await player.seekTo(0);
      }
      player.play();
    } catch {
      setError(true);
    }
  };

  const total = status.duration > 0 ? status.duration : (attachment.duration_seconds ?? 0);
  const progress = total > 0 ? Math.min(1, status.currentTime / total) : 0;
  const foreground = mine ? c.primaryForeground : c.primary;

  return (
    <View style={styles.player} testID={`voice-${attachment.uuid}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? t('chat.voice.pause') : t('chat.voice.play', { duration: formatDuration(total) })}
        onPress={() => void toggle()}
        style={[styles.playButton, { backgroundColor: mine ? c.primaryHover : c.primarySoft }]}
        testID={`voice-toggle-${attachment.uuid}`}
      >
        {status.playing ? <Pause size={18} color={foreground} /> : <Play size={18} color={foreground} />}
      </Pressable>
      <View style={styles.track}>
        <View style={[styles.trackBase, { backgroundColor: mine ? c.primaryHover : c.border }]}>
          <View style={[styles.trackFill, { width: `${Math.round(progress * 100)}%`, backgroundColor: foreground }]} />
        </View>
        <Text variant="caption" style={mine ? styles.onPrimary : undefined}>
          {status.playing || status.currentTime > 0 ? `${formatDuration(status.currentTime)} / ${formatDuration(total)}` : formatDuration(total)}
        </Text>
        {error ? (
          <Text variant="caption" tone={mine ? 'inverse' : 'danger'}>
            {t('chat.voice.playFailed')}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export type RecorderPhase = 'idle' | 'recording' | 'denied' | 'error';

/**
 * Records one voice message. `start()` asks for the microphone first; `finish()` returns the
 * file (M4A on native, WebM on the web) and its length; recording stops by itself at `maxSeconds`.
 */
export function useVoiceRecorder(maxSeconds: number, onLimit: () => void) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const seconds = Math.floor((state.durationMillis || 0) / 1000);

  const start = useCallback(async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setPhase('denied');
        return false;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase('recording');
      return true;
    } catch {
      setPhase('error');
      return false;
    }
  }, [recorder]);

  const stop = useCallback(async () => {
    try {
      await recorder.stop();
    } catch {
      // Already stopped.
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  }, [recorder]);

  /** Stops and returns the recording (null when nothing usable was recorded). */
  const finish = useCallback(async (): Promise<{ file: PickedFile; duration: number } | null> => {
    const duration = Math.max(1, Math.round(recorder.currentTime || state.durationMillis / 1000 || 0));
    await stop();
    setPhase('idle');
    const uri = recorder.uri;
    if (!uri) return null;
    const web = Platform.OS === 'web';
    const name = `voice-${Date.now()}.${web ? 'webm' : 'm4a'}`;
    const mimeType = web ? 'audio/webm' : 'audio/mp4';
    let file: File | undefined;
    if (web) {
      const blob = await (await fetch(uri)).blob();
      file = new File([blob], name, { type: blob.type || mimeType });
    }
    return { file: { uri, name, mimeType, size: file?.size ?? null, file }, duration };
  }, [recorder, state.durationMillis, stop]);

  const cancel = useCallback(async () => {
    await stop();
    setPhase('idle');
  }, [stop]);

  const limitReached = phase === 'recording' && maxSeconds > 0 && seconds >= maxSeconds;
  useEffect(() => {
    if (limitReached) onLimit();
  }, [limitReached, onLimit]);

  return { phase, seconds, start, finish, cancel, reset: () => setPhase('idle') };
}

const styles = themedStyles(() => StyleSheet.create({
  player: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minWidth: 200 },
  playButton: { width: tokens.layout.touchTarget - 4, height: tokens.layout.touchTarget - 4, borderRadius: tokens.radius.pill, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, gap: tokens.space.xxs },
  trackBase: { height: 4, borderRadius: tokens.radius.pill, overflow: 'hidden' },
  trackFill: { height: 4 },
  onPrimary: { color: c.primaryForeground },
}));
