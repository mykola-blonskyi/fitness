// Mirrors backend/src/calendar/calendar.service.ts's CalendarDay.
export type ScheduledWorkoutState =
  'planned' | 'completed' | 'skipped' | 'missed';

export interface WorkoutSchedule {
  id: string;
  // ISO weekdays, 1 is Monday.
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
  schedule: WorkoutSchedule | null;
}

export interface CalendarDay {
  date: string;
  hasWeighIn: boolean;
  photoSessions: { id: string }[];
  workoutLogs: { id: string; title: string }[];
  scheduledWorkouts: ScheduledWorkout[];
}
