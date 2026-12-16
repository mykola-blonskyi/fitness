import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  lte,
  sql,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DB } from '../db/db.module';
import * as schema from '../db/schema';
import { DailyLogsService } from '../daily-logs/daily-logs.service';
import { ExercisesService } from '../exercises/exercises.service';
import { TrainingProgramsService } from '../training-programs/training-programs.service';
import type { LogWorkoutSetDto } from './dto/log-workout-set.dto';
import type { StartWorkoutLogDto } from './dto/start-workout-log.dto';
import { resolveWorkoutSetValues } from './workout-set-values';
import {
  toWorkoutLogResponse,
  toWorkoutSetResponse,
  type WorkoutLogResponse,
  type WorkoutSetResponse,
  type WorkoutSetRow,
} from './workout-log.mapper';

const DEFAULT_AD_HOC_TITLE = 'Ad hoc workout';

@Injectable()
export class WorkoutLogsService {
  constructor(
    @Inject(DB) private readonly db: NodePgDatabase<typeof schema>,
    private readonly dailyLogsService: DailyLogsService,
    private readonly trainingProgramsService: TrainingProgramsService,
    private readonly exercisesService: ExercisesService,
  ) {}

  // workoutLogs carries no userId column, same convention as `diets` -
  // ownership is only verifiable by joining through its Daily Log.
  private async findOwnedWorkoutLog(
    userId: string,
    id: string,
  ): Promise<{
    workoutLog: typeof schema.workoutLogs.$inferSelect;
    date: string;
  }> {
    const [row] = await this.db
      .select({ workoutLog: schema.workoutLogs, date: schema.dailyLogs.date })
      .from(schema.workoutLogs)
      .innerJoin(
        schema.dailyLogs,
        eq(schema.dailyLogs.id, schema.workoutLogs.dailyLogId),
      )
      .where(
        and(eq(schema.workoutLogs.id, id), eq(schema.dailyLogs.userId, userId)),
      );
    if (!row) {
      throw new NotFoundException('Workout log not found');
    }
    return row;
  }

  private async fetchSets(
    workoutLogIds: string[],
  ): Promise<(WorkoutSetRow & { workoutLogId: string })[]> {
    if (workoutLogIds.length === 0) return [];

    return this.db
      .select({
        id: schema.workoutSets.id,
        workoutLogId: schema.workoutSets.workoutLogId,
        exerciseId: schema.workoutSets.exerciseId,
        setNumber: schema.workoutSets.setNumber,
        weight: schema.workoutSets.weight,
        weightUnit: schema.workoutSets.weightUnit,
        reps: schema.workoutSets.reps,
        durationSeconds: schema.workoutSets.durationSeconds,
        exerciseName: schema.exercises.name,
        exerciseCategory: schema.exercises.category,
      })
      .from(schema.workoutSets)
      .innerJoin(
        schema.exercises,
        eq(schema.exercises.id, schema.workoutSets.exerciseId),
      )
      .where(inArray(schema.workoutSets.workoutLogId, workoutLogIds))
      .orderBy(schema.workoutSets.workoutLogId, schema.workoutSets.createdAt);
  }

  // date selects which Daily Log the new Workout Log attaches to (same
  // findOrCreate-by-date pattern as diets.service.ts's generate()). title
  // is copied from the program at this moment, not joined live - see
  // schema.ts's workoutLogs comment.
  async start(
    userId: string,
    date: string,
    dto: StartWorkoutLogDto,
  ): Promise<WorkoutLogResponse> {
    let title = dto.title?.trim() || undefined;

    if (dto.trainingProgramId) {
      const program = await this.trainingProgramsService.findActive(
        userId,
        dto.trainingProgramId,
      );
      title ??= program.title;
    } else {
      title ??= DEFAULT_AD_HOC_TITLE;
    }

    const dailyLog = await this.dailyLogsService.findOrCreate(userId, date);

    const [inserted] = await this.db
      .insert(schema.workoutLogs)
      .values({
        dailyLogId: dailyLog.id,
        trainingProgramId: dto.trainingProgramId ?? null,
        title,
      })
      .returning();

    return toWorkoutLogResponse(inserted, dailyLog.date, []);
  }

  async list(userId: string): Promise<WorkoutLogResponse[]> {
    const rows = await this.db
      .select({ workoutLog: schema.workoutLogs, date: schema.dailyLogs.date })
      .from(schema.workoutLogs)
      .innerJoin(
        schema.dailyLogs,
        eq(schema.dailyLogs.id, schema.workoutLogs.dailyLogId),
      )
      .where(eq(schema.dailyLogs.userId, userId))
      .orderBy(desc(schema.dailyLogs.date), desc(schema.workoutLogs.createdAt));
    if (rows.length === 0) return [];

    const setRows = await this.fetchSets(rows.map((row) => row.workoutLog.id));

    return rows.map((row) =>
      toWorkoutLogResponse(
        row.workoutLog,
        row.date,
        setRows.filter((set) => set.workoutLogId === row.workoutLog.id),
      ),
    );
  }

