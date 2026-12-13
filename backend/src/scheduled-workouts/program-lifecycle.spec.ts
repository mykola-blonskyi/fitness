import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import * as schema from '../db/schema';
import { todayIso } from '../shared/date';
import { ScheduledWorkoutsService } from './scheduled-workouts.service';

const DAY_MS = 86_400_000;
const today = todayIso();
const shift = (days: number) =>
  new Date(Date.parse(today) + days * DAY_MS).toISOString().slice(0, 10);
const yesterday = shift(-1);

interface Schedule {
  id: string;
  startDate: string;
  endDate: string | null;
}

// The predicates are rendered to the SQL Postgres receives, since a mocked
// chain cannot evaluate them.
const dialect = new PgDialect();
const render = (where: SQL) => dialect.sqlToQuery(where);

function fakeTx(schedules: Schedule[]) {
  const reads: SQL[] = [];
  const writes: {
    op: 'update' | 'delete';
    table: unknown;
    values?: unknown;
    where?: SQL;
  }[] = [];
  const write = (op: 'update' | 'delete') => (table: unknown) => {
    const entry: (typeof writes)[number] = { op, table };
    writes.push(entry);
    const where = (condition: SQL) => {
      entry.where = condition;
      return Promise.resolve();
    };
    return {
      set: (values: unknown) => {
        entry.values = values;
        return { where };
      },
      where,
    };
  };
  const tx = {
    select: () => ({
      from: () => ({
        where: (condition: SQL) => {
          reads.push(condition);
          return Promise.resolve(schedules);
        },
      }),
    }),
    update: write('update'),
    delete: write('delete'),
  };
  return { tx, reads, writes };
}

async function stopPlanning(schedules: Schedule[]) {
  const fake = fakeTx(schedules);
  const service = new ScheduledWorkoutsService({} as never, {} as never);
  await service.stopPlanningProgram(fake.tx as never, 'user-1', 'program-1');
  const scheduleWrites = (id: string) =>
    fake.writes
      .filter(
        (w) =>
          w.table === schema.workoutSchedules &&
          w.where &&
          render(w.where).params.includes(id),
      )
      .map(({ op, values }) => (values ? { op, values } : { op }));
  return { ...fake, scheduleWrites };
}

describe('ScheduledWorkoutsService.stopPlanningProgram', () => {
  it('ends a schedule that started in the past yesterday, keeping its past', async () => {
    const { scheduleWrites } = await stopPlanning([
      { id: 'running', startDate: shift(-30), endDate: null },
      { id: 'running-with-end', startDate: shift(-30), endDate: shift(30) },
    ]);
    expect(scheduleWrites('running')).toEqual([
      { op: 'update', values: { endDate: yesterday } },
    ]);
    expect(scheduleWrites('running-with-end')).toEqual([
      { op: 'update', values: { endDate: yesterday } },
    ]);
  });

  it('deletes a schedule that starts today or later', async () => {
    const { scheduleWrites } = await stopPlanning([
      { id: 'starts-today', startDate: today, endDate: null },
      { id: 'starts-later', startDate: shift(7), endDate: null },
    ]);
    expect(scheduleWrites('starts-today')).toEqual([{ op: 'delete' }]);
    expect(scheduleWrites('starts-later')).toEqual([{ op: 'delete' }]);
  });

  it('leaves a schedule that has already ended untouched', async () => {
    const { scheduleWrites } = await stopPlanning([
      { id: 'ended', startDate: shift(-30), endDate: shift(-10) },
    ]);
    expect(scheduleWrites('ended')).toEqual([]);
  });

  it("reads only this user's schedules of this program", async () => {
    const { reads } = await stopPlanning([]);
    expect(reads).toHaveLength(1);
    expect(render(reads[0])).toMatchObject({
      sql: '("workout_schedules"."user_id" = $1 and "workout_schedules"."training_program_id" = $2)',
      params: ['user-1', 'program-1'],
    });
  });

  it("deletes this user's one-offs of this program dated today or later, and no earlier one", async () => {
    const { writes } = await stopPlanning([]);
    const oneOffDeletes = writes.filter(
      (w) => w.table === schema.oneOffScheduledWorkouts,
    );
    expect(oneOffDeletes.map((w) => w.op)).toEqual(['delete']);
    expect(render(oneOffDeletes[0].where!)).toMatchObject({
      sql: '("one_off_scheduled_workouts"."user_id" = $1 and "one_off_scheduled_workouts"."training_program_id" = $2 and "one_off_scheduled_workouts"."date" >= $3)',
      params: ['user-1', 'program-1', today],
    });
  });
});
