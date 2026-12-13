import {
  BadRequestException,
  HttpStatus,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { getTableName, type SQL, type Table } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import * as schema from '../db/schema';
import { todayIso } from '../shared/date';
import { TrainingProgramsService } from '../training-programs/training-programs.service';
import { SkipScheduledWorkoutDto } from './dto/skip-scheduled-workout.dto';
import { ScheduledWorkoutsService } from './scheduled-workouts.service';

const DAY_MS = 86_400_000;
const today = todayIso();
const shift = (days: number) =>
  new Date(Date.parse(today) + days * DAY_MS).toISOString().slice(0, 10);
const yesterday = shift(-1);
const tomorrow = shift(1);
const lastMonth = shift(-30);
const nextMonth = shift(30);

const program = {
  id: 'program-1',
  userId: 'user-1',
  title: 'Push day',
  isArchived: false,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// Every query builder chain resolves to the rows given for the table its
// .from() names, so the real TrainingProgramsService rule runs unmocked. The
// chain cannot evaluate a where, so each one is kept for rendering to SQL.
type Rows = unknown[] | ((fields: object) => unknown[]);

function fakeDb({
  ownedProgram,
  rows = new Map(),
}: {
  ownedProgram?: typeof program;
  rows?: Map<unknown, Rows>;
}) {
  const writes: {
    op: string;
    table: unknown;
    values?: unknown;
    onConflictSet?: unknown;
  }[] = [];
  const wheres: { table: unknown; where: SQL }[] = [];
  const chainFor = (
    table?: unknown,
    write?: (typeof writes)[number],
    fields: object = {},
  ): unknown =>
    new Proxy(
      {},
      {
        get: (_, prop) => {
          if (prop === 'then') {
            const tableRows = rows.get(table) ?? [];
            const result = Promise.resolve(
              typeof tableRows === 'function' ? tableRows(fields) : tableRows,
            );
            return (...args: Parameters<typeof result.then>) =>
              result.then(...args);
          }
          if (prop === 'from') {
            return (from: unknown) => chainFor(from, undefined, fields);
          }
          if (prop === 'where') {
            return (where: SQL) => {
              wheres.push({ table: write ? write.table : table, where });
              return chainFor(table, write, fields);
            };
          }
          if (prop === 'returning') {
            return () => Promise.resolve([{ id: 'returned' }]);
          }
          if (write && prop === 'onConflictDoUpdate') {
            return ({ set }: { set: unknown }) => {
              write.onConflictSet = set;
              return chainFor(table, write);
            };
          }
          if (write && (prop === 'set' || prop === 'values')) {
            return (values: unknown) => {
              write.values = values;
              return chainFor(table, write);
            };
          }
          return () => chainFor(table, write, fields);
        },
      },
    );
  const writeOf = (op: string) =>
    jest.fn((table: unknown) => {
      const write = { op, table };
      writes.push(write);
      return chainFor(undefined, write);
    });
  const db = {
    writes,
    wheres,
    select: jest.fn((fields: object) => chainFor(undefined, undefined, fields)),
    insert: writeOf('insert'),
    update: writeOf('update'),
    delete: writeOf('delete'),
    query: {
      trainingPrograms: {
        findFirst: jest.fn().mockResolvedValue(ownedProgram),
      },
    },
  };
  return Object.assign(db, {
    transaction: jest.fn((run: (tx: typeof db) => Promise<void>) => run(db)),
  });
}

const dialect = new PgDialect();
function userIdOf(where: SQL, table: Table) {
  const { sql, params } = dialect.sqlToQuery(where);
  const match = new RegExp(
    `"${getTableName(table)}"\\."user_id" = \\$(\\d+)`,
  ).exec(sql);
  return match ? params[Number(match[1]) - 1] : undefined;
}

function userIdFilter(db: ReturnType<typeof fakeDb>, table: Table) {
  return db.wheres
    .filter((entry) => entry.table === table)
    .map(({ where }) => userIdOf(where, table));
}

function programOwner(db: ReturnType<typeof fakeDb>) {
  const [[{ where }]] = db.query.trainingPrograms.findFirst.mock.calls as [
    [{ where: SQL }],
  ];
  return userIdOf(where, schema.trainingPrograms);
}

function buildService(db: ReturnType<typeof fakeDb>) {
  const programs = new TrainingProgramsService(
    db as never,
    {} as never,
    {} as never,
  );
  return new ScheduledWorkoutsService(db as never, programs);
}

const active = new Map<unknown, unknown[]>([
  [schema.userActivePrograms, [{ trainingProgramId: program.id }]],
  [schema.oneOffScheduledWorkouts, [{ upcoming: 0 }]],
]);

describe('ScheduledWorkoutsService.create', () => {
  it('schedules an active program on today', async () => {
    const db = fakeDb({ ownedProgram: program, rows: active });
    await buildService(db).create('user-1', today, program.id);
    expect(db.insert).toHaveBeenCalledWith(schema.oneOffScheduledWorkouts);
  });

  it('rejects a date before today', async () => {
    const db = fakeDb({ ownedProgram: program, rows: active });
    await expect(
      buildService(db).create('user-1', yesterday, program.id),
    ).rejects.toThrow(BadRequestException);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('rejects a program that is not active, as starting a Workout Log does', async () => {
    const db = fakeDb({ ownedProgram: program });
    await expect(
      buildService(db).create('user-1', tomorrow, program.id),
    ).rejects.toThrow('Training program is not currently active');
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("looks the program up among the caller's own, and rejects a missing one as not found", async () => {
    const db = fakeDb({ rows: active });
    await expect(
      buildService(db).create('user-1', tomorrow, program.id),
    ).rejects.toThrow(NotFoundException);
    expect(programOwner(db)).toBe('user-1');
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('rejects scheduling past the per-user limit of upcoming one-offs', async () => {
    const db = fakeDb({
      ownedProgram: program,
      rows: new Map<unknown, unknown[]>([
        ...active,
        [schema.oneOffScheduledWorkouts, [{ upcoming: 100 }]],
      ]),
    });
    await expect(
      buildService(db).create('user-1', tomorrow, program.id),
    ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe('ScheduledWorkoutsService.remove', () => {
  const withOneOff = (date: string) =>
    fakeDb({
      rows: new Map([[schema.oneOffScheduledWorkouts, [{ date }]]]),
    });

  it('removes a future one-off', async () => {
    const db = withOneOff(tomorrow);
    await buildService(db).remove('user-1', 'one-off-1');
    expect(db.delete).toHaveBeenCalledWith(schema.oneOffScheduledWorkouts);
  });

  it('rejects removing a past one-off', async () => {
    const db = withOneOff(yesterday);
    await expect(
      buildService(db).remove('user-1', 'one-off-1'),
    ).rejects.toThrow(BadRequestException);
    expect(db.delete).not.toHaveBeenCalled();
  });

  it("looks the one-off up among the caller's own, and rejects a missing one as not found", async () => {
    const db = fakeDb({});
    await expect(
      buildService(db).remove('user-1', 'one-off-1'),
    ).rejects.toThrow(NotFoundException);
    expect(userIdFilter(db, schema.oneOffScheduledWorkouts)).toEqual([
      'user-1',
    ]);
    expect(db.delete).not.toHaveBeenCalled();
  });
});

describe('ScheduledWorkoutsService.createSchedule', () => {
  const withActive = (
    running = 0,
    existing: { id: string; startDate: string; endDate: string | null }[] = [],
  ) =>
    fakeDb({
      ownedProgram: program,
      rows: new Map<unknown, Rows>([
        ...active,
        [
          schema.workoutSchedules,
          (fields) => ('running' in fields ? [{ running }] : existing),
        ],
      ]),
    });
  const schedule = (startDate: string, endDate: string | null = null) => ({
    trainingProgramId: program.id,
    weekdays: [3, 1],
    startDate,
    endDate,
  });

  it('creates a schedule from today with its weekdays in order', async () => {
    const db = withActive();
    await buildService(db).createSchedule('user-1', schedule(today, nextMonth));
    expect(db.writes).toEqual([
      {
        op: 'insert',
        table: schema.workoutSchedules,
        values: {
          userId: 'user-1',
          trainingProgramId: program.id,
          weekdays: [1, 3],
          startDate: today,
          endDate: nextMonth,
        },
      },
    ]);
  });

  it('rejects a start date before today', async () => {
    const db = withActive();
    await expect(
      buildService(db).createSchedule('user-1', schedule(yesterday)),
    ).rejects.toThrow(BadRequestException);
    expect(db.writes).toEqual([]);
  });

  it('rejects an end date before the start date', async () => {
    const db = withActive();
    await expect(
      buildService(db).createSchedule('user-1', schedule(nextMonth, tomorrow)),
    ).rejects.toThrow('A Workout Schedule cannot end before it starts');
    expect(db.writes).toEqual([]);
  });

  it('rejects a program that is not active, as a one-off does', async () => {
    const db = fakeDb({ ownedProgram: program });
    await expect(
      buildService(db).createSchedule('user-1', schedule(tomorrow)),
    ).rejects.toThrow('Training program is not currently active');
    expect(db.writes).toEqual([]);
  });

  it("looks the program up among the caller's own, and rejects a missing one as not found", async () => {
    const db = fakeDb({ rows: active });
    await expect(
      buildService(db).createSchedule('user-1', schedule(tomorrow)),
    ).rejects.toThrow(NotFoundException);
    expect(programOwner(db)).toBe('user-1');
    expect(db.writes).toEqual([]);
  });

  it('rejects creating past the per-user limit of schedules that have not ended', async () => {
    const db = withActive(50);
    await expect(
      buildService(db).createSchedule('user-1', schedule(tomorrow)),
    ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    expect(db.writes).toEqual([]);
  });

  it('rejects a schedule whose dates overlap another schedule of the same program, whatever its weekdays', async () => {
    const db = withActive(1, [
      { id: 'mon-wed', startDate: today, endDate: nextMonth },
    ]);
    await expect(
      buildService(db).createSchedule('user-1', {
        ...schedule(tomorrow, shift(60)),
        weekdays: [2],
      }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
    expect(db.writes).toEqual([]);
  });

  it('accepts a schedule that starts the day after the other one ends', async () => {
    const db = withActive(1, [
      { id: 'current-block', startDate: today, endDate: nextMonth },
    ]);
    await buildService(db).createSchedule('user-1', schedule(shift(31)));
    expect(db.writes).toHaveLength(1);
  });

  it('rejects any later schedule while one has no end date', async () => {
    const db = withActive(1, [
      { id: 'open-ended', startDate: today, endDate: null },
    ]);
    await expect(
      buildService(db).createSchedule(
        'user-1',
        schedule(shift(365), shift(400)),
      ),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
    expect(db.writes).toEqual([]);
  });

  it("compares only with the caller's schedules of the same program, so another program never conflicts", async () => {
    const db = withActive();
    await buildService(db).createSchedule('user-1', schedule(tomorrow));
    const overlapRead = db.wheres.find(
      ({ table, where }) =>
        table === schema.workoutSchedules &&
        dialect.sqlToQuery(where).sql.includes('training_program_id'),
    );
    expect(dialect.sqlToQuery(overlapRead!.where)).toMatchObject({
      sql: '("workout_schedules"."user_id" = $1 and "workout_schedules"."training_program_id" = $2)',
      params: ['user-1', program.id],
    });
  });
});

describe('ScheduledWorkoutsService.updateSchedule', () => {
  // findSchedule reads the first row; the rest are its program's other schedules.
  const withSchedule = (
    startDate: string,
    endDate: string | null = null,
    others: { id: string; startDate: string; endDate: string | null }[] = [],
  ) =>
    fakeDb({
      rows: new Map([
        [
          schema.workoutSchedules,
          [
            {
              id: 'schedule-1',
              trainingProgramId: program.id,
              weekdays: [1, 3],
              startDate,
              endDate,
            },
            ...others,
          ],
        ],
      ]),
    });

  it('splits a started schedule on new weekdays: the old row ends yesterday, the new one starts today', async () => {
    const db = withSchedule(lastMonth, nextMonth);
    await buildService(db).updateSchedule('user-1', 'schedule-1', {
      weekdays: [5, 2],
      endDate: nextMonth,
    });
    expect(db.transaction).toHaveBeenCalled();
    expect(db.writes).toEqual([
      {
        op: 'update',
        table: schema.workoutSchedules,
        values: { endDate: yesterday },
      },
      {
        op: 'insert',
        table: schema.workoutSchedules,
        values: {
          userId: 'user-1',
          trainingProgramId: program.id,
          weekdays: [2, 5],
          startDate: today,
          endDate: nextMonth,
        },
      },
    ]);
  });

  it('changes the weekdays of a schedule that has not started in place', async () => {
    const db = withSchedule(today);
    await buildService(db).updateSchedule('user-1', 'schedule-1', {
      weekdays: [2],
      endDate: null,
    });
    expect(db.writes).toEqual([
      {
        op: 'update',
        table: schema.workoutSchedules,
        values: { weekdays: [2], endDate: null },
      },
    ]);
  });

  it('changes only the end date of a started schedule in place', async () => {
    const db = withSchedule(lastMonth);
    await buildService(db).updateSchedule('user-1', 'schedule-1', {
      weekdays: [3, 1],
      endDate: today,
    });
    expect(db.writes).toEqual([
      {
        op: 'update',
        table: schema.workoutSchedules,
        values: { weekdays: [1, 3], endDate: today },
      },
    ]);
  });

  it('rejects an end date in the past', async () => {
    const db = withSchedule(lastMonth);
    await expect(
      buildService(db).updateSchedule('user-1', 'schedule-1', {
        weekdays: [1, 3],
        endDate: yesterday,
      }),
    ).rejects.toThrow('A Workout Schedule cannot end in the past');
    expect(db.writes).toEqual([]);
  });

  it('rejects an end date before a future start date', async () => {
    const db = withSchedule(nextMonth);
    await expect(
      buildService(db).updateSchedule('user-1', 'schedule-1', {
        weekdays: [1, 3],
        endDate: tomorrow,
      }),
    ).rejects.toThrow('A Workout Schedule cannot end before it starts');
    expect(db.writes).toEqual([]);
  });

  it('rejects changing a schedule that has already ended', async () => {
    const db = withSchedule(lastMonth, yesterday);
    await expect(
      buildService(db).updateSchedule('user-1', 'schedule-1', {
        weekdays: [2],
        endDate: null,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(db.writes).toEqual([]);
  });

  it('splits a started schedule on new weekdays even when the next schedule of the program follows it', async () => {
    const db = withSchedule(lastMonth, nextMonth, [
      { id: 'next-block', startDate: shift(31), endDate: null },
    ]);
    await buildService(db).updateSchedule('user-1', 'schedule-1', {
      weekdays: [2],
      endDate: nextMonth,
    });
    expect(db.writes.map(({ op }) => op)).toEqual(['update', 'insert']);
  });

  it('rejects extending the end date into the next schedule of the program', async () => {
    const db = withSchedule(lastMonth, nextMonth, [
      { id: 'next-block', startDate: shift(31), endDate: null },
    ]);
    await expect(
      buildService(db).updateSchedule('user-1', 'schedule-1', {
        weekdays: [1, 3],
        endDate: shift(45),
      }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
    expect(db.writes).toEqual([]);
  });

  it("looks the schedule up among the caller's own, and rejects a missing one as not found", async () => {
    const db = fakeDb({});
    await expect(
      buildService(db).updateSchedule('user-1', 'schedule-1', {
        weekdays: [2],
        endDate: null,
      }),
    ).rejects.toThrow(NotFoundException);
    expect(userIdFilter(db, schema.workoutSchedules)).toEqual(['user-1']);
    expect(db.writes).toEqual([]);
  });
});

describe('ScheduledWorkoutsService.removeSchedule', () => {
  const withSchedule = (startDate: string, endDate: string | null = null) =>
    fakeDb({
      rows: new Map([
        [
          schema.workoutSchedules,
          [
            {
              trainingProgramId: program.id,
              weekdays: [1],
              startDate,
              endDate,
            },
          ],
        ],
      ]),
    });

  it('ends a started schedule yesterday, keeping its past', async () => {
    const db = withSchedule(lastMonth);
    await buildService(db).removeSchedule('user-1', 'schedule-1');
    expect(db.writes).toEqual([
      {
        op: 'update',
        table: schema.workoutSchedules,
        values: { endDate: yesterday },
      },
    ]);
  });

  it('deletes a schedule that starts today or later', async () => {
    const db = withSchedule(today);
    await buildService(db).removeSchedule('user-1', 'schedule-1');
    expect(db.writes).toEqual([
      { op: 'delete', table: schema.workoutSchedules },
    ]);
  });

  it('leaves a schedule that has already ended as it is', async () => {
    const db = withSchedule(lastMonth, shift(-10));
    await buildService(db).removeSchedule('user-1', 'schedule-1');
    expect(db.writes).toEqual([]);
  });

  it("looks the schedule up among the caller's own, and rejects a missing one as not found", async () => {
    const db = fakeDb({});
    await expect(
      buildService(db).removeSchedule('user-1', 'schedule-1'),
    ).rejects.toThrow(NotFoundException);
    expect(userIdFilter(db, schema.workoutSchedules)).toEqual(['user-1']);
    expect(db.writes).toEqual([]);
  });
});

describe('ScheduledWorkoutsService.skip', () => {
  const withOneOff = (date: string, upcomingSkips = 0) =>
    fakeDb({
      rows: new Map<unknown, unknown[]>([
        [
          schema.oneOffScheduledWorkouts,
          [
            {
              id: 'one-off-1',
              trainingProgramId: program.id,
              title: program.title,
              date,
            },
          ],
        ],
        [schema.scheduledWorkoutSkips, [{ upcoming: upcomingSkips }]],
      ]),
    });
  const skipWrite = (date: string, reason: string | null) => ({
    op: 'insert',
    table: schema.scheduledWorkoutSkips,
    values: { userId: 'user-1', trainingProgramId: program.id, date, reason },
    onConflictSet: { reason },
  });

  it('skips a planned Scheduled Workout, and setting it again replaces the reason, a blank one with none', async () => {
    const db = withOneOff(tomorrow);
    const service = buildService(db);
    await service.skip('user-1', tomorrow, program.id, ' Travelling ');
    await service.skip('user-1', tomorrow, program.id, '   ');
    expect(db.writes).toEqual([
      skipWrite(tomorrow, 'Travelling'),
      skipWrite(tomorrow, null),
    ]);
  });

  it('skips a missed Scheduled Workout afterwards', async () => {
    const db = withOneOff(lastMonth);
    await buildService(db).skip('user-1', lastMonth, program.id, 'Ill');
    expect(db.writes).toEqual([skipWrite(lastMonth, 'Ill')]);
  });

  it('rejects a date with no Scheduled Workout', async () => {
    const db = withOneOff(tomorrow);
    await expect(
      buildService(db).skip('user-1', nextMonth, program.id, null),
    ).rejects.toThrow(NotFoundException);
    expect(db.writes).toEqual([]);
  });

  it("finds the Scheduled Workout and counts upcoming skips only among the caller's own", async () => {
    const db = withOneOff(tomorrow);
    await buildService(db).skip('user-1', tomorrow, program.id, null);
    expect(userIdFilter(db, schema.oneOffScheduledWorkouts)).toEqual([
      'user-1',
    ]);
    expect(userIdFilter(db, schema.workoutSchedules)).toEqual(['user-1']);
    expect(userIdFilter(db, schema.scheduledWorkoutSkips)).toEqual([
      'user-1',
      'user-1',
    ]);
  });

  it('rejects skipping past the per-user limit of upcoming skips', async () => {
    const db = withOneOff(tomorrow, 100);
    await expect(
      buildService(db).skip('user-1', tomorrow, program.id, null),
    ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    expect(db.writes).toEqual([]);
  });

  it('rejects a reason over 100 characters at the request boundary', async () => {
    const pipe = new ValidationPipe({ whitelist: true, transform: true });
    const metadata = {
      type: 'body' as const,
      metatype: SkipScheduledWorkoutDto,
    };
    await expect(
      pipe.transform({ reason: 'x'.repeat(100) }, metadata),
    ).resolves.toEqual({ reason: 'x'.repeat(100) });
    await expect(
      pipe.transform({ reason: 'x'.repeat(101) }, metadata),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('ScheduledWorkoutsService.unskip', () => {
  it("removes the caller's own skip", async () => {
    const db = fakeDb({});
    await buildService(db).unskip('user-1', tomorrow, program.id);
    expect(db.writes).toEqual([
      { op: 'delete', table: schema.scheduledWorkoutSkips },
    ]);
    expect(userIdFilter(db, schema.scheduledWorkoutSkips)).toEqual(['user-1']);
  });
});
