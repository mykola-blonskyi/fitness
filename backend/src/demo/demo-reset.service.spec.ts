import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import * as schema from '../db/schema';
import { resolveScheduledWorkouts } from '../scheduled-workouts/scheduled-workout-states';
import { resetDemoData } from '../scripts/demo-seed';
import { msUntilNextReset } from './demo-reset.service';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe('msUntilNextReset', () => {
  it('waits for 03:00 UTC later the same day', () => {
    expect(msUntilNextReset(new Date('2026-11-19T01:00:00Z'))).toBe(2 * HOUR);
  });

  it('rolls over to the next day once 03:00 UTC has passed', () => {
    expect(msUntilNextReset(new Date('2026-11-19T03:00:00Z'))).toBe(24 * HOUR);
    expect(msUntilNextReset(new Date('2026-11-19T23:00:00Z'))).toBe(4 * HOUR);
  });
});

type Row = Record<string, unknown>;

function fakeDb() {
  const inserted = new Map<PgTable, Row[]>();
  const deleted: PgTable[] = [];
  let nextId = 0;
  const tx = {
    delete: (table: PgTable) => {
      deleted.push(table);
      return { where: () => Promise.resolve() };
    },
    insert: (table: PgTable) => ({
      values: (values: Row | Row[]) => {
        const rows = [values]
          .flat()
          .map((v) => ({ id: `id-${nextId++}`, ...v }));
        inserted.set(table, [...(inserted.get(table) ?? []), ...rows]);
        return Object.assign(Promise.resolve(), {
          returning: () => Promise.resolve(rows),
          onConflictDoUpdate: () => Promise.resolve(),
        });
      },
    }),
    select: () => ({
      from: (table: PgTable) => ({
        where: () =>
          Promise.resolve(
            table === schema.exercises
              ? ['615', '73', '1698', '566', '984'].map((sourceId) => ({
                  id: `exercise-${sourceId}`,
                  sourceId,
                }))
              : [],
          ),
      }),
    }),
  };
  const db = { transaction: (run: (t: typeof tx) => unknown) => run(tx) };
  return { db, inserted, deleted };
}

async function seed(now: Date) {
  const fake = fakeDb();
  await resetDemoData(fake.db as never, now);
  const rows = <T>(table: PgTable) => (fake.inserted.get(table) ?? []) as T[];
  return { ...fake, rows };
}

describe('resetDemoData', () => {
  it('clears every row it seeds, the calendar tables included', async () => {
    const { inserted, deleted } = await seed(new Date('2026-12-13T03:00:00Z'));
    const cleared = (table: PgTable): boolean =>
      deleted.includes(table) ||
      getTableConfig(table).foreignKeys.some(
        (fk) =>
          fk.onDelete === 'cascade' && cleared(fk.reference().foreignTable),
      );

    const seeded = [...inserted.keys()].filter((t) => t !== schema.users);
    expect(seeded).toEqual(
      expect.arrayContaining([
        schema.oneOffScheduledWorkouts,
        schema.workoutSchedules,
        schema.scheduledWorkoutSkips,
      ]),
    );
    expect(
      seeded.filter((t) => !cleared(t)).map((t) => getTableConfig(t).name),
    ).toEqual([]);
  });

  // 2026-12-14 is a Monday.
  it.each(['14', '15', '16', '17', '18', '19', '20'])(
    'seeds the same calendar whichever weekday it runs on (2026-12-%s)',
    async (day) => {
      const now = new Date(`2026-12-${day}T03:00:00Z`);
      const { rows } = await seed(now);
      const iso = (offset: number) =>
        new Date(now.getTime() + offset * DAY).toISOString().slice(0, 10);
      const offsets = Array.from({ length: 29 }, (_, i) => i - 21);
      const titles = new Map(
        rows<{ id: string; title: string }>(schema.trainingPrograms).map(
          (p) => [p.id, p.title],
        ),
      );
      const logDates = new Map(
        rows<{ id: string; date: string }>(schema.dailyLogs).map((d) => [
          d.id,
          d.date,
        ]),
      );

      const days = resolveScheduledWorkouts({
        dates: offsets.map(iso),
        today: iso(0),
        oneOffs: rows<{ id: string; trainingProgramId: string; date: string }>(
          schema.oneOffScheduledWorkouts,
        ).map((o) => ({ ...o, title: titles.get(o.trainingProgramId)! })),
        schedules: rows<{
          id: string;
          trainingProgramId: string;
          weekdays: number[];
          startDate: string;
          endDate?: string;
        }>(schema.workoutSchedules).map((s) => ({
          ...s,
          endDate: s.endDate ?? null,
          title: titles.get(s.trainingProgramId)!,
        })),
        skips: rows(schema.scheduledWorkoutSkips),
        workoutLogs: rows<{ dailyLogId: string; trainingProgramId: string }>(
          schema.workoutLogs,
        ).map((log) => ({
          trainingProgramId: log.trainingProgramId,
          date: logDates.get(log.dailyLogId)!,
        })),
      });

      const picture = offsets.flatMap((offset) =>
        days[iso(offset)].map(
          (w) =>
            `${offset} ${w.title} ${w.state}` +
            (w.skipReason ? ` "${w.skipReason}"` : '') +
            (w.oneOffId ? ' one-off' : ''),
        ),
      );
      expect(picture).toEqual([
        '-19 Full body completed',
        '-17 Full body completed',
        '-15 Full body missed',
        '-12 Full body skipped "Down with a cold"',
        '-10 Full body completed',
        '-8 Full body completed',
        '-5 Full body missed',
        '-3 Full body skipped',
        '-1 Full body completed',
        '0 Upper body planned',
        '2 Full body planned',
        '3 Upper body planned one-off',
        '4 Full body planned',
        '6 Full body planned',
        '7 Upper body planned',
      ]);
    },
  );
});
