import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq, gte, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DB } from '../db/db.module';
import * as schema from '../db/schema';
import { todayIso } from '../shared/date';
import { TrainingProgramsService } from '../training-programs/training-programs.service';
import {
  resolveScheduledWorkouts,
  type LoggedWorkout,
  type ScheduledWorkout,
} from './scheduled-workout-states';

const MAX_UPCOMING_ONE_OFFS = 100;

@Injectable()
export class ScheduledWorkoutsService {
  constructor(
    @Inject(DB) private readonly db: NodePgDatabase<typeof schema>,
    private readonly trainingProgramsService: TrainingProgramsService,
  ) {}

  async forDays(
    userId: string,
    dates: string[],
    workoutLogs: LoggedWorkout[],
  ): Promise<Record<string, ScheduledWorkout[]>> {
    const oneOffs = await this.db
      .select({
        id: schema.oneOffScheduledWorkouts.id,
        trainingProgramId: schema.oneOffScheduledWorkouts.trainingProgramId,
        title: schema.trainingPrograms.title,
        date: schema.oneOffScheduledWorkouts.date,
      })
      .from(schema.oneOffScheduledWorkouts)
      .innerJoin(
        schema.trainingPrograms,
        eq(
          schema.trainingPrograms.id,
          schema.oneOffScheduledWorkouts.trainingProgramId,
        ),
      )
      .where(
        and(
          eq(schema.oneOffScheduledWorkouts.userId, userId),
          gte(schema.oneOffScheduledWorkouts.date, dates[0]),
          lte(schema.oneOffScheduledWorkouts.date, dates[dates.length - 1]),
        ),
      )
      .orderBy(asc(schema.oneOffScheduledWorkouts.createdAt));

    return resolveScheduledWorkouts({
      dates,
      today: todayIso(),
      oneOffs,
      workoutLogs,
    });
  }

  async create(
    userId: string,
    date: string,
    trainingProgramId: string,
  ): Promise<void> {
    const today = todayIso();
    if (date < today) {
      throw new BadRequestException(
        'A workout cannot be scheduled on a past date',
      );
    }
    await this.trainingProgramsService.findActive(userId, trainingProgramId);

    const [{ upcoming }] = await this.db
      .select({ upcoming: count() })
      .from(schema.oneOffScheduledWorkouts)
      .where(
        and(
          eq(schema.oneOffScheduledWorkouts.userId, userId),
          gte(schema.oneOffScheduledWorkouts.date, today),
        ),
      );
    if (upcoming >= MAX_UPCOMING_ONE_OFFS) {
      throw new HttpException(
        `At most ${MAX_UPCOMING_ONE_OFFS} upcoming Scheduled Workouts`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await this.db
      .insert(schema.oneOffScheduledWorkouts)
      .values({ userId, trainingProgramId, date })
      .onConflictDoNothing();
  }

  async remove(userId: string, id: string): Promise<void> {
    const [oneOff] = await this.db
      .select({ date: schema.oneOffScheduledWorkouts.date })
      .from(schema.oneOffScheduledWorkouts)
      .where(
        and(
          eq(schema.oneOffScheduledWorkouts.id, id),
          eq(schema.oneOffScheduledWorkouts.userId, userId),
        ),
      );
    if (!oneOff) {
      throw new NotFoundException('Scheduled Workout not found');
    }
    if (oneOff.date < todayIso()) {
      throw new BadRequestException(
        'A past Scheduled Workout cannot be removed',
      );
    }
    await this.db
      .delete(schema.oneOffScheduledWorkouts)
      .where(eq(schema.oneOffScheduledWorkouts.id, id));
  }

  async exportRows(userId: string) {
    return this.db
      .select()
      .from(schema.oneOffScheduledWorkouts)
      .where(eq(schema.oneOffScheduledWorkouts.userId, userId));
  }
}