  async listInRange(
    userId: string,
    from: string,
    to: string,
  ): Promise<
    {
      id: string;
      title: string;
      trainingProgramId: string | null;
      date: string;
    }[]
  > {
    return this.db
      .select({
        id: schema.workoutLogs.id,
        title: schema.workoutLogs.title,
        trainingProgramId: schema.workoutLogs.trainingProgramId,
        date: schema.dailyLogs.date,
      })
      .from(schema.workoutLogs)
      .innerJoin(
        schema.dailyLogs,
        eq(schema.dailyLogs.id, schema.workoutLogs.dailyLogId),
      )
      .where(
        and(
          eq(schema.dailyLogs.userId, userId),
          gte(schema.dailyLogs.date, from),
          lte(schema.dailyLogs.date, to),
        ),
      )
      .orderBy(asc(schema.workoutLogs.createdAt));
  }

  async findOne(userId: string, id: string): Promise<WorkoutLogResponse> {
    const { workoutLog, date } = await this.findOwnedWorkoutLog(userId, id);
    const setRows = await this.fetchSets([id]);
    return toWorkoutLogResponse(workoutLog, date, setRows);
  }

  // setNumber is server-assigned per (workoutLogId, exerciseId) as
  // max(existing) + 1, same convention as programExercises' orderIndex -
  // computed as a subquery inside the insert so the read and the write are
  // one round trip, not two racing ones. The offline queue can send one
  // set more than once (a lost answer, a reload mid-drain, a second tab);
  // a repeated clientWriteId returns the row the first send inserted.
  async logSet(
    userId: string,
    workoutLogId: string,
    dto: LogWorkoutSetDto,
  ): Promise<WorkoutSetResponse> {
    await this.findOwnedWorkoutLog(userId, workoutLogId);

    const exercise = await this.exercisesService.getById(
      userId,
      dto.exerciseId,
    );
    const values = resolveWorkoutSetValues(exercise.category, dto);

    const [inserted] = await this.db
      .insert(schema.workoutSets)
      .values({
        workoutLogId,
        exerciseId: dto.exerciseId,
        setNumber: sql<number>`(SELECT COALESCE(MAX(${schema.workoutSets.setNumber}), 0) + 1 FROM ${schema.workoutSets} WHERE ${schema.workoutSets.workoutLogId} = ${workoutLogId} AND ${schema.workoutSets.exerciseId} = ${dto.exerciseId})`,
        weight: values.weight == null ? null : values.weight.toString(),
        weightUnit: values.weightUnit,
        reps: values.reps,
        durationSeconds: values.durationSeconds,
        clientWriteId: dto.clientWriteId ?? null,
      })
      .onConflictDoNothing({
        target: [
          schema.workoutSets.workoutLogId,
          schema.workoutSets.clientWriteId,
        ],
      })
      .returning();
    const set =
      inserted ??
      (await this.findSetByClientWriteId(workoutLogId, dto.clientWriteId!));

    return toWorkoutSetResponse({
      id: set.id,
      exerciseId: set.exerciseId,
      exerciseName: exercise.name,
      exerciseCategory: exercise.category,
      setNumber: set.setNumber,
      weight: set.weight,
      weightUnit: set.weightUnit,
      reps: set.reps,
      durationSeconds: set.durationSeconds,
    });
  }

  async exportRows(userId: string) {
    const workoutLogs = await this.db
      .select(getTableColumns(schema.workoutLogs))
      .from(schema.workoutLogs)
      .innerJoin(
        schema.dailyLogs,
        eq(schema.dailyLogs.id, schema.workoutLogs.dailyLogId),
      )
      .where(eq(schema.dailyLogs.userId, userId));
    const workoutSets = await this.db
      .select(getTableColumns(schema.workoutSets))
      .from(schema.workoutSets)
      .innerJoin(
        schema.workoutLogs,
        eq(schema.workoutLogs.id, schema.workoutSets.workoutLogId),
      )
      .innerJoin(
        schema.dailyLogs,
        eq(schema.dailyLogs.id, schema.workoutLogs.dailyLogId),
      )
      .where(eq(schema.dailyLogs.userId, userId));
    return { workoutLogs, workoutSets };
  }

  private async findSetByClientWriteId(
    workoutLogId: string,
    clientWriteId: string,
  ): Promise<typeof schema.workoutSets.$inferSelect> {
    const [row] = await this.db
      .select()
      .from(schema.workoutSets)
      .where(
        and(
          eq(schema.workoutSets.workoutLogId, workoutLogId),
          eq(schema.workoutSets.clientWriteId, clientWriteId),
        ),
      );
    return row;
  }
}
