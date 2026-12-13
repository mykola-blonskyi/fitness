import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from './setup/render-with-intl';
import { DayPanel } from '@features/calendar/components/DayPanel';
import { startWorkoutLog } from '@features/workout-logs/actions';
import type { CalendarDay, ScheduledWorkout } from '@shared/types/calendar';

vi.mock('@features/workout-logs/actions', () => ({
  startWorkoutLog: vi.fn(),
}));
vi.mock('@features/calendar/actions', () => ({
  scheduleWorkout: vi.fn(),
  removeScheduledWorkout: vi.fn(),
}));

const today = '2026-12-13';
const push = { id: 'push', title: 'Push day' };
const run = { id: 'run', title: 'Easy run' };

function scheduled(
  program: typeof push,
  state: ScheduledWorkout['state'],
): ScheduledWorkout {
  return {
    trainingProgramId: program.id,
    title: program.title,
    state,
    oneOffId: `one-off-${program.id}`,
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
    expect(startWorkoutLog).toHaveBeenCalledWith('en', today, {
      trainingProgramId: 'push',
    });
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
});
