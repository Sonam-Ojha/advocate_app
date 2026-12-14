import type { Href } from 'expo-router';

/**
 * Links to the court tracker (Phase 12). It lives in the advocate's "Hearings" tab (third section) and a
 * case's "Court" section; typed routes list dynamic routes only in their `[uuid]` form, hence the cast.
 */
const href = (path: string) => path as Href;

export const courtRoutes = {
  /** Live board, my cause list and the court list. */
  home: href('/advocate/hearings?view=court'),
  /** One court room today: current item, my matters, report form, today's reports. */
  room: (uuid: string) => href(`/advocate/hearings/courts/${uuid}`),
  /** The case screen opened on its "Court" section. */
  caseCourt: (uuid: string) => href(`/advocate/cases/${uuid}?tab=court`),
};
