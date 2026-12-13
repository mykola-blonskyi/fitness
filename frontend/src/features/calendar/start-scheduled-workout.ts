import { startWorkoutLog } from '@features/workout-logs/actions';

// A successful start redirects to the new Workout Log; only a failure returns.
export async function startScheduledWorkout(
  locale: string,
  date: string,
  trainingProgramId: string,
): Promise<void> {
  const result = await startWorkoutLog(locale, date, { trainingProgramId });
  if (result) throw new Error(result.error);
}
