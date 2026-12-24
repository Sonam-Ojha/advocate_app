import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Linking, Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import CaseDetail from '@/app/advocate/cases/[uuid]/index';
import CasesLayout from '@/app/advocate/cases/_layout';
import HearingDetail from '@/app/advocate/hearings/[uuid]/index';
import EditHearing from '@/app/advocate/hearings/[uuid]/edit';
import HearingsLayout from '@/app/advocate/hearings/_layout';
import HearingsIndex from '@/app/advocate/hearings/index';
import NewHearing from '@/app/advocate/hearings/new';
import EditTask from '@/app/advocate/hearings/tasks/[uuid]';
import NewTask from '@/app/advocate/hearings/tasks/new';
import ClientLayout from '@/app/client/_layout';
import MyCaseDetail from '@/app/client/cases/[uuid]';
import MyCasesLayout from '@/app/client/cases/_layout';
import type { AuthUser } from '@/features/auth/types';
import { calendarRange, stepAnchor } from '@/features/hearings/screens/CalendarView';
import { quickDate } from '@/features/hearings/QuickOutcome';
import { notificationHref } from '@/features/notifications/push';
import { buildOutcome, type OutcomeDraft } from '@/features/hearings/screens/HearingDetailScreen';
import { hearingPayload } from '@/features/hearings/screens/HearingFormScreen';
import type { Hearing, Reminder, Task } from '@/features/hearings/types';
import { describeActivity, todayIso } from '@/features/practice/format';
import type { CaseActivity, ClientCase, LegalCase, Paginated } from '@/features/practice/types';
import i18n from '@/lib/i18n';
import * as deviceLayout from '@/navigation/deviceLayout';
import { makeUser, pickValue, rootLayoutFor } from '@/test/utils';

type Handler = (request: { method: string; path: string; search: URLSearchParams; body: unknown }) => { status?: number; body: unknown } | undefined;

