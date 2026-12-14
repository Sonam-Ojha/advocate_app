import type { Href } from 'expo-router';

/**
 * Links to the chamber screens (Phase 08). They live in the advocate's
 * Settings tab (a stack). Built in one place: typed routes list dynamic
 * routes only in their `[uuid]` form, hence the cast.
 */
const href = (path: string) => path as Href;

export const CHAMBER_TABS = ['overview', 'members', 'invitations', 'roles', 'audit'] as const;
export type ChamberTab = (typeof CHAMBER_TABS)[number];

export const chamberRoutes = {
  settings: href('/advocate/settings'),
  home: href('/advocate/settings/chambers'),
  newChamber: href('/advocate/settings/chambers/new'),
  /** Chamber detail, optionally opened on a section (`?tab=members`). */
  chamber: (uuid: string, tab?: ChamberTab) => href(`/advocate/settings/chambers/${uuid}${tab && tab !== 'overview' ? `?tab=${tab}` : ''}`),
  editChamber: (uuid: string) => href(`/advocate/settings/chambers/${uuid}/edit`),
  member: (uuid: string, user: string) => href(`/advocate/settings/chambers/${uuid}/members/${user}`),
};
