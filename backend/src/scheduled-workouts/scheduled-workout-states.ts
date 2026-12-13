export type ScheduledWorkoutState = 'planned' | 'completed' | 'missed';

export interface ScheduledWorkout {
  trainingProgramId: string;
  title: string;
  state: ScheduledWorkoutState;
  oneOffId: string;
}

export interface OneOffRow {
  id: string;
  trainingProgramId: string;
  title: string;
  date: string;
}

export interface LoggedWorkout {
  trainingProgramId: string | null;
  date: string;
}

export function resolveScheduledWorkouts({
  dates,
  today,
  oneOffs,
  workoutLogs,
}: {
  dates: string[];
  today: string;
  oneOffs: OneOffRow[];
  workoutLogs: LoggedWorkout[];
}): Record<string, ScheduledWorkout[]> {
  const logged = new Set(
    workoutLogs.map((log) => `${log.trainingProgramId}|${log.date}`),
  );

  return Object.fromEntries(
    dates.map((date) => [
      date,
      oneOffs
        .filter((oneOff) => oneOff.date === date)
        .map((oneOff) => ({
          trainingProgramId: oneOff.trainingProgramId,
          title: oneOff.title,
          state: logged.has(`${oneOff.trainingProgramId}|${date}`)
            ? 'completed'
            : date >= today
              ? 'planned'
              : 'missed',
          oneOffId: oneOff.id,
        })),
    ]),
  );
}
