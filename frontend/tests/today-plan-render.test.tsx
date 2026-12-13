import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from './setup/render-with-intl';
import { TodayPlan } from '@features/calendar/components/TodayPlan';
import { startScheduledWorkout } from '@features/calendar/actions';
import type { ScheduledWorkout } from '@shared/types/calendar';

vi.mock('@features/calendar/actions', () => ({
  startScheduledWorkout: vi.fn(),
}));

function scheduled(
  id: string,
  title: string,
  state: ScheduledWorkout['state'],
): ScheduledWorkout {
  return {
    trainingProgramId: id,
    title,
    state,
    skipReason: null,
    oneOffId: `one-off-${id}`,
    schedule: null,
  };
}

function renderPlan(scheduledWorkouts: ScheduledWorkout[]) {
  return renderWithIntl(
    <TodayPlan
      scheduledWorkouts={scheduledWorkouts}
      locale="en"
      className=""
    />,
  );
}

describe('TodayPlan', () => {
  it('lists planned workouts, from a one-off or a Workout Schedule, with Start and leaves out completed, skipped and missed ones', async () => {
    renderPlan([
      scheduled('push', 'Push day', 'planned'),
      {
        ...scheduled('run', 'Easy run', 'planned'),
        oneOffId: null,
        schedule: {
          id: 'schedule-1',
          weekdays: [7],
          startDate: '2026-12-01',
          endDate: null,
        },
      },
      scheduled('legs', 'Leg day', 'completed'),
      scheduled('pull', 'Pull day', 'missed'),
      scheduled('arms', 'Arm day', 'skipped'),
    ]);

    expect(screen.getByText("Today's workouts")).toBeInTheDocument();
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(['Start', 'Start']);
    expect(screen.queryByText('Leg day')).toBeNull();
    expect(screen.queryByText('Pull day')).toBeNull();
    expect(screen.queryByText('Arm day')).toBeNull();

    await userEvent.click(
      screen.getByRole('button', { name: 'Start Easy run' }),
    );
    expect(startScheduledWorkout).toHaveBeenCalledWith('en', 'run');
  });

  it('says so when the workout cannot be started', async () => {
    vi.mocked(startScheduledWorkout).mockResolvedValueOnce({
      error: 'Training program is not currently active',
    });
    renderPlan([scheduled('push', 'Push day', 'planned')]);
    await userEvent.click(
      screen.getByRole('button', { name: 'Start Push day' }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'That did not work. Try again.',
    );
  });

  it('renders nothing when nothing is planned', () => {
    const { container } = renderPlan([
      scheduled('legs', 'Leg day', 'completed'),
    ]);
    expect(container).toBeEmptyDOMElement();
  });
});
