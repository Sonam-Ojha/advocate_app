import type { Href } from 'expo-router';

/**
 * Links to the hearings calendar, hearing screens and tasks (Phase 07), built
 * in one place (typed routes list dynamic routes only in their `[uuid]` form,
 * hence the cast). Hearings and tasks share the advocate's "Hearings" tab.
 */
const href = (path: string) => path as Href;

function withQuery(path: string, params: Record<string, string | undefined>): Href {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const query = search.toString();
  return href(query ? `${path}?${query}` : path);
}

export const hearingRoutes = {
  /** Calendar (default) or the task list (`view: 'tasks'`). */
  home: (view?: 'calendar' | 'tasks') => withQuery('/advocate/hearings', { view: view === 'tasks' ? 'tasks' : undefined }),
  /** Schedule form; `case` and `date` (YYYY-MM-DD) are preselected when given. */
  newHearing: (options: { case?: string; date?: string } = {}) => withQuery('/advocate/hearings/new', options),
  hearing: (uuid: string) => href(`/advocate/hearings/${uuid}`),
  editHearing: (uuid: string) => href(`/advocate/hearings/${uuid}/edit`),
};

export const taskRoutes = {
  tasks: href('/advocate/hearings?view=tasks'),
  /** New task form; `case` preselects the case, `date` the due date. */
  newTask: (options: { case?: string; date?: string } = {}) => withQuery('/advocate/hearings/tasks/new', options),
  task: (uuid: string) => href(`/advocate/hearings/tasks/${uuid}`),
};
