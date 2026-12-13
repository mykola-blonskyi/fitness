import { resolveScheduledWorkouts } from './scheduled-workout-states';

const today = '2026-12-13';
const push = { trainingProgramId: 'push', title: 'Push day' };
const run = { trainingProgramId: 'run', title: 'Easy run' };

function oneOff(program: typeof push, date: string) {
  return { id: `${program.trainingProgramId}-${date}`, ...program, date };
}

function statesOn(
  date: string,
  oneOffs: ReturnType<typeof oneOff>[],
  workoutLogs: { trainingProgramId: string | null; date: string }[] = [],
) {
  return resolveScheduledWorkouts({
    dates: [date],
    today,
    oneOffs,
    workoutLogs,
  })[date].map(({ title, state }) => ({ title, state }));
}

describe('resolveScheduledWorkouts', () => {
  it('is planned on a future day with no Workout Log', () => {
    expect(statesOn('2026-12-20', [oneOff(push, '2026-12-20')])).toEqual([
      { title: 'Push day', state: 'planned' },
    ]);
  });

  it('is still planned today until a Workout Log exists', () => {
    expect(statesOn(today, [oneOff(push, today)])).toEqual([
      { title: 'Push day', state: 'planned' },
    ]);
  });

  it('is missed once its day has passed with no Workout Log', () => {
    expect(statesOn('2026-12-12', [oneOff(push, '2026-12-12')])).toEqual([
      { title: 'Push day', state: 'missed' },
    ]);
  });

  it('is completed by a Workout Log from the same program on that day, past or today', () => {
    expect(
      statesOn(
        '2026-12-10',
        [oneOff(push, '2026-12-10')],
        [{ trainingProgramId: 'push', date: '2026-12-10' }],
      ),
    ).toEqual([{ title: 'Push day', state: 'completed' }]);
    expect(
      statesOn(
        today,
        [oneOff(push, today)],
        [{ trainingProgramId: 'push', date: today }],
      ),
    ).toEqual([{ title: 'Push day', state: 'completed' }]);
  });

  it('is not completed by a Workout Log from another program or an ad hoc one', () => {
    expect(
      statesOn(
        '2026-12-10',
        [oneOff(push, '2026-12-10')],
        [
          { trainingProgramId: 'run', date: '2026-12-10' },
          { trainingProgramId: null, date: '2026-12-10' },
        ],
      ),
    ).toEqual([{ title: 'Push day', state: 'missed' }]);
  });

  it('is not completed by a Workout Log from the same program on another day', () => {
    expect(
      statesOn(
        '2026-12-10',
        [oneOff(push, '2026-12-10')],
        [{ trainingProgramId: 'push', date: '2026-12-11' }],
      ),
    ).toEqual([{ title: 'Push day', state: 'missed' }]);
  });

  it('gives two programs on one day their own states', () => {
    expect(
      statesOn(
        '2026-12-10',
        [oneOff(push, '2026-12-10'), oneOff(run, '2026-12-10')],
        [{ trainingProgramId: 'run', date: '2026-12-10' }],
      ),
    ).toEqual([
      { title: 'Push day', state: 'missed' },
      { title: 'Easy run', state: 'completed' },
    ]);
  });

  it('lists every date in the range, empty where nothing is scheduled', () => {
    const days = resolveScheduledWorkouts({
      dates: ['2026-12-12', today, '2026-12-14'],
      today,
      oneOffs: [oneOff(push, today)],
      workoutLogs: [],
    });
    expect(days).toEqual({
      '2026-12-12': [],
      [today]: [
        {
          trainingProgramId: 'push',
          title: 'Push day',
          state: 'planned',
          oneOffId: `push-${today}`,
        },
      ],
      '2026-12-14': [],
    });
  });
});
