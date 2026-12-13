import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from './setup/render-with-intl';
import { DayPanel } from '@features/calendar/components/DayPanel';
import {
  createWorkoutSchedule,
  deleteWorkoutSchedule,
  skipScheduledWorkout,
  startScheduledWorkout,
  unskipScheduledWorkout,
  updateWorkoutSchedule,
} from '@features/calendar/actions';
import type { CalendarDay, ScheduledWorkout } from '@shared/types/calendar';

vi.mock('@features/calendar/actions', () => ({
  startScheduledWorkout: vi.fn(),
  scheduleWorkout: vi.fn(),
  removeScheduledWorkout: vi.fn(),
  createWorkoutSchedule: vi.fn(),
  updateWorkoutSchedule: vi.fn(),
  deleteWorkoutSchedule: vi.fn(),
  skipScheduledWorkout: vi.fn(),
  unskipScheduledWorkout: vi.fn(),
}));

const today = '2026-12-13';
const push = { id: 'push', title: 'Push day' };
const run = { id: 'run', title: 'Easy run' };
const legs = { id: 'legs', title: 'Leg day' };

function scheduled(
  program: typeof push,
  state: ScheduledWorkout['state'],
): ScheduledWorkout {
  return {
    trainingProgramId: program.id,
    title: program.title,
    state,
    skipReason: null,
    oneOffId: `one-off-${program.id}`,
    schedule: null,
  };
}

function renderDay(date: string, scheduledWorkouts: ScheduledWorkout[]) {
  const day: CalendarDay = {
    date,
    hasWeighIn: false,
    photoSessions: [],
    workoutLogs: [],
    scheduledWorkouts,
  };
  renderWithIntl(
    <DayPanel
      day={day}
      today={today}
      firstDay={7}
      locale="en"
      activePrograms={[push, run]}
      onClose={() => {}}
    />,
  );
  return within(screen.getByRole('dialog'));
}

