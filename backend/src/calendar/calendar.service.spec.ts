import { CalendarService } from './calendar.service';

function buildService() {
  const dailyLogs = {
    findWeighInDates: jest.fn().mockResolvedValue(['2026-12-02']),
  };
  const workoutLogs = {
    listInRange: jest.fn().mockResolvedValue([
      {
        id: 'log-1',
        title: 'Push day',
        trainingProgramId: 'push',
        date: '2026-12-01',
      },
      {
        id: 'log-2',
        title: 'Easy run',
        trainingProgramId: null,
        date: '2026-12-01',
      },
    ]),
  };
  const photoSessions = {
    listInRange: jest
      .fn()
      .mockResolvedValue([{ id: 'session-1', date: '2026-12-02' }]),
  };
  const planned = {
    trainingProgramId: 'push',
    title: 'Push day',
    state: 'planned',
    oneOffId: 'one-off-1',
  };
  const scheduledWorkouts = {
    forDays: jest.fn().mockResolvedValue({
      '2026-12-01': [],
      '2026-12-02': [],
      '2026-12-03': [planned],
    }),
  };
  const service = new CalendarService(
    dailyLogs as never,
    workoutLogs as never,
    photoSessions as never,
    scheduledWorkouts as never,
  );
  return {
    service,
    dailyLogs,
    workoutLogs,
    photoSessions,
    scheduledWorkouts,
    planned,
  };
}

describe('CalendarService.getDays', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03'];

  it('returns one day per requested date with its marks', async () => {
    const { service, planned } = buildService();

    expect(await service.getDays('user-1', dates)).toEqual([
      {
        date: '2026-12-01',
        hasWeighIn: false,
        photoSessions: [],
        workoutLogs: [
          { id: 'log-1', title: 'Push day' },
          { id: 'log-2', title: 'Easy run' },
        ],
        scheduledWorkouts: [],
      },
      {
        date: '2026-12-02',
        hasWeighIn: true,
        photoSessions: [{ id: 'session-1' }],
        workoutLogs: [],
        scheduledWorkouts: [],
      },
      {
        date: '2026-12-03',
        hasWeighIn: false,
        photoSessions: [],
        workoutLogs: [],
        scheduledWorkouts: [planned],
      },
    ]);
  });

  it("reads only the caller's data, over the requested range", async () => {
    const { service, dailyLogs, workoutLogs, photoSessions } = buildService();

    await service.getDays('user-1', dates);

    for (const read of [
      dailyLogs.findWeighInDates,
      workoutLogs.listInRange,
      photoSessions.listInRange,
    ]) {
      expect(read).toHaveBeenCalledWith('user-1', '2026-12-01', '2026-12-03');
    }
  });

  it('derives Scheduled Workout states from the same Workout Logs it lists', async () => {
    const { service, workoutLogs, scheduledWorkouts } = buildService();
    await service.getDays('user-1', dates);
    expect(scheduledWorkouts.forDays).toHaveBeenCalledWith(
      'user-1',
      dates,
      await workoutLogs.listInRange.mock.results[0].value,
    );
  });
});
