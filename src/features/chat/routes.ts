import type { Href } from 'expo-router';

/**
 * Links to the chat screens (Phase 14). Advocates and clients each have a Chat tab (a stack):
 * `/advocate/chat/…` and `/client/chat/…`; groups and the community are advocate-only.
 * Built in one place: typed routes list dynamic routes only in their `[uuid]` form, hence the cast.
 */
const href = (path: string) => path as Href;

export type ChatRole = 'advocate' | 'client';
export type ChatSection = 'chats' | 'groups' | 'community';

export function chatRoutes(role: ChatRole) {
  const base = `/${role}/chat`;
  return {
    /** Chat home, optionally on the Groups or Community section (advocates). */
    home: (section?: ChatSection) => href(section && section !== 'chats' ? `${base}?tab=${section}` : base),
    conversation: (uuid: string) => href(`${base}/${uuid}`),
    info: (uuid: string) => href(`${base}/${uuid}/info`),
    newChat: href(`${base}/new`),
    /** Chat wallpaper: for every chat, or (with `chat`) for one chat, whose name the screen shows. */
    wallpaper: (chat?: string, name?: string) => {
      const query = chat ? `?chat=${encodeURIComponent(chat)}${name ? `&name=${encodeURIComponent(name)}` : ''}` : '';
      return href(`${base}/wallpaper${query}`);
    },
    newGroup: href(`${base}/groups/new`),
    discoverGroups: href(`${base}/groups/discover`),
    groupInvitations: href(`${base}/groups/invitations`),
    /** A group's public page (join or request), e.g. from a push notification. */
    group: (uuid: string) => href(`${base}/groups/${uuid}`),
  };
}