describe('DayPanel actions', () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute('open', '');
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('on a past day shows the state and offers no scheduling, Start or Remove', () => {
    const panel = renderDay('2026-12-12', [scheduled(push, 'missed')]);
    expect(panel.getByText('Missed')).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(panel.queryByRole('button', { name: /Remove/ })).toBeNull();
    expect(panel.queryByLabelText('Schedule a workout')).toBeNull();
  });

  it("on today offers Start and Remove for a planned workout, nothing for a completed one, and schedules what's left", async () => {
    const panel = renderDay(today, [
      scheduled(push, 'planned'),
      scheduled(run, 'completed'),
    ]);
    expect(panel.getAllByRole('button', { name: 'Start' })).toHaveLength(1);
    expect(
      panel.getByRole('button', { name: 'Remove Push day' }),
    ).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Remove Easy run' })).toBeNull();
    expect(
      panel.getByText(
        'Every active training program is already scheduled on this day.',
      ),
    ).toBeInTheDocument();

    await userEvent.click(panel.getByRole('button', { name: 'Start' }));
    expect(startScheduledWorkout).toHaveBeenCalledWith('en', 'push');
  });

  it('on a future day offers Remove but not Start, and a picker of unscheduled active programs', () => {
    const panel = renderDay('2026-12-20', [scheduled(push, 'planned')]);
    expect(panel.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(
      panel.getByRole('button', { name: 'Remove Push day' }),
    ).toBeInTheDocument();
    const picker = panel.getByLabelText('Schedule a workout');
    expect(
      within(picker)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Easy run']);
    expect(
      panel.getByRole('link', { name: 'New training program' }),
    ).toHaveAttribute('href', '/en/training');
  });

  it('disables every write offline and says why', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const panel = renderDay(today, [scheduled(push, 'planned')]);
    for (const name of ['Start', 'Remove Push day', 'Schedule']) {
      expect(panel.getByRole('button', { name })).toBeDisabled();
    }
    expect(panel.getByRole('status')).toHaveTextContent("You're offline.");
  });

  it('repeats a new Scheduled Workout on weekdays, with the picked day preselected', async () => {
    // 2026-12-21 is a Monday.
    const panel = renderDay('2026-12-21', []);
    expect(panel.queryByRole('group', { name: 'Weekdays' })).toBeNull();

    await userEvent.click(panel.getByLabelText('Repeat on weekdays'));
    const weekdays = panel.getByRole('group', { name: 'Weekdays' });
    expect(
      within(weekdays)
        .getAllByRole('checkbox')
        .map((box) => [
          box.closest('label')?.textContent,
          (box as HTMLInputElement).checked,
        ]),
    ).toEqual([
      ['Sun', false],
      ['Mon', true],
      ['Tue', false],
      ['Wed', false],
      ['Thu', false],
      ['Fri', false],
      ['Sat', false],
    ]);

    await userEvent.click(within(weekdays).getByLabelText('Thursday'));
    await userEvent.type(
      panel.getByLabelText('End date (optional)'),
      '2027-02-28',
    );
    await userEvent.click(panel.getByRole('button', { name: 'Schedule' }));
    expect(createWorkoutSchedule).toHaveBeenCalledWith({
      trainingProgramId: 'push',
      startDate: '2026-12-21',
      weekdays: [1, 4],
      endDate: '2027-02-28',
    });
  });

  it('says a Scheduled Workout comes from a Workout Schedule and edits the schedule instead of removing the day', async () => {
    const fromSchedule: ScheduledWorkout = {
      ...scheduled(push, 'planned'),
      oneOffId: null,
      schedule: {
        id: 'schedule-1',
        weekdays: [1, 3],
        startDate: '2026-12-01',
        endDate: '2027-01-31',
      },
    };
    const panel = renderDay('2026-12-21', [fromSchedule]);
    expect(
      panel.getByText('Planned · Repeats Mon and Wed until Jan 31, 2027'),
    ).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: /Remove/ })).toBeNull();

    await userEvent.click(
      panel.getByRole('button', { name: 'Edit the schedule of Push day' }),
    );
    const form = within(
      panel.getByRole('form', { name: 'Edit the schedule of Push day' }),
    );
    expect(form.getByLabelText('End date (optional)')).toHaveValue(
      '2027-01-31',
    );
    await userEvent.click(form.getByLabelText('Friday'));
    await userEvent.click(form.getByRole('button', { name: 'Save' }));
    expect(updateWorkoutSchedule).toHaveBeenCalledWith('schedule-1', {
      weekdays: [1, 3, 5],
      endDate: '2027-01-31',
    });

    await userEvent.click(
      panel.getByRole('button', { name: 'Edit the schedule of Push day' }),
    );
    await userEvent.click(
      panel.getByRole('button', { name: 'Delete schedule' }),
    );
    expect(deleteWorkoutSchedule).toHaveBeenCalledWith('schedule-1');
  });

  it('offers no schedule editing on a past day', () => {
    const panel = renderDay('2026-12-07', [
      {
        ...scheduled(push, 'missed'),
        oneOffId: null,
        schedule: {
          id: 'schedule-1',
          weekdays: [1],
          startDate: '2026-12-01',
          endDate: null,
        },
      },
    ]);
    expect(panel.getByText('Missed · Repeats Mon')).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: /Edit/ })).toBeNull();
  });

  it('offers Skip on planned and missed workouts, Edit skip on a skipped one with its reason, and nothing on a completed one', () => {
    const past = renderDay('2026-12-12', [
      scheduled(push, 'missed'),
      { ...scheduled(run, 'skipped'), skipReason: 'Ill' },
      scheduled(legs, 'completed'),
    ]);
    expect(
      past
        .getAllByRole('button')
        .map(
          (button) => button.getAttribute('aria-label') ?? button.textContent,
        ),
    ).toEqual(['Close', 'Skip Push day', 'Edit the skip of Easy run']);
    expect(past.getByText('Skipped')).toBeInTheDocument();
    expect(past.getByText('Reason: Ill')).toBeInTheDocument();
  });

  it('offers Skip next to Start on a planned workout today', () => {
    const panel = renderDay(today, [scheduled(push, 'planned')]);
    expect(panel.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(
      panel.getByRole('button', { name: 'Skip Push day' }),
    ).toBeInTheDocument();
  });

  it('skips with a reason, or without one', async () => {
    const panel = renderDay('2026-12-20', [
      scheduled(push, 'planned'),
      scheduled(run, 'planned'),
    ]);
    await userEvent.click(panel.getByRole('button', { name: 'Skip Push day' }));
    const form = within(panel.getByRole('form', { name: 'Skip Push day' }));
    await userEvent.type(
      form.getByLabelText('Reason (optional)'),
      'Travelling',
    );
    await userEvent.click(form.getByRole('button', { name: 'Skip' }));
    expect(skipScheduledWorkout).toHaveBeenCalledWith(
      '2026-12-20',
      'push',
      'Travelling',
    );

    await userEvent.click(panel.getByRole('button', { name: 'Skip Easy run' }));
    await userEvent.click(
      within(panel.getByRole('form', { name: 'Skip Easy run' })).getByRole(
        'button',
        { name: 'Skip' },
      ),
    );
    expect(skipScheduledWorkout).toHaveBeenCalledWith('2026-12-20', 'run', '');
  });

  it("edits a skip's reason and removes the skip", async () => {
    const panel = renderDay('2026-12-20', [
      { ...scheduled(push, 'skipped'), skipReason: 'Ill' },
    ]);
    const toggle = panel.getByRole('button', {
      name: 'Edit the skip of Push day',
    });
    await userEvent.click(toggle);
    let form = within(
      panel.getByRole('form', { name: 'Edit the skip of Push day' }),
    );
    const reason = form.getByLabelText('Reason (optional)');
    expect(reason).toHaveValue('Ill');
    await userEvent.clear(reason);
    await userEvent.type(reason, 'Travelling');
    await userEvent.click(form.getByRole('button', { name: 'Save' }));
    expect(skipScheduledWorkout).toHaveBeenCalledWith(
      '2026-12-20',
      'push',
      'Travelling',
    );

    await userEvent.click(toggle);
    form = within(
      panel.getByRole('form', { name: 'Edit the skip of Push day' }),
    );
    await userEvent.click(form.getByRole('button', { name: 'Remove skip' }));
    expect(unskipScheduledWorkout).toHaveBeenCalledWith('2026-12-20', 'push');
  });

  it('says the program already repeats in that period when a new or changed schedule overlaps another', async () => {
    vi.mocked(createWorkoutSchedule).mockResolvedValueOnce({ overlaps: true });
    vi.mocked(updateWorkoutSchedule).mockResolvedValueOnce({ overlaps: true });
    const overlap =
      'This program already repeats in that period. Edit its schedule instead.';
    const panel = renderDay('2026-12-21', [
      {
        ...scheduled(run, 'planned'),
        oneOffId: null,
        schedule: {
          id: 'schedule-1',
          weekdays: [1],
          startDate: '2026-12-01',
          endDate: null,
        },
      },
    ]);

    await userEvent.click(panel.getByLabelText('Repeat on weekdays'));
    await userEvent.click(panel.getByRole('button', { name: 'Schedule' }));
    expect(panel.getByRole('alert')).toHaveTextContent(overlap);

    await userEvent.click(
      panel.getByRole('button', { name: 'Edit the schedule of Easy run' }),
    );
    const form = within(
      panel.getByRole('form', { name: 'Edit the schedule of Easy run' }),
    );
    await userEvent.type(
      form.getByLabelText('End date (optional)'),
      '2027-03-01',
    );
    await userEvent.click(form.getByRole('button', { name: 'Save' }));
    expect(updateWorkoutSchedule).toHaveBeenCalled();
    expect(panel.getByRole('alert')).toHaveTextContent(overlap);
  });

  it('renders the scheduling form where Intl.Locale has no getWeekInfo', async () => {
    const getWeekInfo = Object.getOwnPropertyDescriptor(
      Intl.Locale.prototype,
      'getWeekInfo',
    );
    delete (Intl.Locale.prototype as { getWeekInfo?: unknown }).getWeekInfo;
    try {
      const panel = renderDay('2026-12-21', []);
      await userEvent.click(panel.getByLabelText('Repeat on weekdays'));
      const weekdays = panel.getByRole('group', { name: 'Weekdays' });
      expect(
        within(weekdays)
          .getAllByRole('checkbox')
          .map((box) => box.closest('label')?.textContent),
      ).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    } finally {
      Object.defineProperty(Intl.Locale.prototype, 'getWeekInfo', getWeekInfo!);
    }
  });

  it('disables Skip offline on a past missed workout and says why', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const panel = renderDay('2026-12-12', [scheduled(push, 'missed')]);
    expect(panel.getByRole('button', { name: 'Skip Push day' })).toBeDisabled();
    expect(panel.getByRole('status')).toHaveTextContent("You're offline.");
  });
});
