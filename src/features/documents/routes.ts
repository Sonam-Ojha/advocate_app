import type { Href } from 'expo-router';

/**
 * Links to the document screens, built in one place (typed routes list
 * dynamic routes only in their `[uuid]` form, hence the cast).
 */
const href = (path: string) => path as Href;

export const documentRoutes = {
  documents: href('/advocate/documents'),
  /** Add page; `case` and `folder` preselect where the documents go, `mode=scan` opens the scanner. */
  newDocument: (options: { case?: string; folder?: string; mode?: 'scan' } = {}) => {
    const params = new URLSearchParams();
    if (options.case) params.set('case', options.case);
    if (options.folder) params.set('folder', options.folder);
    if (options.mode) params.set('mode', options.mode);
    const query = params.toString();
    return href(`/advocate/documents/new${query ? `?${query}` : ''}`);
  },
  document: (uuid: string) => href(`/advocate/documents/${uuid}`),
  myDocuments: href('/client/documents'),
  myDocument: (uuid: string) => href(`/client/documents/${uuid}`),
};
