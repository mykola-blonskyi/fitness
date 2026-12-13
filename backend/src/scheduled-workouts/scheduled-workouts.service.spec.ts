import {
  BadRequestException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import * as schema from '../db/schema';
import { todayIso } from '../shared/date';
import { TrainingProgramsService } from '../training-programs/training-programs.service';
import { ScheduledWorkoutsService } from './scheduled-workouts.service';

const DAY_MS = 86_400_000;
const today = todayIso();
const shift = (days: number) =>
  new Date(Date.parse(today) + days * DAY_MS).toISOString().slice(0, 10);
const yesterday = shift(-1);
const tomorrow = shift(1);

const program = {
  id: 'program-1',
  userId: 'user-1',
  title: 'Push day',
  isArchived: false,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// Every query builder chain resolves to the rows given for the table its
// .from() names, so the real TrainingProgramsService rule runs unmocked.
function fakeDb({
  ownedProgram,
  rows = new Map(),
}: {
  ownedProgram?: typeof program;
  rows?: Map<unknown, unknown[]>;
}) {
  const chainFor = (table?: unknown): unknown =>
    new Proxy(
      {},
      {
        get: (_, prop) => {
          if (prop === 'then') {
            const result = Promise.resolve(rows.get(table) ?? []);
            return (...args: Parameters<typeof result.then>) =>
              result.then(...args);
          }
          if (prop === 'from') return (from: unknown) => chainFor(from);
          return () => chainFor(table);
        },
      },
    );
  return {
    select: jest.fn(() => chainFor()),
    insert: jest.fn(() => chainFor()),
    delete: jest.fn(() => chainFor()),
    query: {
      trainingPrograms: {
        findFirst: jest.fn().mockResolvedValue(ownedProgram),
      },
    },
  };
}

function buildService(db: ReturnType<typeof fakeDb>) {
  const programs = new TrainingProgramsService(db as never, {} as never);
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

  it("rejects another user's program as not found", async () => {
    const db = fakeDb({ rows: active });
    await expect(
      buildService(db).create('user-1', tomorrow, program.id),
    ).rejects.toThrow(NotFoundException);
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

  it("rejects removing another user's one-off as not found", async () => {
    const db = fakeDb({});
    await expect(
      buildService(db).remove('user-1', 'one-off-1'),
    ).rejects.toThrow(NotFoundException);
    expect(db.delete).not.toHaveBeenCalled();
  });
});
