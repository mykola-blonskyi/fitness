import { Injectable } from '@nestjs/common';
import { DailyLogsService } from '../daily-logs/daily-logs.service';
import { PhotoSessionsService } from '../photo-sessions/photo-sessions.service';
import type { ScheduledWorkout } from '../scheduled-workouts/scheduled-workout-states';
import { ScheduledWorkoutsService } from '../scheduled-workouts/scheduled-workouts.service';
import { WorkoutLogsService } from '../workout-logs/workout-logs.service';

export interface CalendarDay {
  date: string;
  hasWeighIn: boolean;
  photoSessions: { id: string }[];
  workoutLogs: { id: string; title: string }[];
  scheduledWorkouts: ScheduledWorkout[];
}

@Injectable()
export class CalendarService {
  constructor(
    private readonly dailyLogsService: DailyLogsService,
    private readonly workoutLogsService: WorkoutLogsService,
    private readonly photoSessionsService: PhotoSessionsService,
    private readonly scheduledWorkoutsService: ScheduledWorkoutsService,
  ) {}

  async getDays(userId: string, dates: string[]): Promise<CalendarDay[]> {
    const from = dates[0];
    const to = dates[dates.length - 1];
    const [weighInDates, workoutLogs, photoSessions] = await Promise.all([
      this.dailyLogsService.findWeighInDates(userId, from, to),
      this.workoutLogsService.listInRange(userId, from, to),
      this.photoSessionsService.listInRange(userId, from, to),
    ]);
    const scheduledWorkouts = await this.scheduledWorkoutsService.forDays(
      userId,
      dates,
      workoutLogs,
    );
    const weighIns = new Set(weighInDates);

    return dates.map((date) => ({
      date,
      hasWeighIn: weighIns.has(date),
      photoSessions: photoSessions
        .filter((session) => session.date === date)
        .map(({ id }) => ({ id })),
      workoutLogs: workoutLogs
        .filter((log) => log.date === date)
        .map(({ id, title }) => ({ id, title })),
      scheduledWorkouts: scheduledWorkouts[date],
    }));
  }
}
