import { Module } from '@nestjs/common';
import { DailyLogsModule } from '../daily-logs/daily-logs.module';
import { PhotoSessionsModule } from '../photo-sessions/photo-sessions.module';
import { ScheduledWorkoutsModule } from '../scheduled-workouts/scheduled-workouts.module';
import { WorkoutLogsModule } from '../workout-logs/workout-logs.module';
import { CalendarController } from './calendar.controller';
import { CalendarService } from './calendar.service';

@Module({
  imports: [
    DailyLogsModule,
    WorkoutLogsModule,
    PhotoSessionsModule,
    ScheduledWorkoutsModule,
  ],
  controllers: [CalendarController],
  providers: [CalendarService],
})
export class CalendarModule {}
