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
    schedules: [],
    skips: [],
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
      schedules: [],
      skips: [],
      workoutLogs: [],
    });
    expect(days).toEqual({
      '2026-12-12': [],
      [today]: [
        {
          trainingProgramId: 'push',
          title: 'Push day',
          state: 'planned',
          skipReason: null,
          oneOffId: `push-${today}`,
          schedule: null,
        },
      ],
      '2026-12-14': [],
    });
  });
});

describe('resolveScheduledWorkouts with Workout Schedules', () => {
  // 2026-12-28 is a Monday.
  const monWed = {
    id: 'mon-wed',
    ...push,
    weekdays: [1, 3],
    startDate: '2026-12-28',
    endDate: null as string | null,
  };

  function scheduledDates(
    dates: string[],
    schedules: (typeof monWed)[],
    oneOffs: ReturnType<typeof oneOff>[] = [],
  ) {
    const days = resolveScheduledWorkouts({
      dates,
      today,
      oneOffs,
      schedules,
      skips: [],
      workoutLogs: [],
    });
    return dates.filter((date) => days[date].length > 0);
  }

  const lastWeekOfDecember = [
    '2026-12-27',
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
    '2027-01-04',
    '2027-01-05',
    '2027-01-06',
  ];

  it('falls on each of its weekdays, across a month and year boundary', () => {
    expect(scheduledDates(lastWeekOfDecember, [monWed])).toEqual([
      '2026-12-28',
      '2026-12-30',
      '2027-01-04',
      '2027-01-06',
    ]);
  });

  it('includes both its start and its end date', () => {
    expect(
      scheduledDates(lastWeekOfDecember, [
        { ...monWed, startDate: '2026-12-30', endDate: '2027-01-04' },
      ]),
    ).toEqual(['2026-12-30', '2027-01-04']);
  });

  it('stops after a mid-range end date and keeps its states before it', () => {
    const days = resolveScheduledWorkouts({
      dates: ['2026-12-07', '2026-12-09', '2026-12-14', '2026-12-16'],
      today,
      oneOffs: [],
      schedules: [
        { ...monWed, startDate: '2026-11-30', endDate: '2026-12-12' },
      ],
      skips: [],
      workoutLogs: [{ trainingProgramId: 'push', date: '2026-12-07' }],
    });
    expect(
      Object.values(days).map((day) => day.map(({ state }) => state)),
    ).toEqual([['completed'], ['missed'], [], []]);
  });

  it('produces nothing before it starts', () => {
    expect(
      scheduledDates(
        ['2026-12-14', '2026-12-16', '2026-12-21', '2026-12-23'],
        [monWed],
      ),
    ).toEqual([]);
  });

  it('collapses with a one-off of the same program on the same day into one Scheduled Workout', () => {
    const days = resolveScheduledWorkouts({
      dates: ['2026-12-28'],
      today,
      oneOffs: [oneOff(push, '2026-12-28')],
      schedules: [monWed],
      skips: [],
      workoutLogs: [],
    });
    expect(days['2026-12-28']).toEqual([
      {
        trainingProgramId: 'push',
        title: 'Push day',
        state: 'planned',
        skipReason: null,
        oneOffId: 'push-2026-12-28',
        schedule: {
          id: 'mon-wed',
          weekdays: [1, 3],
          startDate: '2026-12-28',
          endDate: null,
        },
      },
    ]);
  });

  it('gives two schedules of different programs on one day their own Scheduled Workouts', () => {
    const days = resolveScheduledWorkouts({
      dates: ['2026-12-28'],
      today,
      oneOffs: [],
      schedules: [monWed, { ...monWed, id: 'run-mon', ...run, weekdays: [1] }],
      skips: [],
      workoutLogs: [{ trainingProgramId: 'run', date: '2026-12-28' }],
    });
    expect(
      days['2026-12-28'].map(({ title, state, oneOffId, schedule }) => ({
        title,
        state,
        oneOffId,
        scheduleId: schedule?.id,
      })),
    ).toEqual([
      {
        title: 'Push day',
        state: 'planned',
        oneOffId: null,
        scheduleId: 'mon-wed',
      },
      {
        title: 'Easy run',
        state: 'completed',
        oneOffId: null,
        scheduleId: 'run-mon',
      },
    ]);
  });
});

describe('resolveScheduledWorkouts with skips', () => {
  const skip = (date: string, reason: string | null = null) => ({
    trainingProgramId: 'push',
    date,
    reason,
  });

  function skipStatesOn(
    date: string,
    skips: ReturnType<typeof skip>[],
    workoutLogs: { trainingProgramId: string; date: string }[] = [],
  ) {
    return resolveScheduledWorkouts({
      dates: [date],
      today,
      oneOffs: [oneOff(push, date)],
      schedules: [],
      skips,
      workoutLogs,
    })[date].map(({ state, skipReason }) => ({ state, skipReason }));
  }

  it('is skipped on a future day, carrying its reason', () => {
    expect(
      skipStatesOn('2026-12-20', [skip('2026-12-20', 'Travelling')]),
    ).toEqual([{ state: 'skipped', skipReason: 'Travelling' }]);
  });

  it('is skipped instead of missed on a past day, with no reason when none was given', () => {
    expect(skipStatesOn('2026-12-12', [skip('2026-12-12')])).toEqual([
      { state: 'skipped', skipReason: null },
    ]);
  });

  it('is completed when a Workout Log from the same program exists, even with a skip', () => {
    expect(
      skipStatesOn(
        today,
        [skip(today, 'Ill')],
        [{ trainingProgramId: 'push', date: today }],
      ),
    ).toEqual([{ state: 'completed', skipReason: null }]);
  });

  it('is not skipped by a skip of another day', () => {
    expect(skipStatesOn('2026-12-12', [skip('2026-12-11')])).toEqual([
      { state: 'missed', skipReason: null },
    ]);
  });

  it('applies to an occurrence of a Workout Schedule', () => {
    // 2026-12-14 is a Monday.
    const days = resolveScheduledWorkouts({
      dates: ['2026-12-14', '2026-12-21'],
      today,
      oneOffs: [],
      schedules: [
        {
          id: 'mondays',
          ...push,
          weekdays: [1],
          startDate: today,
          endDate: null,
        },
      ],
      skips: [skip('2026-12-21', 'Holiday')],
      workoutLogs: [],
    });
    expect(
      Object.values(days).map((day) =>
        day.map(({ state, skipReason }) => ({ state, skipReason })),
      ),
    ).toEqual([
      [{ state: 'planned', skipReason: null }],
      [{ state: 'skipped', skipReason: 'Holiday' }],
    ]);
  });

  it('produces nothing for a skip on a day with no Scheduled Workout', () => {
    const days = resolveScheduledWorkouts({
      dates: ['2026-12-20'],
      today,
      oneOffs: [],
      schedules: [],
      skips: [skip('2026-12-20', 'Ill')],
      workoutLogs: [],
    });
    expect(days).toEqual({ '2026-12-20': [] });
  });
});