/** Stubs fetch by API path (query string parsed separately). Unmatched requests reject. */
function mockApi(handler: Handler): jest.Mock {
  const mock = jest.fn((input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const result = handler({ method, path, search: url.searchParams, body });
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`));
    const status = result.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const page = <T,>(items: T[], total = items.length): Paginated<T> => ({
  items,
  pagination: { page: 1, per_page: 15, total, last_page: Math.max(1, Math.ceil(total / 15)) },
});
const requests = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input)), init: init as RequestInit | undefined }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path));
const bodyOf = (mock: jest.Mock, method: string, path: string) => JSON.parse(String(requests(mock, method, path).at(-1)!.init?.body));

function makeHearing(overrides: Partial<Hearing> = {}): Hearing {
  return {
    uuid: 'hearing-1',
    case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' },
    hearing_date: '2026-12-08',
    hearing_time: '10:30',
    court_name: 'District Court',
    courtroom: 'Court 4',
    judge_name: 'Shri R. K. Gupta',
    purpose: 'Arguments',
    notes: 'Carry the trial court record.',
    status: 'scheduled',
    outcome: null,
    adjournment_reason: null,
    outcome_recorded_at: null,
    previous: null,
    next: null,
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    uuid: 'task-1',
    title: 'File written statement',
    description: null,
    priority: 'urgent',
    status: 'open',
    due_date: '2026-12-20',
    due_time: '17:00',
    overdue: false,
    case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' },
    assignee: { uuid: 'adv-1', name: 'Asha Verma' },
    created_by: { uuid: 'adv-1', name: 'Asha Verma' },
    completed_at: null,
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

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
    court_location: 'Lucknow',
    judge_name: null,
    petitioner: null,
    respondent: null,
    opposing_advocate: null,
    client_side: null,
    status: 'active',
    priority: 'high',
    filed_on: null,
    next_hearing_date: '2026-12-08',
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

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/welcome': () => <Text>welcome-stub</Text>,
    'advocate/_layout': AdvocateLayout,
    'advocate/index': () => <Text>advocate-home</Text>,
    'advocate/clients': () => <Text>clients</Text>,
    'advocate/documents': () => <Text>documents</Text>,
    'advocate/settings': () => <Text>settings</Text>,
    'advocate/cases/_layout': CasesLayout,
    'advocate/cases/index': () => <Text>cases</Text>,
    'advocate/cases/[uuid]/index': CaseDetail,
    'advocate/hearings/_layout': HearingsLayout,
    'advocate/hearings/index': HearingsIndex,
    'advocate/hearings/new': NewHearing,
    'advocate/hearings/[uuid]/index': HearingDetail,
    'advocate/hearings/[uuid]/edit': EditHearing,
    'advocate/hearings/tasks/new': NewTask,
    'advocate/hearings/tasks/[uuid]': EditTask,
    'client/_layout': ClientLayout,
    'client/index': () => <Text>client-home</Text>,
    'client/documents': () => <Text>client-documents</Text>,
    'client/settings': () => <Text>client-settings</Text>,
    'client/cases/_layout': MyCasesLayout,
    'client/cases/index': () => <Text>my-cases</Text>,
    'client/cases/[uuid]': MyCaseDetail,
  };
}

const advocate = () => makeUser(['advocate'], { name: 'Asha Verma' });

afterEach(async () => {
  jest.restoreAllMocks();
  await act(() => i18n.changeLanguage('en'));
});

describe('hearings calendar', () => {
  it('computes the dates each view asks for and steps through them', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday; weeks start on Monday.
    expect(calendarRange('month', '2026-12-08')).toEqual({ from: '2026-11-30', to: '2027-01-03' });
    expect(calendarRange('week', '2026-12-08')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(calendarRange('day', '2026-12-08')).toEqual({ from: '2026-12-08', to: '2026-12-08' });
    expect(stepAnchor('month', '2027-01-31', 1)).toBe('2027-02-28');
    expect(stepAnchor('week', '2026-12-08', -1)).toBe('2026-12-01');
    expect(stepAnchor('day', '2026-12-31', 1)).toBe('2027-01-01');
  });

  it('shows the month with hearing and deadline dots, and the agenda of the tapped day', async () => {
    const mock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/hearings') {
        return ok({
          from: search.get('from'),
          to: search.get('to'),
          items: [makeHearing(), makeHearing({ uuid: 'hearing-2', hearing_date: '2026-12-20', hearing_time: null, purpose: 'Evidence', case: { uuid: 'case-2', title: 'Joshi v. Joshi', case_number: null } })],
        });
      }
      if (method === 'GET' && path === '/tasks') return ok({ from: search.get('from'), to: search.get('to'), items: [makeTask()] });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings?date=2026-12-08' });

    expect(await screen.findByTestId('calendar-title')).toHaveTextContent('December 2026');
    const calendarCall = requests(mock, 'GET', '/hearings').at(-1)!.url.searchParams;
    expect([calendarCall.get('from'), calendarCall.get('to')]).toEqual(['2026-11-30', '2027-01-03']);
    const taskCall = requests(mock, 'GET', '/tasks').at(-1)!.url.searchParams;
    expect(taskCall.get('status')).toBe('all');
    expect(taskCall.get('from')).toBe('2026-11-30');

    const agenda = await screen.findByTestId('agenda-2026-12-08');
    expect(await within(agenda).findByText('Sharma v. State of UP')).toBeTruthy();
    expect(within(agenda).getByText('10:30 am')).toBeTruthy();
    expect(within(agenda).getByText(/District Court · Court 4 · Arguments/)).toBeTruthy();
    expect(screen.getByTestId('day-2026-12-20').props.accessibilityLabel).toMatch(/1 hearing, 1 task due/);

    await fireEvent.press(screen.getByTestId('day-2026-12-20'));
    const other = await screen.findByTestId('agenda-2026-12-20');
    expect(within(other).getByText('Joshi v. Joshi')).toBeTruthy();
    expect(within(other).getByText('Time not set')).toBeTruthy();
    expect(within(other).getByText('File written statement')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('calendar-next'));
    expect(screen.getByTestId('calendar-title')).toHaveTextContent('January 2027');
    await waitFor(() => expect(requests(mock, 'GET', '/hearings').at(-1)!.url.searchParams.get('from')).toBe('2026-12-28'));
    expect(requests(mock, 'GET', '/hearings').at(-1)!.url.searchParams.get('to')).toBe('2027-01-31');

    await fireEvent.press(screen.getByTestId('calendar-previous'));
    expect(screen.getByTestId('calendar-title')).toHaveTextContent('December 2026');
  });

  it('switches to week and day views, steps back and returns to today', async () => {
    const mock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && (path === '/hearings' || path === '/tasks')) return ok({ from: search.get('from'), to: search.get('to'), items: [] });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings?date=2026-12-08' });
    await screen.findByTestId('calendar-title');
    const lastRange = () => {
      const params = requests(mock, 'GET', '/hearings').at(-1)!.url.searchParams;
      return [params.get('from'), params.get('to')];
    };

    await fireEvent.press(within(screen.getByTestId('calendar-mode')).getByRole('radio', { name: 'Week' }));
    await waitFor(() => expect(lastRange()).toEqual(['2026-12-07', '2026-12-13']));
    expect(screen.getAllByTestId(/^agenda-/)).toHaveLength(7);

    await fireEvent.press(screen.getByTestId('calendar-previous'));
    await waitFor(() => expect(lastRange()).toEqual(['2026-11-30', '2026-12-06']));

    await fireEvent.press(within(screen.getByTestId('calendar-mode')).getByRole('radio', { name: 'Day' }));
    await waitFor(() => expect(lastRange()).toEqual(['2026-12-01', '2026-12-01']));
    expect(screen.getByTestId('agenda-2026-12-01')).toHaveTextContent(/No hearings or task deadlines/);

    await fireEvent.press(screen.getByTestId('calendar-today'));
    await waitFor(() => expect(lastRange()).toEqual([todayIso(), todayIso()]));
  });

  it('puts the month grid and the agenda side by side on tablets', async () => {
    jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(1024, 768));
    mockApi(({ method, path, search }) => {
      if (method === 'GET' && (path === '/hearings' || path === '/tasks')) return ok({ from: search.get('from'), to: search.get('to'), items: [] });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings?date=2026-12-08' });
    const grid = await screen.findByTestId('month-grid');
    const agenda = screen.getByTestId('agenda-2026-12-08');
    // Both sit in the same row container.
    const ancestors = (node: typeof grid) => {
      const list: (typeof grid)[] = [];
      for (let current: typeof grid | null = node.parent; current; current = current.parent) list.push(current);
      return list;
    };
    const agendaAncestors = new Set(ancestors(agenda));
    const shared = ancestors(grid).find((node) => agendaAncestors.has(node));
    expect([shared?.props.style].flat(Infinity)).toEqual(expect.arrayContaining([expect.objectContaining({ flexDirection: 'row' })]));
  });
});

describe('hearing form', () => {
  it('builds the API payload from the form values', () => {
    expect(hearingPayload({ date: '2026-12-20', time: '', court: '  ', courtroom: 'Court 4', judge: '', purpose: ' Arguments ', notes: '' })).toEqual({
      hearing_date: '2026-12-20',
      hearing_time: null,
      court_name: null,
      courtroom: 'Court 4',
      judge_name: null,
      purpose: 'Arguments',
      notes: null,
    });
  });

  it('schedules a hearing for a preselected case with date and time pickers', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0 } });
      if (method === 'POST' && path === '/cases/case-1/hearings') return ok({ hearing: makeHearing({ uuid: 'hearing-9' }) }, 201);
      if (method === 'GET' && path === '/hearings/hearing-9') return ok({ hearing: makeHearing({ uuid: 'hearing-9' }) });
      if (method === 'GET' && path === '/hearings/hearing-9/reminders') return ok({ items: [] });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings/new?case=case-1&date=2026-12-20' });

    expect(within(await screen.findByTestId('picked-case')).getByText('Sharma v. State of UP')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hearing date' }).props.accessibilityValue.text).toBe('Sun, 20 Dec 2026');
    await pickValue('Hearing date', '2026-12-22');
    await pickValue('Time', '11:15', 'time');
    await fireEvent.changeText(screen.getByLabelText('Courtroom'), 'Court 4');
    await fireEvent.changeText(screen.getByLabelText('Purpose'), 'Arguments');
    await fireEvent.changeText(screen.getAllByLabelText('Preparation notes').at(-1)!, 'Bring the record.');
    await fireEvent.press(screen.getByTestId('submit-hearing'));

    await waitFor(() => expect(screen).toHavePathname('/advocate/hearings/hearing-9'));
    expect(bodyOf(mock, 'POST', '/cases/case-1/hearings')).toEqual({
      hearing_date: '2026-12-22',
      hearing_time: '11:15',
      court_name: null,
      courtroom: 'Court 4',
      judge_name: null,
      purpose: 'Arguments',
      notes: 'Bring the record.',
    });
  });

  it('asks for a case and a date before sending anything', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases') return ok(page([makeCase()]));
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings/new' });
    await fireEvent.press(await screen.findByTestId('submit-hearing'));
    expect(screen.getByText('Choose the case.')).toBeTruthy();
    expect(screen.getByText('Choose the hearing date.')).toBeTruthy();

    await fireEvent.press(await screen.findByRole('button', { name: 'Choose Sharma v. State of UP' }));
    expect(within(screen.getByTestId('picked-case')).getByText('Sharma v. State of UP')).toBeTruthy();
    expect(requests(mock, 'POST', '/hearings')).toHaveLength(0);
  });
});

describe('hearing detail and outcome', () => {
  const draft = (overrides: Partial<OutcomeDraft> = {}): OutcomeDraft => ({
    status: 'adjourned',
    outcome: '',
    reason: 'Respondent sought time',
    scheduleNext: true,
    nextDate: '2027-01-15',
    nextTime: '',
    nextPurpose: '',
    nextCourtroom: '',
    ...overrides,
  });
  const t = i18n.t.bind(i18n);

  it('applies the outcome rules', () => {
    expect(buildOutcome(draft(), '2026-12-08', t).input).toEqual({
      status: 'adjourned',
      outcome: null,
      adjournment_reason: 'Respondent sought time',
      next_hearing: { hearing_date: '2027-01-15', hearing_time: null, purpose: null, courtroom: null },
    });
    // The next hearing must be after this one.
    expect(buildOutcome(draft({ nextDate: '2026-12-08' }), '2026-12-08', t).errors['next_hearing.hearing_date']).toBe("The next hearing must be after this hearing's date.");
    expect(buildOutcome(draft({ nextDate: '' }), '2026-12-08', t).errors['next_hearing.hearing_date']).toBe('Choose the next hearing date.');
    // A cancelled hearing never sends a next hearing, and the reason belongs to adjournments only.
    expect(buildOutcome(draft({ status: 'cancelled' }), '2026-12-08', t).input).toEqual({ status: 'cancelled', outcome: null, adjournment_reason: null });
    expect(buildOutcome(draft({ status: 'held', scheduleNext: false }), '2026-12-08', t).input).toEqual({ status: 'held', outcome: null, adjournment_reason: null });
  });

  it('shows the hearing, its reminders with per-channel delivery, and records an adjournment', async () => {
    const reminder: Reminder = {
      uuid: 'rem-1',
      audience: 'client',
      recipient: 'Ravi Kumar',
      days_before: 2,
      hearing_date: '2026-12-08',
      remind_at: '2026-12-06T03:30:00+00:00',
      status: 'sent',
      skip_reason: null,
      sent_at: '2026-12-06T03:30:05+00:00',
      deliveries: [
        { channel: 'in_app', provider: 'database', status: 'sent', error_code: null, sent_at: '2026-12-06T03:30:05+00:00' },
        { channel: 'email', provider: 'log', status: 'logged', error_code: null, sent_at: '2026-12-06T03:30:05+00:00' },
      ],
    };
    let hearing = makeHearing();
    const mock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/hearings/hearing-1') return ok({ hearing });
      if (method === 'GET' && path === '/hearings/hearing-1/reminders') return ok({ items: [reminder] });
      if (method === 'POST' && path === '/hearings/hearing-1/outcome') {
        const input = body as { adjournment_reason: string };
        hearing = makeHearing({ status: 'adjourned', adjournment_reason: input.adjournment_reason, next: { uuid: 'hearing-2', hearing_date: '2027-01-15', status: 'scheduled' } });
        return ok({ hearing });
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings/hearing-1' });

    expect(await screen.findByText('Tue, 8 Dec 2026 · 10:30 am')).toBeTruthy();
    expect(screen.getByTestId('hearing-status')).toHaveTextContent('Scheduled');
    expect(screen.getByText('Carry the trial court record.')).toBeTruthy();
    const reminders = await screen.findByTestId('reminder-rem-1');
    expect(within(reminders).getByText('Client: Ravi Kumar')).toBeTruthy();
    expect(within(reminders).getByTestId('delivery-rem-1-email')).toHaveTextContent('Test mode (not sent)');
    expect(within(reminders).getByTestId('delivery-rem-1-in_app')).toHaveTextContent('Sent');

    await fireEvent.press(screen.getByTestId('record-outcome'));
    await fireEvent.press(within(screen.getByTestId('outcome-status')).getByRole('radio', { name: 'Adjourned' }));
    await fireEvent.changeText(screen.getByLabelText('Adjournment reason'), 'Respondent sought time');
    // Same date as this hearing: refused before anything is sent.
    await pickValue('Next hearing date', '2026-12-08');
    await fireEvent.press(screen.getByTestId('save-outcome'));
    expect(await screen.findByText("The next hearing must be after this hearing's date.")).toBeTruthy();
    expect(requests(mock, 'POST', '/hearings/hearing-1/outcome')).toHaveLength(0);

    await pickValue('Next hearing date', '2027-01-15');
    await fireEvent.press(screen.getByTestId('save-outcome'));
    await waitFor(() => expect(screen.getByTestId('hearing-status')).toHaveTextContent('Adjourned'));
    expect(bodyOf(mock, 'POST', '/hearings/hearing-1/outcome')).toEqual({
      status: 'adjourned',
      outcome: null,
      adjournment_reason: 'Respondent sought time',
      next_hearing: { hearing_date: '2027-01-15', hearing_time: null, purpose: null, courtroom: null },
    });
    expect(within(screen.getByTestId('hearing-chain')).getByText('Next hearing: 15 Jan 2027 (Scheduled)')).toBeTruthy();
  });

  it('hides the next-hearing fields for a cancelled hearing', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/hearings/hearing-1') return ok({ hearing: makeHearing() });
      if (method === 'GET' && path === '/hearings/hearing-1/reminders') return ok({ items: [] });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings/hearing-1' });
    await fireEvent.press(await screen.findByTestId('record-outcome'));
    await fireEvent.press(within(screen.getByTestId('outcome-status')).getByRole('radio', { name: 'Cancelled' }));
    expect(screen.getByText(/A cancelled hearing has no next date/)).toBeTruthy();
    expect(screen.queryByTestId('schedule-next')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next hearing date' })).toBeNull();
  });
});

describe('quick outcome', () => {
  it('sets the next date in one tap and offers to send it on WhatsApp', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const next = quickDate('2026-12-08', 14);
    let hearing = makeHearing();
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/hearings/hearing-1') return ok({ hearing });
      if (method === 'GET' && path === '/hearings/hearing-1/reminders') return ok({ items: [] });
      if (method === 'POST' && path === '/hearings/hearing-1/outcome') {
        hearing = makeHearing({ status: 'adjourned', next: { uuid: 'hearing-2', hearing_date: next, status: 'scheduled' } });
        return ok({ hearing });
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings/hearing-1' });

    await fireEvent.press(await screen.findByTestId('record-outcome'));
    // Adjourned is the usual answer: chosen already, the next date one tap away.
    expect(within(screen.getByTestId('outcome-status')).getByRole('radio', { name: 'Adjourned' })).toBeSelected();
    await fireEvent.press(within(screen.getByTestId('next-date-quick')).getByRole('radio', { name: 'In 2 weeks' }));
    await fireEvent.press(screen.getByTestId('save-outcome'));

    expect(await screen.findByTestId('outcome-saved')).toBeTruthy();
    expect(bodyOf(mock, 'POST', '/hearings/hearing-1/outcome')).toEqual({
      status: 'adjourned',
      outcome: null,
      adjournment_reason: null,
      next_hearing: { hearing_date: next, hearing_time: null, purpose: null, courtroom: null },
    });
    await fireEvent.press(screen.getByTestId('outcome-whatsapp'));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/\?text=Sharma%20v\.%20State%20of%20UP/));
    await fireEvent.press(screen.getByTestId('outcome-done'));
    await waitFor(() => expect(screen.queryByTestId('outcome-saved')).toBeNull());
    open.mockRestore();
  });

  it('opens the dashboard from the morning summary and the hearing from a single missing date', () => {
    expect(notificationHref({ type: 'daily_digest' }, 'advocate')).toBe('/advocate');
    expect(notificationHref({ type: 'daily_digest' }, 'client')).toBeNull();
    expect(notificationHref({ type: 'hearing', hearing: 'h-9', case: 'case-9' }, 'advocate')).toBe('/advocate/hearings/h-9');
  });

  it('counts one week, two weeks or a month from today, or from a hearing still ahead', () => {
    expect(quickDate('2026-12-08', 7, '2026-12-24')).toBe('2026-12-31');
    expect(quickDate('2027-01-10', 30, '2026-12-24')).toBe('2027-02-09');
  });
});

describe('tasks', () => {
  it('lists tasks with priority and overdue badges, filters, and completes one', async () => {
    let task = makeTask({ overdue: true, due_date: '2026-12-01' });
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/tasks') return ok(page([task, makeTask({ uuid: 'task-2', title: 'Draft bail application', priority: 'low', overdue: false, due_date: null, due_time: null, case: null })], 16));
      if (method === 'POST' && path === '/tasks/task-1/complete') {
        task = makeTask({ ...task, status: 'completed', overdue: false });
        return ok({ task });
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings?view=tasks' });

    const row = await screen.findByTestId('task-row-task-1');
    expect(within(row).getByText('Urgent')).toBeTruthy();
    expect(within(row).getByTestId('task-overdue')).toHaveTextContent('Overdue');
    expect(within(screen.getByTestId('task-row-task-2')).getByText(/No due date/)).toBeTruthy();
    expect(screen.getByText('Showing 1–15 of 16')).toBeTruthy();

    // Priority and due date sit in the Filters sheet.
    await fireEvent.press(screen.getByTestId('tasks-filters'));
    await fireEvent.press(within(screen.getByTestId('task-priority-filter')).getByRole('radio', { name: 'Urgent' }));
    await waitFor(() => expect(requests(mock, 'GET', '/tasks').at(-1)!.url.searchParams.get('priority')).toBe('urgent'));
    await fireEvent.press(within(screen.getByTestId('task-due-filter')).getByRole('radio', { name: 'Overdue' }));
    await waitFor(() => expect(requests(mock, 'GET', '/tasks').at(-1)!.url.searchParams.get('due')).toBe('overdue'));
    expect(requests(mock, 'GET', '/tasks').at(-1)!.url.searchParams.get('status')).toBe('active');

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark “File written statement” as done' }));
    await waitFor(() => expect(requests(mock, 'POST', '/tasks/task-1/complete')).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Reopen “File written statement”' })).toBeTruthy());
  });

  it('creates a task with priority, due date and time, case and assignee', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/practice/members') {
        return ok({ items: [{ uuid: 'adv-1', name: 'Asha Verma', me: true }, { uuid: 'adv-2', name: 'Vikram Rao', me: false }] });
      }
      if (method === 'GET' && path === '/cases') return ok(page([makeCase()]));
      if (method === 'POST' && path === '/tasks') return ok({ task: makeTask({ uuid: 'task-9' }) }, 201);
      if (method === 'GET' && path === '/tasks') return ok(page([]));
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings/tasks/new' });

    await fireEvent.changeText(await screen.findByLabelText('Task'), 'File written statement');
    await fireEvent.press(within(screen.getByTestId('task-priority')).getByRole('radio', { name: 'High' }));
    // Time needs a date first.
    expect(screen.getByRole('button', { name: 'Due time' })).toBeDisabled();
    await pickValue('Due date', '2026-12-20');
    await pickValue('Due time', '17:00', 'time');
    await fireEvent.press(await screen.findByRole('button', { name: 'Choose Sharma v. State of UP' }));
    await fireEvent.press(within(await screen.findByTestId('task-assignee')).getByRole('radio', { name: 'Vikram Rao' }));
    expect(within(screen.getByTestId('task-assignee')).getByRole('radio', { name: 'Asha Verma (me)' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('submit-task'));

    await waitFor(() => expect(requests(mock, 'POST', '/tasks')).toHaveLength(1));
    expect(bodyOf(mock, 'POST', '/tasks')).toEqual({
      title: 'File written statement',
      description: null,
      priority: 'high',
      due_date: '2026-12-20',
      due_time: '17:00',
      case_id: 'case-1',
      assigned_to: 'adv-2',
    });
    await waitFor(() => expect(screen).toHavePathname('/advocate/hearings'));
  });

  it('deletes a task only after confirmation', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/tasks/task-1') return ok({ task: makeTask() });
      if (method === 'GET' && path === '/practice/members') return ok({ items: [{ uuid: 'adv-1', name: 'Asha Verma', me: true }] });
      if (method === 'DELETE' && path === '/tasks/task-1') return ok(null);
      if (method === 'GET' && path === '/tasks') return ok(page([]));
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings/tasks/task-1' });
    expect(await screen.findByDisplayValue('File written statement')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(requests(mock, 'DELETE', '/tasks/task-1')).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(requests(mock, 'DELETE', '/tasks/task-1')).toHaveLength(1));
  });
});

describe('case hearings', () => {
  it('shows the hearing history with the next hearing highlighted, and the case tasks', async () => {
    mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 2, documents: 0, hearings: 2, tasks: 1 } });
      if (method === 'GET' && path === '/cases/case-1/hearings') {
        return ok({
          next: 'hearing-2',
          items: [
            makeHearing({ uuid: 'hearing-2', hearing_date: '2027-01-15', purpose: 'Evidence', previous: { uuid: 'hearing-1', hearing_date: '2026-12-08', status: 'adjourned' } }),
            makeHearing({ status: 'adjourned', adjournment_reason: 'Respondent sought time' }),
          ],
        });
      }
      if (method === 'GET' && path === '/tasks' && search.get('case') === 'case-1') return ok(page([makeTask()]));
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases/case-1' });

    await fireEvent.press(await screen.findByRole('radio', { name: 'Hearings (2)' }));
    const next = await screen.findByTestId('case-next-hearing');
    expect(within(next).getByText('Next hearing')).toBeTruthy();
    expect(within(next).getByText(/Evidence/)).toBeTruthy();
    const history = screen.getByTestId('case-hearings');
    expect(within(history).getAllByTestId('hearing-status').map((b) => b.props.children)).toEqual(['Scheduled', 'Adjourned']);
    expect(screen.getByTestId('case-schedule-hearing')).toBeTruthy();

    await fireEvent.press(screen.getByRole('radio', { name: 'Tasks (1)' }));
    expect(within(await screen.findByTestId('case-tasks')).getByText('File written statement')).toBeTruthy();
  });

  it('opens the schedule form for the case', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0, hearings: 0, tasks: 0 } });
      if (method === 'GET' && path === '/cases/case-1/hearings') return ok({ next: null, items: [] });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases/case-1?tab=hearings' });
    expect(await screen.findByText('No hearings yet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('case-schedule-hearing'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/hearings/new'));
    expect(within(await screen.findByTestId('picked-case')).getByText('Sharma v. State of UP')).toBeTruthy();
  });
});

describe('client hearings', () => {
  const clientCase: ClientCase = {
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
    filed_on: null,
    next_hearing_date: '2027-01-15',
    advocate: { name: 'Asha Verma', phone: null, email: null, practice: null },
    acts: [],
    updated_at: '2026-12-08T10:00:00+00:00',
  };

  it('shows the hearing history without the advocate’s preparation notes', async () => {
    const { notes: _notes, ...withoutNotes } = makeHearing({ status: 'adjourned', adjournment_reason: 'Respondent sought time' });
    const { notes: _n, ...upcoming } = makeHearing({ uuid: 'hearing-2', hearing_date: '2027-01-15', hearing_time: '11:00', purpose: 'Evidence' });
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/my/cases/case-1') return ok({ case: clientCase, notes: [], timeline: [], documents: [] });
      if (method === 'GET' && path === '/my/cases/case-1/hearings') return ok({ items: [upcoming, withoutNotes] });
    });
    await renderRouter(routes(makeUser(['client'], { name: 'Ravi Kumar' })), { initialUrl: '/client/cases/case-1' });

    const section = await screen.findByTestId('client-hearings');
    expect(await within(section).findByText('Fri, 15 Jan 2027 · 11:00 am')).toBeTruthy();
    expect(within(screen.getByTestId('client-hearing-hearing-1')).getByText('Reason: Respondent sought time')).toBeTruthy();
    expect(within(screen.getByTestId('client-hearing-hearing-2')).getByText(/Evidence/)).toBeTruthy();
    expect(screen.queryByText('Carry the trial court record.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Record outcome' })).toBeNull();
  });
});

describe('hearing timeline entries', () => {
  const entry = (type: CaseActivity['type'], properties: Record<string, unknown>): CaseActivity => ({
    uuid: 'a',
    type,
    title: null,
    description: null,
    properties,
    actor: null,
    occurred_at: null,
  });

  it('describes the new activity types in English and Hindi', async () => {
    const t = i18n.t.bind(i18n);
    expect(describeActivity(entry('hearing_scheduled', { date: '2026-12-20', time: '10:30', purpose: 'Arguments' }), t, 'en')).toBe(
      'Hearing scheduled: 20 Dec 2026 · 10:30 am · Arguments',
    );
    expect(describeActivity(entry('hearing_held', { date: '2026-12-08', next_date: '2027-01-15' }), t, 'en')).toBe('Hearing of 8 Dec 2026 held; next hearing on 15 Jan 2027');
    expect(describeActivity(entry('hearing_adjourned', { date: '2026-12-08', reason: 'Respondent sought time' }), t, 'en')).toBe(
      'Hearing of 8 Dec 2026 adjourned · Reason: Respondent sought time',
    );
    expect(describeActivity(entry('hearing_cancelled', { date: '2026-12-08' }), t, 'en')).toBe('Hearing of 8 Dec 2026 cancelled');

    await act(() => i18n.changeLanguage('hi'));
    expect(describeActivity(entry('hearing_adjourned', { date: '2026-12-08', next_date: '2027-01-15' }), i18n.t.bind(i18n), 'hi')).toMatch(/स्थगित/);
    expect(describeActivity(entry('hearing_cancelled', { date: '2026-12-08' }), i18n.t.bind(i18n), 'hi')).toMatch(/रद्द/);
  });
});
