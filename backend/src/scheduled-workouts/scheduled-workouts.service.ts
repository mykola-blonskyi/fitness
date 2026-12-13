import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { and, asc, count, eq, gte, isNull, lte, ne, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DB, type Tx } from '../db/db.module';
import * as schema from '../db/schema';
import { todayIso } from '../shared/date';
import { TrainingProgramsService } from '../training-programs/training-programs.service';
import {
  resolveScheduledWorkouts,
  type LoggedWorkout,
  type ScheduledWorkout,
} from './scheduled-workout-states';

type Db = NodePgDatabase<typeof schema>;

const MAX_UPCOMING_ONE_OFFS = 100;
const MAX_RUNNING_SCHEDULES = 50;
const MAX_UPCOMING_SKIPS = 100;

const dayBefore = (date: string) =>
  new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10);
const sortedWeekdays = (weekdays: number[]) =>
  [...new Set(weekdays)].sort((a, b) => a - b);

interface ScheduleChange {
  weekdays: number[];
  endDate: string | null;
}

@Injectable()
export class ScheduledWorkoutsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(forwardRef(() => TrainingProgramsService))
    private readonly trainingProgramsService: TrainingProgramsService,
  ) {}

  async forDays(
    userId: string,
    dates: string[],
    workoutLogs: LoggedWorkout[],
  ): Promise<Record<string, ScheduledWorkout[]>> {
    const from = dates[0];
    const to = dates[dates.length - 1];
    const [oneOffs, schedules, skips] = await Promise.all([
      this.db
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
            gte(schema.oneOffScheduledWorkouts.date, from),
            lte(schema.oneOffScheduledWorkouts.date, to),
          ),
        )
        .orderBy(asc(schema.oneOffScheduledWorkouts.createdAt)),
      this.db
        .select({
          id: schema.workoutSchedules.id,
          trainingProgramId: schema.workoutSchedules.trainingProgramId,
          title: schema.trainingPrograms.title,
          weekdays: schema.workoutSchedules.weekdays,
          startDate: schema.workoutSchedules.startDate,
          endDate: schema.workoutSchedules.endDate,
        })
        .from(schema.workoutSchedules)
        .innerJoin(
          schema.trainingPrograms,
          eq(
            schema.trainingPrograms.id,
            schema.workoutSchedules.trainingProgramId,
          ),
        )
        .where(
          and(
            eq(schema.workoutSchedules.userId, userId),
            lte(schema.workoutSchedules.startDate, to),
            or(
              isNull(schema.workoutSchedules.endDate),
              gte(schema.workoutSchedules.endDate, from),
            ),
          ),
        )
        .orderBy(asc(schema.workoutSchedules.createdAt)),
      this.db
        .select({
          trainingProgramId: schema.scheduledWorkoutSkips.trainingProgramId,
          date: schema.scheduledWorkoutSkips.date,
          reason: schema.scheduledWorkoutSkips.reason,
        })
        .from(schema.scheduledWorkoutSkips)
        .where(
          and(
            eq(schema.scheduledWorkoutSkips.userId, userId),
            gte(schema.scheduledWorkoutSkips.date, from),
            lte(schema.scheduledWorkoutSkips.date, to),
          ),
        ),
    ]);

    return resolveScheduledWorkouts({
      dates,
      today: todayIso(),
      oneOffs,
      schedules,
      skips,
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

  async createSchedule(
    userId: string,
    {
      trainingProgramId,
      weekdays,
      startDate,
      endDate,
    }: ScheduleChange & { trainingProgramId: string; startDate: string },
  ): Promise<void> {
    const today = todayIso();
    if (startDate < today) {
      throw new BadRequestException(
        'A Workout Schedule cannot start on a past date',
      );
    }
    if (endDate !== null && endDate < startDate) {
      throw new BadRequestException(
        'A Workout Schedule cannot end before it starts',
      );
    }
    await this.trainingProgramsService.findActive(userId, trainingProgramId);

    const [{ running }] = await this.db
      .select({ running: count() })
      .from(schema.workoutSchedules)
      .where(
        and(
          eq(schema.workoutSchedules.userId, userId),
          or(
            isNull(schema.workoutSchedules.endDate),
            gte(schema.workoutSchedules.endDate, today),
          ),
        ),
      );
    if (running >= MAX_RUNNING_SCHEDULES) {
      throw new HttpException(
        `At most ${MAX_RUNNING_SCHEDULES} Workout Schedules that have not ended`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.assertNoOverlap(userId, {
      trainingProgramId,
      startDate,
      endDate,
    });

    await this.db.insert(schema.workoutSchedules).values({
      userId,
      trainingProgramId,
      weekdays: sortedWeekdays(weekdays),
      startDate,
      endDate,
    });
  }

  // ADR-029: a started schedule is never rewritten in place.
  async updateSchedule(
    userId: string,
    id: string,
    { weekdays, endDate }: ScheduleChange,
  ): Promise<void> {
    const today = todayIso();
    const schedule = await this.findSchedule(userId, id);
    if (schedule.endDate !== null && schedule.endDate < today) {
      throw new BadRequestException(
        'A Workout Schedule that has ended cannot be changed',
      );
    }
    if (endDate !== null && endDate < today) {
      throw new BadRequestException(
        'A Workout Schedule cannot end in the past',
      );
    }
    if (endDate !== null && endDate < schedule.startDate) {
      throw new BadRequestException(
        'A Workout Schedule cannot end before it starts',
      );
    }

    const days = sortedWeekdays(weekdays);
    const sameWeekdays = days.join() === schedule.weekdays.join();
    const inPlace = schedule.startDate >= today || sameWeekdays;
    await this.assertNoOverlap(
      userId,
      {
        trainingProgramId: schedule.trainingProgramId,
        startDate: inPlace ? schedule.startDate : today,
        endDate,
      },
      id,
    );
    if (inPlace) {
      await this.db
        .update(schema.workoutSchedules)
        .set({ weekdays: days, endDate })
        .where(eq(schema.workoutSchedules.id, id));
      return;
    }
    await this.db.transaction(async (tx) => {
      const ended = await tx
        .update(schema.workoutSchedules)
        .set({ endDate: dayBefore(today) })
        .where(
          and(
            eq(schema.workoutSchedules.id, id),
            or(
              isNull(schema.workoutSchedules.endDate),
              gte(schema.workoutSchedules.endDate, today),
            ),
          ),
        )
        .returning({ id: schema.workoutSchedules.id });
      // A concurrent change already split it.
      if (ended.length === 0) return;
      await tx.insert(schema.workoutSchedules).values({
        userId,
        trainingProgramId: schedule.trainingProgramId,
        weekdays: days,
        startDate: today,
        endDate,
      });
    });
  }

  async removeSchedule(userId: string, id: string): Promise<void> {
    const schedule = await this.findSchedule(userId, id);
    await this.endSchedule(this.db, { id, ...schedule }, todayIso());
  }

  private async endSchedule(
    db: Db | Tx,
    schedule: { id: string; startDate: string; endDate: string | null },
    today: string,
  ): Promise<void> {
    if (schedule.startDate >= today) {
      await db
        .delete(schema.workoutSchedules)
        .where(eq(schema.workoutSchedules.id, schedule.id));
    } else if (schedule.endDate === null || schedule.endDate >= today) {
      await db
        .update(schema.workoutSchedules)
        .set({ endDate: dayBefore(today) })
        .where(eq(schema.workoutSchedules.id, schedule.id));
    }
  }

  async stopPlanningProgram(
    tx: Tx,
    userId: string,
    trainingProgramId: string,
  ): Promise<void> {
    const today = todayIso();
    const schedules = await tx
      .select({
        id: schema.workoutSchedules.id,
        startDate: schema.workoutSchedules.startDate,
        endDate: schema.workoutSchedules.endDate,
      })
      .from(schema.workoutSchedules)
      .where(
        and(
          eq(schema.workoutSchedules.userId, userId),
          eq(schema.workoutSchedules.trainingProgramId, trainingProgramId),
        ),
      );
    for (const schedule of schedules) {
      await this.endSchedule(tx, schedule, today);
    }
    await tx
      .delete(schema.oneOffScheduledWorkouts)
      .where(
        and(
          eq(schema.oneOffScheduledWorkouts.userId, userId),
          eq(
            schema.oneOffScheduledWorkouts.trainingProgramId,
            trainingProgramId,
          ),
          gte(schema.oneOffScheduledWorkouts.date, today),
        ),
      );
  }

  async plannedProgramIds(userId: string): Promise<Set<string>> {
    const today = todayIso();
    const [schedules, oneOffs] = await Promise.all([
      this.db
        .selectDistinct({
          trainingProgramId: schema.workoutSchedules.trainingProgramId,
        })
        .from(schema.workoutSchedules)
        .where(
          and(
            eq(schema.workoutSchedules.userId, userId),
            or(
              isNull(schema.workoutSchedules.endDate),
              gte(schema.workoutSchedules.endDate, today),
            ),
          ),
        ),
      this.db
        .selectDistinct({
          trainingProgramId: schema.oneOffScheduledWorkouts.trainingProgramId,
        })
        .from(schema.oneOffScheduledWorkouts)
        .where(
          and(
            eq(schema.oneOffScheduledWorkouts.userId, userId),
            gte(schema.oneOffScheduledWorkouts.date, today),
          ),
        ),
    ]);
    return new Set(
      [...schedules, ...oneOffs].map((row) => row.trainingProgramId),
    );
  }

  private async assertNoOverlap(
    userId: string,
    {
      trainingProgramId,
      startDate,
      endDate,
    }: { trainingProgramId: string; startDate: string; endDate: string | null },
    exceptId: string | null = null,
  ): Promise<void> {
    const schedules = await this.db
      .select({
        id: schema.workoutSchedules.id,
        startDate: schema.workoutSchedules.startDate,
        endDate: schema.workoutSchedules.endDate,
      })
      .from(schema.workoutSchedules)
      .where(
        and(
          eq(schema.workoutSchedules.userId, userId),
          eq(schema.workoutSchedules.trainingProgramId, trainingProgramId),
        ),
      );
    const overlaps = schedules.some(
      (other) =>
        other.id !== exceptId &&
        (endDate === null || other.startDate <= endDate) &&
        (other.endDate === null || startDate <= other.endDate),
    );
    if (overlaps) {
      throw new ConflictException(
        'This Training Program already repeats in that period',
      );
    }
  }

  private async findSchedule(userId: string, id: string) {
    const [schedule] = await this.db
      .select({
        trainingProgramId: schema.workoutSchedules.trainingProgramId,
        weekdays: schema.workoutSchedules.weekdays,
        startDate: schema.workoutSchedules.startDate,
        endDate: schema.workoutSchedules.endDate,
      })
      .from(schema.workoutSchedules)
      .where(
        and(
          eq(schema.workoutSchedules.id, id),
          eq(schema.workoutSchedules.userId, userId),
        ),
      );
    if (!schedule) {
      throw new NotFoundException('Workout Schedule not found');
    }
    return schedule;
  }

  async skip(
    userId: string,
    date: string,
    trainingProgramId: string,
    rawReason: string | null,
  ): Promise<void> {
    const reason = rawReason?.trim() || null;
    const days = await this.forDays(userId, [date], []);
    if (
      !days[date].some(
        (scheduled) => scheduled.trainingProgramId === trainingProgramId,
      )
    ) {
      throw new NotFoundException('Scheduled Workout not found');
    }

    if (date >= todayIso()) {
      const [{ upcoming }] = await this.db
        .select({ upcoming: count() })
        .from(schema.scheduledWorkoutSkips)
        .where(
          and(
            eq(schema.scheduledWorkoutSkips.userId, userId),
            gte(schema.scheduledWorkoutSkips.date, todayIso()),
            or(
              ne(schema.scheduledWorkoutSkips.date, date),
              ne(
                schema.scheduledWorkoutSkips.trainingProgramId,
                trainingProgramId,
              ),
            ),
          ),
        );
      if (upcoming >= MAX_UPCOMING_SKIPS) {
        throw new HttpException(
          `At most ${MAX_UPCOMING_SKIPS} upcoming skips`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    await this.db
      .insert(schema.scheduledWorkoutSkips)
      .values({ userId, trainingProgramId, date, reason })
      .onConflictDoUpdate({
        target: [
          schema.scheduledWorkoutSkips.userId,
          schema.scheduledWorkoutSkips.trainingProgramId,
          schema.scheduledWorkoutSkips.date,
        ],
        set: { reason },
      });
  }

  async unskip(
    userId: string,
    date: string,
    trainingProgramId: string,
  ): Promise<void> {
    await this.db
      .delete(schema.scheduledWorkoutSkips)
      .where(
        and(
          eq(schema.scheduledWorkoutSkips.userId, userId),
          eq(schema.scheduledWorkoutSkips.trainingProgramId, trainingProgramId),
          eq(schema.scheduledWorkoutSkips.date, date),
        ),
      );
  }

  async exportRows(userId: string) {
    const [oneOffScheduledWorkouts, workoutSchedules, scheduledWorkoutSkips] =
      await Promise.all([
        this.db
          .select()
          .from(schema.oneOffScheduledWorkouts)
          .where(eq(schema.oneOffScheduledWorkouts.userId, userId)),
        this.db
          .select()
          .from(schema.workoutSchedules)
          .where(eq(schema.workoutSchedules.userId, userId)),
        this.db
          .select()
          .from(schema.scheduledWorkoutSkips)
          .where(eq(schema.scheduledWorkoutSkips.userId, userId)),
      ]);
    return { oneOffScheduledWorkouts, workoutSchedules, scheduledWorkoutSkips };
  }
}
