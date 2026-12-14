/**
 * Phase 18 (D4, D5): what the platform gate shows. Maintenance and a required update are known from `/config` (`app`) and from
 * any request the server refused with 503 `maintenance` / 426 `update_required` while the app was open; a configuration fetched
 * after a maintenance refusal that says maintenance is over wins. An optional update comes only from `/config` (latest version).
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { usePublicConfig } from '@/features/system/queries';
import { appPlatform, appVersion, compareVersions, onPlatformRefusal, type PlatformRefusal } from '@/lib/api/platformGate';

export interface GateState {
  maintenance: { message: string | null; endsAt: string | null } | null;
  update: { message: string | null; storeUrl: string | null } | null;
  optionalUpdate: { storeUrl: string | null } | null;
}

const pick = (language: string, text: { en: string | null; hi: string | null } | undefined): string | null =>
  (language.startsWith('hi') ? text?.hi || text?.en : text?.en) || null;

export function usePlatformGate(): GateState {
  const { i18n } = useTranslation();
  const config = usePublicConfig();
  // A refusal stands until a configuration newer than the one we had when it arrived says otherwise.
  const [refused, setRefused] = useState<{ refusal: PlatformRefusal; configAt: number } | null>(null);
  const configAt = useRef(config.dataUpdatedAt);
  useEffect(() => {
    configAt.current = config.dataUpdatedAt;
  }, [config.dataUpdatedAt]);

  useEffect(() => onPlatformRefusal((refusal) => setRefused({ refusal, configAt: configAt.current })), []);

  const app = config.data?.app;
  const language = i18n.language;
  const fresh = refused !== null && config.dataUpdatedAt <= refused.configAt;

  let maintenance: GateState['maintenance'] = null;
  if (app?.maintenance.enabled) maintenance = { message: pick(language, app.maintenance.message), endsAt: app.maintenance.ends_at };
  else if (refused?.refusal.kind === 'maintenance' && (fresh || !app)) maintenance = { message: refused.refusal.message, endsAt: refused.refusal.endsAt };

  const platform = appPlatform();
  const version = appVersion();
  const policy = platform ? app?.versions[platform] : undefined;
  let update: GateState['update'] = null;
  let optionalUpdate: GateState['optionalUpdate'] = null;
  if (policy && version) {
    if (policy.minimum && compareVersions(version, policy.minimum) < 0) update = { message: pick(language, app?.versions.message), storeUrl: policy.store_url };
    else if (policy.latest && compareVersions(version, policy.latest) < 0) optionalUpdate = { storeUrl: policy.store_url };
  }
  // The server's refusal stands even before the configuration says so (it is checked against the same rule).
  if (!update && refused?.refusal.kind === 'update') update = { message: refused.refusal.message, storeUrl: refused.refusal.storeUrl ?? policy?.store_url ?? null };

  return { maintenance, update, optionalUpdate };
}

/** Only https store links are opened. */
export function safeStoreUrl(url: string | null | undefined): string | null {
  return typeof url === 'string' && /^https:\/\//i.test(url) ? url : null;
}
