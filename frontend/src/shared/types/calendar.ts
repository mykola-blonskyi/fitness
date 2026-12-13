// Mirrors backend/src/calendar/calendar.service.ts's CalendarDay.
export interface CalendarDay {
  date: string;
  hasWeighIn: boolean;
  photoSessions: { id: string }[];
  workoutLogs: { id: string; title: string }[];
}
