import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import CaseDetail from '@/app/advocate/cases/[uuid]/index';
import CasesLayout from '@/app/advocate/cases/_layout';
import DocumentDetail from '@/app/advocate/documents/[uuid]';
import DocumentsLayout from '@/app/advocate/documents/_layout';
import DocumentsIndex from '@/app/advocate/documents/index';
import NewDocument from '@/app/advocate/documents/new';
import ClientLayout from '@/app/client/_layout';
import MyCaseDetail from '@/app/client/cases/[uuid]';
import MyCasesLayout from '@/app/client/cases/_layout';
import MyDocumentDetail from '@/app/client/documents/[uuid]';
import MyDocumentsLayout from '@/app/client/documents/_layout';
import MyDocumentsIndex from '@/app/client/documents/index';
import type { AuthUser } from '@/features/auth/types';
import { adjustCrop, parseTags, rotateCropClockwise } from '@/features/documents/forms';
import type { ClientDocument, DocumentDetail as Detail, DocumentItem, DocumentVersion } from '@/features/documents/types';
import type { LegalCase, Paginated } from '@/features/practice/types';
import { setAuthToken } from '@/lib/api/client';
import i18n from '@/lib/i18n';
import { makeUser, rootLayoutFor } from '@/test/utils';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-file-system', () => {
  const downloaded = { uri: 'file:///cache/documents/file', canPreview: jest.fn(() => Promise.resolve(true)), preview: jest.fn(() => Promise.resolve()) };
  class MockDirectory {
    exists = false;
    create() {}
    delete() {}
  }
  class MockFile {
    static downloadFileAsync = jest.fn(() => Promise.resolve(downloaded));
  }
  return { Directory: MockDirectory, File: MockFile, Paths: { cache: 'file:///cache' }, __downloaded: downloaded };
});

const DocumentPicker = jest.requireMock('expo-document-picker') as { getDocumentAsync: jest.Mock };
const ImagePicker = jest.requireMock('expo-image-picker') as { requestCameraPermissionsAsync: jest.Mock; launchCameraAsync: jest.Mock; launchImageLibraryAsync: jest.Mock };
const FileSystem = jest.requireMock('expo-file-system') as { File: { downloadFileAsync: jest.Mock }; __downloaded: { preview: jest.Mock } };

type Handler = (request: { method: string; path: string; search: URLSearchParams; body: unknown }) => { status?: number; body: unknown } | undefined;

