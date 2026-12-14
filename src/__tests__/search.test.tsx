import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { Text } from 'react-native';

import SearchRoute from '@/app/search';
import { recentSearchKey, withRecent } from '@/features/search/recent';
import { searchHref } from '@/features/search/links';
import { resultSubtitle } from '@/features/search/SearchScreen';
import type { SearchItem } from '@/features/search/types';
import { makeUser, rootLayoutFor } from '@/test/utils';

const user = makeUser(['advocate'], { uuid: 'user-1' });

const caseItem: SearchItem = {
  type: 'cases',
  uuid: 'case-1',
  title: 'Sharma v. State of UP',
  subtitle: 'Crl.A. 12/2026',
  meta: {},
  link: { type: 'case', case: 'case-1' },
};

function respond(data: unknown) {
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true, data }) } as Response);
}

/** Stubs /search; records every query string. */
function mockSearch() {
  const urls: string[] = [];
  global.fetch = jest.fn((url: string) => {
    const value = String(url);
    if (!value.includes('/search?')) return Promise.reject(new Error(`Unmocked ${value}`));
    urls.push(value);
    const params = new URL(value).searchParams;
    const q = params.get('q') ?? '';
    const type = params.get('type');
    if (q.toLowerCase().includes('nothing')) return respond({ query: q, groups: [] });
    if (type === 'clients') {
      const page = Number(params.get('page') ?? '1');
      return respond({
        query: q,
        type,
        items: [{ type: 'clients', uuid: `client-${page}`, title: `Ravi Sharma ${page}`, subtitle: null, meta: {}, link: { type: 'client', client: `client-${page}` } }],
        pagination: { page, per_page: 15, total: 2, last_page: 2 },
      });
    }
    return respond({
      query: q,
      groups: [
        { type: 'cases', total: 1, items: [caseItem] },
        { type: 'clients', total: 7, items: [{ type: 'clients', uuid: 'client-1', title: 'Ravi Sharma', subtitle: null, meta: {}, link: { type: 'client', client: 'client-1' } }] },
      ],
    });
  }) as unknown as typeof fetch;
  return urls;
}

function routes() {
  return {
    _layout: rootLayoutFor(user),
    search: SearchRoute,
    'advocate/index': () => <Text>advocate-home</Text>,
    'advocate/cases/[uuid]': () => <Text>case-detail-stub</Text>,
    'advocate/clients/[uuid]': () => <Text>client-detail-stub</Text>,
  };
}

