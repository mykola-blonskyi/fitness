// Mirrors backend/src/calendar/calendar.service.ts's CalendarDay.
export type ScheduledWorkoutState = 'planned' | 'completed' | 'missed';

export interface ScheduledWorkout {
  trainingProgramId: string;
  title: string;
  state: ScheduledWorkoutState;
  oneOffId: string;
}

export interface CalendarDay {
  date: string;
  hasWeighIn: boolean;
  photoSessions: { id: string }[];
  workoutLogs: { id: string; title: string }[];
  scheduledWorkouts: ScheduledWorkout[];
}
