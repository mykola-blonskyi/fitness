export type ScheduledWorkoutState =
  'planned' | 'completed' | 'skipped' | 'missed';

export interface WorkoutScheduleSummary {
  id: string;
  weekdays: number[];
  startDate: string;
  endDate: string | null;
}

export interface ScheduledWorkout {
  trainingProgramId: string;
  title: string;
  state: ScheduledWorkoutState;
  skipReason: string | null;
  oneOffId: string | null;
  schedule: WorkoutScheduleSummary | null;
}

export interface OneOffRow {
  id: string;
  trainingProgramId: string;
  title: string;
  date: string;
}

export interface ScheduleRow extends WorkoutScheduleSummary {
  trainingProgramId: string;
  title: string;
}

export interface SkipRow {
  trainingProgramId: string;
  date: string;
  reason: string | null;
}

export interface LoggedWorkout {
  trainingProgramId: string | null;
  date: string;
}

export function isoWeekday(date: string): number {
  return ((new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7) + 1;
}

export function resolveScheduledWorkouts({
  dates,
  today,
  oneOffs,
  schedules,
  skips,
  workoutLogs,
}: {
  dates: string[];
  today: string;
  oneOffs: OneOffRow[];
  schedules: ScheduleRow[];
  skips: SkipRow[];
  workoutLogs: LoggedWorkout[];
}): Record<string, ScheduledWorkout[]> {
  const logged = new Set(
    workoutLogs.map((log) => `${log.trainingProgramId}|${log.date}`),
  );
  const skipped = new Map(
    skips.map((skip) => [`${skip.trainingProgramId}|${skip.date}`, skip]),
  );

  return Object.fromEntries(
    dates.map((date) => {
      const byProgram = new Map<string, ScheduledWorkout>();
      const on = ({ trainingProgramId, title }: OneOffRow | ScheduleRow) => {
        let scheduled = byProgram.get(trainingProgramId);
        if (!scheduled) {
          const key = `${trainingProgramId}|${date}`;
          const skip = logged.has(key) ? undefined : skipped.get(key);
          scheduled = {
            trainingProgramId,
            title,
            state: logged.has(key)
              ? 'completed'
              : skip
                ? 'skipped'
                : date >= today
                  ? 'planned'
                  : 'missed',
            skipReason: skip?.reason ?? null,
            oneOffId: null,
            schedule: null,
          };
          byProgram.set(trainingProgramId, scheduled);
        }
        return scheduled;
      };

      for (const oneOff of oneOffs) {
        if (oneOff.date === date) on(oneOff).oneOffId = oneOff.id;
      }
      const weekday = isoWeekday(date);
      for (const row of schedules) {
        if (
          row.weekdays.includes(weekday) &&
          row.startDate <= date &&
          (row.endDate === null || date <= row.endDate)
        ) {
          const { id, weekdays, startDate, endDate } = row;
          on(row).schedule ??= { id, weekdays, startDate, endDate };
        }
      }
      return [date, [...byProgram.values()]];
    }),
  );
}