async function type(text: string) {
  await fireEvent.changeText(screen.getByTestId('search-input'), text);
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('universal search', () => {
  it('waits for the person to stop typing before searching (debounce)', async () => {
    const urls = mockSearch();
    await renderRouter(routes(), { initialUrl: '/search' });
    await type('Sh');
    await type('Sha');
    await type('Sharma');
    await act(() => jest.advanceTimersByTime(200));
    expect(urls).toHaveLength(0);

    await act(() => jest.advanceTimersByTime(400));
    expect(await screen.findByTestId('search-group-cases')).toBeTruthy();
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('q=Sharma');
  });

  it('starts a search from ?q= in the address', async () => {
    const urls = mockSearch();
    await renderRouter(routes(), { initialUrl: '/search?q=Sharma' });
    await act(() => jest.advanceTimersByTime(400));
    expect(await screen.findByTestId('search-group-cases')).toBeTruthy();
    expect(urls[0]).toContain('q=Sharma');
    expect(screen.getByTestId('search-input').props.value).toBe('Sharma');
  });

  it('asks for two characters and reports no results honestly', async () => {
    mockSearch();
    await renderRouter(routes(), { initialUrl: '/search' });
    await type('S');
    await act(() => jest.advanceTimersByTime(400));
    expect(screen.getByText('Keep typing')).toBeTruthy();

    await type('nothing here');
    await act(() => jest.advanceTimersByTime(400));
    expect(await screen.findByText('No results')).toBeTruthy();
  });

  it('groups results and highlights the words typed', async () => {
    mockSearch();
    await renderRouter(routes(), { initialUrl: '/search' });
    await type('sharma');
    await act(() => jest.advanceTimersByTime(400));
    const cases = await screen.findByTestId('search-group-cases');
    expect(within(cases).getByText('Cases')).toBeTruthy();
    const result = within(cases).getByTestId('search-result-cases-case-1');
    expect(within(result).getAllByTestId('search-highlight').map((node) => node.props.children)).toEqual(['Sharma']);
    expect(screen.getByTestId('search-show-all-clients')).toBeTruthy();
  });

  it('shows one category with pages', async () => {
    const urls = mockSearch();
    await renderRouter(routes(), { initialUrl: '/search' });
    await type('sharma');
    await act(() => jest.advanceTimersByTime(400));
    await fireEvent.press(await screen.findByTestId('search-show-all-clients'));
    expect(await screen.findByText('Ravi Sharma 1', { exact: false })).toBeTruthy();
    expect(urls.at(-1)).toContain('type=clients');
    await fireEvent.press(screen.getByTestId('search-load-more'));
    expect(await screen.findByTestId('search-result-clients-client-2')).toBeTruthy();
    expect(urls.at(-1)).toContain('page=2');
  });

  it('opens a result and remembers the search on this device only', async () => {
    const urls = mockSearch();
    await renderRouter(routes(), { initialUrl: '/search' });
    await type('sharma');
    await act(() => jest.advanceTimersByTime(400));
    await fireEvent.press(await screen.findByTestId('search-result-cases-case-1'));
    expect(screen).toHavePathname('/advocate/cases/case-1');
    expect(screen.getByText('case-detail-stub')).toBeTruthy();
    await act(() => Promise.resolve());
    expect(JSON.parse((await AsyncStorage.getItem(recentSearchKey('user-1'))) ?? '[]')).toEqual(['sharma']);
    // Recent searches never go to the server.
    expect(urls.every((url) => !url.includes('recent'))).toBe(true);
  });

  it('lists, reruns and clears recent searches', async () => {
    await AsyncStorage.setItem(recentSearchKey('user-1'), JSON.stringify(['bail order', 'sharma']));
    mockSearch();
    await renderRouter(routes(), { initialUrl: '/search' });
    expect(await screen.findByTestId('recent-bail order')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('recent-sharma'));
    expect(screen.getByTestId('search-input').props.value).toBe('sharma');

    await type('');
    await fireEvent.press(screen.getByTestId('recent-clear'));
    expect(screen.getByText('Your recent searches will appear here.')).toBeTruthy();
    await act(() => Promise.resolve());
    expect(await AsyncStorage.getItem(recentSearchKey('user-1'))).toBeNull();
  });

  it('keeps recent searches newest first, without duplicates', () => {
    expect(withRecent(['Bail', 'sharma'], 'SHARMA')).toEqual(['SHARMA', 'Bail']);
    expect(withRecent(Array.from({ length: 8 }, (_, i) => `q${i}`), 'new')).toHaveLength(8);
  });
});

describe('search links', () => {
  it('maps every link type onto existing screens', () => {
    const at = (link: SearchItem['link'], role: 'advocate' | 'client' = 'advocate') => searchHref({ type: 'cases', uuid: 'x', link }, role);
    expect(at({ type: 'case', case: 'c1' })).toBe('/advocate/cases/c1');
    expect(at({ type: 'case', case: 'c1' }, 'client')).toBe('/client/cases/c1');
    expect(at({ type: 'client', client: 'k1' })).toBe('/advocate/clients/k1');
    expect(at({ type: 'note', note: 'n1', case: 'c1' })).toBe('/advocate/cases/c1?tab=notes');
    expect(at({ type: 'document', document: 'd1' }, 'client')).toBe('/client/documents/d1');
    expect(at({ type: 'library', source: 's1' })).toContain('s1');
    expect(at({ type: 'library', source: 's1' }, 'client')).toBeNull();
    expect(at({ type: 'conversation', conversation: 'v1' })).toContain('v1');
  });
});

describe('search result subtitles (Phase 15)', () => {
  const hearing = { uuid: 'h1', type: 'hearings', title: 'A v. B', subtitle: '2026-12-24', meta: { date: '2026-12-24', time: '14:15' }, link: { type: 'hearing', hearing: 'h1' } } as unknown as SearchItem;
  it('formats a hearing date and time in the UI language instead of showing the raw date', () => {
    expect(resultSubtitle(hearing, 'en')).not.toBe('2026-12-24');
    expect(resultSubtitle(hearing, 'en')).toContain('2026');
    expect(resultSubtitle(hearing, 'en')).toContain('·');
  });
  it('keeps the server subtitle for other types', () => {
    expect(resultSubtitle({ ...hearing, type: 'cases', subtitle: 'O.S. 1/2026' } as SearchItem, 'en')).toBe('O.S. 1/2026');
  });
});
