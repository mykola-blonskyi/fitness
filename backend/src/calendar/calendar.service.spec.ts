import { CalendarService } from './calendar.service';

function buildService() {
  const dailyLogs = {
    findWeighInDates: jest.fn().mockResolvedValue(['2026-12-02']),
  };
  const workoutLogs = {
    listInRange: jest.fn().mockResolvedValue([
      { id: 'log-1', title: 'Push day', date: '2026-12-01' },
      { id: 'log-2', title: 'Easy run', date: '2026-12-01' },
    ]),
  };
  const photoSessions = {
    listInRange: jest
      .fn()
      .mockResolvedValue([{ id: 'session-1', date: '2026-12-02' }]),
  };
  const service = new CalendarService(
    dailyLogs as never,
    workoutLogs as never,
    photoSessions as never,
  );
  return { service, dailyLogs, workoutLogs, photoSessions };
}

describe('CalendarService.getDays', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03'];

  it('returns one day per requested date with its marks', async () => {
    const { service } = buildService();

    expect(await service.getDays('user-1', dates)).toEqual([
      {
        date: '2026-12-01',
        hasWeighIn: false,
        photoSessions: [],
        workoutLogs: [
          { id: 'log-1', title: 'Push day' },
          { id: 'log-2', title: 'Easy run' },
        ],
      },
      {
        date: '2026-12-02',
        hasWeighIn: true,
        photoSessions: [{ id: 'session-1' }],
        workoutLogs: [],
      },
      {
        date: '2026-12-03',
        hasWeighIn: false,
        photoSessions: [],
        workoutLogs: [],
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
});