/** Stubs fetch by API path. JSON bodies are parsed; multipart bodies stay FormData. */
function mockDocumentsApi(handler: Handler): jest.Mock {
  const mock = jest.fn((input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
    const result = handler({ method, path, search: url.searchParams, body });
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`));
    const status = result.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const page = <T,>(items: T[], total = items.length): Paginated<T> => ({
  items,
  pagination: { page: 1, per_page: 15, total, last_page: Math.max(1, Math.ceil(total / 15)) },
});
const requests = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input)), init: init as RequestInit | undefined }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path));
const formOf = (mock: jest.Mock, method: string, path: string) => requests(mock, method, path)[0].init?.body as FormData;

/**
 * Values appended to multipart forms. Jest's FormData turns React Native file
 * descriptors ({uri, name, type}) into strings, so the raw values are recorded here.
 */
let appended: [string, unknown][] = [];
const filesFor = (key: string) => appended.filter(([k]) => k === key).map(([, v]) => v as { uri: string; name: string; type: string });

beforeEach(() => {
  jest.clearAllMocks();
  appended = [];
  const original = FormData.prototype.append;
  jest.spyOn(FormData.prototype, 'append').mockImplementation(function (this: FormData, key: string, value: unknown, ...rest: unknown[]) {
    appended.push([key, value]);
    return (original as (...args: unknown[]) => void).call(this, key, value, ...rest);
  });
});

function version(overrides: Partial<DocumentVersion> = {}): DocumentVersion {
  return {
    uuid: 'ver-1',
    version_number: 1,
    source: 'upload',
    original_name: 'vakalatnama.pdf',
    extension: 'pdf',
    mime_type: 'application/pdf',
    size_bytes: 245_760,
    page_count: 2,
    width: null,
    height: null,
    previewable: true,
    ocr_status: 'completed',
    uploaded_by: { name: 'Asha Verma' },
    created_at: '2026-12-08T09:00:00+00:00',
    ...overrides,
  };
}

function makeDocument(overrides: Partial<DocumentItem> = {}): DocumentItem {
  return {
    uuid: 'doc-1',
    title: 'Vakalatnama signed',
    description: null,
    category: 'vakalatnama',
    access_level: 'case_team',
    archived_at: null,
    case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026', archived: false },
    folder: null,
    tags: ['High Court'],
    file: version(),
    versions_count: 1,
    text: { status: 'completed', engine: 'tesseract-js', languages: 'eng+hin', confidence: 91.5, excerpt: 'Vakalatnama वकालतनामा' },
    shared_with: [],
    uploaded_by: { name: 'Asha Verma' },
    can_change_access: true,
    created_at: '2026-12-08T09:00:00+00:00',
    updated_at: '2026-12-08T09:00:00+00:00',
    ...overrides,
  };
}

const detail = (doc: DocumentItem = makeDocument()): Detail => ({
  document: doc,
  versions: doc.file ? [doc.file] : [],
  case_clients: [{ uuid: 'client-1', name: 'Ravi Kumar', portal: true }],
});

function makeCase(overrides: Partial<LegalCase> = {}): LegalCase {
  return {
    uuid: 'case-1',
    title: 'Sharma v. State of UP',
    case_number: 'Crl.A. 12/2026',
    cnr_number: null,
    filing_year: 2026,
    category: 'criminal',
    case_type: null,
    court_name: 'District Court',
    court_location: null,
    judge_name: null,
    petitioner: null,
    respondent: null,
    opposing_advocate: null,
    client_side: null,
    status: 'active',
    priority: 'normal',
    filed_on: null,
    next_hearing_date: null,
    description: null,
    archived: false,
    archived_at: null,
    advocate: { uuid: 'adv-1', name: 'Asha Verma' },
    clients: [],
    acts: [],
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

const clientDocument: ClientDocument = {
  uuid: 'doc-1',
  title: 'Bail order',
  category: 'order',
  case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' },
  file: { extension: 'pdf', mime_type: 'application/pdf', size_bytes: 102_400, page_count: 1, previewable: true, updated_at: '2026-12-08T09:00:00+00:00' },
  shared_at: '2026-12-08T10:00:00+00:00',
  shared_by: { name: 'Asha Verma' },
};

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/welcome': () => <Text>welcome-stub</Text>,
    'advocate/_layout': AdvocateLayout,
    'advocate/index': () => <Text>advocate-home</Text>,
    'advocate/hearings': () => <Text>hearings</Text>,
    'advocate/clients': () => <Text>clients</Text>,
    'advocate/settings': () => <Text>settings</Text>,
    'advocate/cases/_layout': CasesLayout,
    'advocate/cases/index': () => <Text>cases</Text>,
    'advocate/cases/[uuid]/index': CaseDetail,
    'advocate/documents/_layout': DocumentsLayout,
    'advocate/documents/index': DocumentsIndex,
    'advocate/documents/new': NewDocument,
    'advocate/documents/[uuid]': DocumentDetail,
    'client/_layout': ClientLayout,
    'client/index': () => <Text>client-home</Text>,
    'client/settings': () => <Text>client-settings</Text>,
    'client/cases/_layout': MyCasesLayout,
    'client/cases/index': () => <Text>my-cases</Text>,
    'client/cases/[uuid]': MyCaseDetail,
    'client/documents/_layout': MyDocumentsLayout,
    'client/documents/index': MyDocumentsIndex,
    'client/documents/[uuid]': MyDocumentDetail,
  };
}

const advocate = (overrides: Partial<AuthUser> = {}) => makeUser(['advocate'], { name: 'Asha Verma', ...overrides });
const clientUser = () => makeUser(['client'], { name: 'Ravi Kumar' });

afterEach(async () => {
  jest.restoreAllMocks();
  setAuthToken(null);
  await act(() => i18n.changeLanguage('en'));
});

describe('document helpers', () => {
  it('parses comma-separated tags without duplicates', () => {
    expect(parseTags(' High Court, bail ,BAIL,, ')).toEqual(['High Court', 'bail']);
    expect(parseTags(Array.from({ length: 12 }, (_, i) => `t${i}`).join(','))).toHaveLength(10);
  });

  it('keeps crops inside the page and turns them with the page', () => {
    expect(adjustCrop({ x: 0, y: 0, width: 1, height: 1 }, 'nw', 0.1, 0.2)).toEqual({ x: 0.1, y: 0.2, width: 0.9, height: 0.8 });
    const turned = rotateCropClockwise({ x: 0.1, y: 0.2, width: 0.3, height: 0.4 });
    expect(turned?.x).toBeCloseTo(0.4);
    expect(turned).toMatchObject({ y: 0.1, width: 0.4, height: 0.3 });
  });
});

describe('advocate documents', () => {
  it('lists documents and filters by category through the API', async () => {
    const mock = mockDocumentsApi(({ method, path }) => (method === 'GET' && path === '/documents' ? ok(page([makeDocument()])) : undefined));
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/documents' });

    const row = await screen.findByTestId('document-row-doc-1');
    expect(within(row).getByText('Vakalatnama signed')).toBeTruthy();
    expect(within(row).getByText('#High Court')).toBeTruthy();

    await fireEvent.press(within(screen.getByTestId('category-filter')).getByRole('radio', { name: 'Order' }));
    await waitFor(() => expect(requests(mock, 'GET', '/documents').at(-1)!.url.searchParams.get('category')).toBe('order'));

    await fireEvent.press(row);
    await waitFor(() => expect(screen).toHavePathname('/advocate/documents/doc-1'));
  });

  it('opens the file in the device viewer with the token, never a public link', async () => {
    setAuthToken('test-token');
    mockDocumentsApi(({ method, path }) => {
      if (method === 'GET' && path === '/documents/doc-1') return ok(detail());
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([]);
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/documents/doc-1' });

    expect(await screen.findByText('Vakalatnama signed')).toBeTruthy();
    expect(within(screen.getByTestId('document-text')).getByText(/Vakalatnama वकालतनामा/)).toBeTruthy();
    expect(screen.getByText(/local OCR · English, Hindi/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('open-file'));
    await waitFor(() => expect(FileSystem.__downloaded.preview).toHaveBeenCalled());
    const [url, , options] = FileSystem.File.downloadFileAsync.mock.calls.at(-1) as [string, unknown, { headers: Record<string, string> }];
    expect(url).toMatch(/\/api\/v1\/documents\/doc-1\/preview\?version=ver-1$/);
    expect(options.headers.Authorization).toBe('Bearer test-token');
  });

  it('shares a document with a case client and archives it after confirmation', async () => {
    let doc = makeDocument();
    const mock = mockDocumentsApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/documents/doc-1') return ok(detail(doc));
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([]);
      if (method === 'PUT' && path === '/documents/doc-1/shares') {
        doc = { ...doc, shared_with: (body as { clients: string[] }).clients.map((uuid) => ({ uuid, name: 'Ravi Kumar', shared_at: '2026-12-08T11:00:00+00:00' })) };
        return ok(detail(doc));
      }
      if (method === 'POST' && path === '/documents/doc-1/archive') {
        doc = { ...doc, archived_at: '2026-12-08T12:00:00+00:00' };
        return ok(detail(doc));
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/documents/doc-1' });

    await fireEvent.press(await screen.findByRole('radio', { name: 'Sharing (0)' }));
    await fireEvent(screen.getByTestId('share-client-1'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('save-sharing'));
    await waitFor(() => expect(requests(mock, 'PUT', '/documents/doc-1/shares')).toHaveLength(1));
    expect(JSON.parse(String(requests(mock, 'PUT', '/documents/doc-1/shares')[0].init?.body))).toEqual({ clients: ['client-1'] });
    expect(await screen.findByRole('radio', { name: 'Sharing (1)' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Archive' }));
    await fireEvent.press(screen.getByTestId('confirm-action'));
    expect(await screen.findByText(/This document is archived/)).toBeTruthy();
  });

  it('uploads several picked files with one category to the chosen case', async () => {
    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        { uri: 'file:///picked/vakalatnama.pdf', name: 'vakalatnama.pdf', mimeType: 'application/pdf', size: 2048 },
        { uri: 'file:///picked/photo.png', name: 'photo.png', mimeType: 'image/png', size: 1024 },
        { uri: 'file:///picked/setup.exe', name: 'setup.exe', mimeType: 'application/octet-stream', size: 10 },
      ],
    });
    const mock = mockDocumentsApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0 } });
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([]);
      if (method === 'POST' && path === '/cases/case-1/documents') return { status: 201, body: { success: true, data: { items: [makeDocument(), makeDocument({ uuid: 'doc-2' })] } } };
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/documents/new?case=case-1' });

    expect(await screen.findByText('Sharma v. State of UP')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('choose-files'));
    expect(await screen.findByText(/This file type is not allowed/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove setup.exe' }));

    await fireEvent.press(screen.getByTestId('submit-upload'));
    expect(await screen.findByText('Choose a category.')).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId('category-choice')).getByRole('radio', { name: 'Vakalatnama' }));
    await fireEvent.changeText(screen.getByTestId('tags-field'), 'High Court, bail');
    await fireEvent.press(screen.getByTestId('submit-upload'));

    expect(await screen.findByText(/2 documents uploaded/)).toBeTruthy();
    const form = formOf(mock, 'POST', '/cases/case-1/documents');
    expect(filesFor('files[]')).toEqual([
      { uri: 'file:///picked/vakalatnama.pdf', name: 'vakalatnama.pdf', type: 'application/pdf' },
      { uri: 'file:///picked/photo.png', name: 'photo.png', type: 'image/png' },
    ]);
    expect(form.getAll('category')).toEqual(['vakalatnama']);
    expect(form.getAll('tags[]')).toEqual(['High Court', 'bail']);
  });

  it('scans pages with the camera and photos, turns and orders them, and saves one PDF', async () => {
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true });
    ImagePicker.launchCameraAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///camera/a.jpg', fileName: 'IMG_1.HEIC', mimeType: 'image/jpeg', width: 3000, height: 4000, fileSize: 2048 }],
    });
    ImagePicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photos/b.png', fileName: 'b.png', mimeType: 'image/png', width: 1000, height: 1400, fileSize: 1024 }],
    });
    const mock = mockDocumentsApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0 } });
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([]);
      if (method === 'POST' && path === '/cases/case-1/documents/scan') return { status: 201, body: { success: true, data: detail(makeDocument({ uuid: 'doc-9', title: 'Affidavit' })) } };
      if (method === 'GET' && path === '/documents/doc-9') return ok(detail(makeDocument({ uuid: 'doc-9', title: 'Affidavit' })));
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/documents/new?case=case-1&mode=scan' });

    await fireEvent.press(await screen.findByTestId('scan-camera'));
    await fireEvent.press(await screen.findByTestId('scan-images'));
    expect(await screen.findByTestId('scan-page-2')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Turn Page 1 right' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Move Page 2 earlier' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Crop Page 1' }));
    expect(screen.getByTestId('crop-editor')).toBeTruthy();
    await fireEvent(screen.getByTestId('crop-handle-nw'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });

    await fireEvent.press(screen.getByTestId('submit-scan'));
    expect(await screen.findByText('Enter a title.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('scan-title'), 'Affidavit');
    await fireEvent.press(within(screen.getByTestId('category-choice')).getByRole('radio', { name: 'Affidavit' }));
    await fireEvent.press(screen.getByTestId('submit-scan'));

    await waitFor(() => expect(screen).toHavePathname('/advocate/documents/doc-9'));
    const form = formOf(mock, 'POST', '/cases/case-1/documents/scan');
    // Pages in the new order; the camera photo is named after its real type.
    expect(filesFor('pages[]').map((f) => f.name)).toEqual(['b.png', 'IMG_1.jpg']);
    expect(form.getAll('rotations[0]')).toEqual(['0']);
    expect(form.getAll('rotations[1]')).toEqual(['90']);
    expect(form.getAll('crops[0][x]')).toEqual(['0.0200']);
    expect(form.getAll('format')).toEqual(['pdf']);
  });

  it('explains when camera access is refused', async () => {
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false });
    mockDocumentsApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0 } });
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([]);
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/documents/new?case=case-1&mode=scan' });
    await fireEvent.press(await screen.findByTestId('scan-camera'));
    expect(await screen.findByText(/Camera access is off/)).toBeTruthy();
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it('shows a case’s documents with folders and links to add more', async () => {
    const mock = mockDocumentsApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 1, documents: 1 } });
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([{ uuid: 'folder-1', name: 'Filings', documents_count: 1, created_at: null }]);
      if (method === 'GET' && path === '/documents') return ok(page([makeDocument()]));
    });
    const view = await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases/case-1?tab=documents' });

    expect(await screen.findByTestId('case-documents-list')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Documents (1)' })).toBeSelected();
    await fireEvent.press(within(screen.getByTestId('folder-filter')).getByRole('radio', { name: 'Filings (1)' }));
    await waitFor(() => expect(requests(mock, 'GET', '/documents').at(-1)!.url.searchParams.get('folder')).toBe('folder-1'));
    expect(requests(mock, 'GET', '/documents')[0].url.searchParams.get('case')).toBe('case-1');

    await fireEvent.press(screen.getByTestId('case-scan'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/documents/new'));
    expect(view.getSearchParams()).toMatchObject({ case: 'case-1', folder: 'folder-1', mode: 'scan' });
  });

  it('renders the documents list in Hindi', async () => {
    mockDocumentsApi(({ path }) => (path === '/documents' ? ok(page([makeDocument()])) : undefined));
    await renderRouter(routes(advocate({ locale: 'hi' })), { initialUrl: '/advocate/documents' });
    const row = await screen.findByTestId('document-row-doc-1');
    expect(within(row).getByText('वकालतनामा')).toBeTruthy();
  });
});

describe('client documents', () => {
  it('lists documents shared with the client and opens one through the client API', async () => {
    setAuthToken('client-token');
    mockDocumentsApi(({ path }) => {
      if (path === '/my/documents') return ok(page([clientDocument]));
      if (path === '/my/documents/doc-1') return ok(clientDocument);
    });
    await renderRouter(routes(clientUser()), { initialUrl: '/client/documents' });

    await fireEvent.press(await screen.findByTestId('my-document-row-doc-1'));
    await waitFor(() => expect(screen).toHavePathname('/client/documents/doc-1'));
    expect(await screen.findByText(/Shared by Asha Verma/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('download-file'));
    await waitFor(() => expect(FileSystem.File.downloadFileAsync).toHaveBeenCalled());
    const [url] = FileSystem.File.downloadFileAsync.mock.calls.at(-1) as [string];
    expect(url).toMatch(/\/api\/v1\/my\/documents\/doc-1\/download$/);
  });

  it('searches and filters shared documents in one row, with no tagline', async () => {
    const mock = mockDocumentsApi(({ method, path }) => (method === 'GET' && path === '/my/documents' ? ok(page([clientDocument])) : undefined));
    await renderRouter(routes(clientUser()), { initialUrl: '/client/documents' });

    expect(await screen.findByTestId('my-document-row-doc-1')).toBeTruthy();
    expect(screen.getByText('1 document')).toBeTruthy();
    expect(screen.queryByText(/has shared with you/)).toBeNull();
    await fireEvent.press(within(screen.getByTestId('my-documents-category')).getByRole('radio', { name: 'Order' }));
    await waitFor(() => expect(requests(mock, 'GET', '/my/documents').at(-1)!.url.searchParams.get('category')).toBe('order'));
  });

  it('shows only the empty state until something is shared', async () => {
    mockDocumentsApi(({ method, path }) => (method === 'GET' && path === '/my/documents' ? ok(page([])) : undefined));
    await renderRouter(routes(clientUser()), { initialUrl: '/client/documents' });

    expect(await screen.findByText('No documents shared yet')).toBeTruthy();
    expect(screen.queryByTestId('my-documents-search')).toBeNull();
    expect(screen.queryByTestId('my-documents-category')).toBeNull();
  });

  it('shows shared documents on the client’s case', async () => {
    mockDocumentsApi(({ path }) =>
      path === '/my/cases/case-1'
        ? ok({
            case: { ...makeCase(), advocate: { name: 'Asha Verma', phone: null, email: null, practice: null } },
            notes: [],
            timeline: [],
            documents: [clientDocument],
          })
        : undefined,
    );
    await renderRouter(routes(clientUser()), { initialUrl: '/client/cases/case-1' });
    const section = await screen.findByTestId('shared-documents');
    expect(within(section).getByText('Bail order')).toBeTruthy();
  });

  it('keeps clients out of advocate document screens', async () => {
    await renderRouter(routes(clientUser()), { initialUrl: '/advocate/documents' });
    expect(screen).toHavePathname('/welcome');
  });
});
