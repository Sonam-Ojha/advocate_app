import type { Href } from 'expo-router';

/**
 * Links to the practice screens. Dynamic segments are built here in one place;
 * the cast is needed because the generated typed-route union lists dynamic
 * routes only in their `[uuid]` form.
 */
const href = (path: string) => path as Href;

export const practiceRoutes = {
  cases: href('/advocate/cases'),
  newCase: href('/advocate/cases/new'),
  newCaseFor: (clientUuid: string) => href(`/advocate/cases/new?client=${encodeURIComponent(clientUuid)}`),
  case: (uuid: string) => href(`/advocate/cases/${uuid}`),
  editCase: (uuid: string) => href(`/advocate/cases/${uuid}/edit`),
  clients: href('/advocate/clients'),
  newClient: href('/advocate/clients/new'),
  client: (uuid: string) => href(`/advocate/clients/${uuid}`),
  editClient: (uuid: string) => href(`/advocate/clients/${uuid}/edit`),
  myCases: href('/client/cases'),
  myCase: (uuid: string) => href(`/client/cases/${uuid}`),
};
