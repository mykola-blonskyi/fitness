import { NotFoundException } from '@nestjs/common';
import * as schema from '../db/schema';
import { TrainingProgramsService } from './training-programs.service';

function buildDb(overrides: { program: unknown; inserted: unknown }) {
  const values = jest.fn().mockReturnValue({
    returning: jest.fn().mockResolvedValue([overrides.inserted]),
  });
  const insert = jest.fn().mockReturnValue({ values });

  return {
    query: {
      trainingPrograms: {
        findFirst: jest.fn().mockResolvedValue(overrides.program),
      },
    },
    insert,
    values,
  };
}

function buildExercises(exercise: unknown) {
  return {
    getById: exercise
      ? jest.fn().mockResolvedValue(exercise)
      : jest.fn().mockRejectedValue(new NotFoundException()),
  };
}

describe('TrainingProgramsService.addExercise', () => {
  const program = {
    id: 'program-1',
    userId: 'user-1',
    isArchived: false,
  };
  const exercise = {
    id: 'exercise-1',
    name: 'Squat',
    category: 'legs' as const,
    imageUrl: null,
  };
  const dto = { exerciseId: 'exercise-1', targetSets: 3, targetReps: 10 };

  it('assigns orderIndex inside the insert instead of reading existing rows first', async () => {
    const inserted = {
      id: 'program-exercise-1',
      exerciseId: 'exercise-1',
      orderIndex: 2,
      targetSets: 3,
      targetReps: 10,
      targetDurationSeconds: null,
    };
    const db = buildDb({ program, inserted });
    const service = new TrainingProgramsService(
      db as never,
      buildExercises(exercise) as never,
      {} as never,
    );

    const result = await service.addExercise('user-1', 'program-1', dto);

    const [insertedValues] = db.values.mock.calls[0] as [
      Record<string, unknown>,
    ];
    expect(insertedValues).toMatchObject({
      trainingProgramId: 'program-1',
      exerciseId: 'exercise-1',
      targetSets: 3,
      targetReps: 10,
    });
    expect(typeof insertedValues.orderIndex).not.toBe('number');
    expect(result.orderIndex).toBe(2);
  });

  it('throws NotFoundException when the exercise does not exist', async () => {
    const db = buildDb({ program, inserted: undefined });
    const service = new TrainingProgramsService(
      db as never,
      buildExercises(undefined) as never,
      {} as never,
    );

    await expect(
      service.addExercise('user-1', 'program-1', dto),
    ).rejects.toThrow(NotFoundException);
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe('TrainingProgramsService program lifecycle', () => {
  const program = {
    id: 'program-1',
    userId: 'user-1',
    title: 'Push day',
    isArchived: false,
  };

  function build() {
    const chain = (): unknown =>
      new Proxy(
        {},
        {
          get: (_, prop) =>
            prop === 'then'
              ? (resolve: (rows: unknown[]) => void) => resolve([])
              : () => chain(),
        },
      );
    const db = {
      query: {
        trainingPrograms: { findFirst: jest.fn().mockResolvedValue(program) },
      },
      select: jest.fn(() => chain()),
      insert: jest.fn(() => chain()),
      update: jest.fn(() => chain()),
      delete: jest.fn(() => chain()),
    };
    const tx = {
      update: jest.fn(() => chain()),
      delete: jest.fn(() => chain()),
    };
    const transaction = jest.fn((run: (t: typeof tx) => Promise<void>) =>
      run(tx),
    );
    const scheduledWorkouts = {
      stopPlanningProgram: jest.fn().mockResolvedValue(undefined),
      plannedProgramIds: jest.fn().mockResolvedValue(new Set()),
    };
    const service = new TrainingProgramsService(
      { ...db, transaction } as never,
      {} as never,
      scheduledWorkouts as never,
    );
    return {
      service,
      tx,
      transaction,
      stop: scheduledWorkouts.stopPlanningProgram,
    };
  }

  it.each(['deactivate', 'archive'] as const)(
    '%s stops the calendar planning the program in the same transaction',
    async (action) => {
      const { service, tx, stop } = build();
      await service[action]('user-1', 'program-1');
      expect(tx.delete).toHaveBeenCalledWith(schema.userActivePrograms);
      expect(stop).toHaveBeenCalledWith(tx, 'user-1', 'program-1');
    },
  );

  it('archive marks the program archived in that same transaction', async () => {
    const { service, tx } = build();
    await service.archive('user-1', 'program-1');
    expect(tx.update).toHaveBeenCalledWith(schema.trainingPrograms);
  });

  it.each(['activate', 'reactivate'] as const)(
    '%s restores no schedule',
    async (action) => {
      const { service, stop } = build();
      await service[action]('user-1', 'program-1');
      expect(stop).not.toHaveBeenCalled();
    },
  );
});
