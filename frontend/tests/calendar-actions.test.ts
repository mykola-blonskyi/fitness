import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createWorkoutSchedule,
  startScheduledWorkout,
} from '@features/calendar/actions';
import { startWorkoutLog } from '@features/workout-logs/actions';
import { ApiError, apiFetch } from '@libs/api-client';

vi.mock('@sentry/nextjs', () => ({
  withServerActionInstrumentation: (
    _name: string,
    _options: unknown,
    callback: () => unknown,
  ) => callback(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@features/workout-logs/actions', () => ({
  startWorkoutLog: vi.fn(),
}));
vi.mock('@libs/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@libs/api-client')>()),
  apiFetch: vi.fn(),
}));

const schedule = {
  trainingProgramId: 'push',
  weekdays: [1],
  startDate: '2026-12-14',
  endDate: null,
};

describe('startScheduledWorkout', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("logs the workout on the server's today, whatever day the page was rendered", async () => {
    vi.useFakeTimers({ now: new Date('2026-12-14T00:05:00Z') });
    await startScheduledWorkout('en', 'push');
    expect(startWorkoutLog).toHaveBeenCalledWith('en', '2026-12-14', {
      trainingProgramId: 'push',
    });
  });

  it('returns the error when the Workout Log cannot be started', async () => {
    vi.mocked(startWorkoutLog).mockResolvedValueOnce({
      error: 'Could not start',
    });
    await expect(startScheduledWorkout('en', 'push')).resolves.toEqual({
      error: 'Could not start',
    });
  });
});

describe('createWorkoutSchedule', () => {
  it('reports an overlap with another schedule of the program instead of failing', async () => {
    vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError(409, 'Overlap'));
    await expect(createWorkoutSchedule(schedule)).resolves.toEqual({
      overlaps: true,
    });
  });

  it('fails on any other refusal', async () => {
    vi.mocked(apiFetch).mockRejectedValueOnce(new ApiError(400, 'Bad'));
    await expect(createWorkoutSchedule(schedule)).rejects.toThrow('Bad');
  });
});
