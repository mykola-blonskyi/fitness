'use client';

import { useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { CalendarDay, ScheduledWorkout } from '@shared/types/calendar';
import { useOnlineStatus } from '@shared/offline/useOnlineStatus';
import { startWorkoutLog } from '@features/workout-logs/actions';
import {
  removeScheduledWorkout,
  scheduleWorkout,
} from '@features/calendar/actions';
import { CalendarMark } from '@features/calendar/components/CalendarMark';

export interface ActiveProgram {
  id: string;
  title: string;
}

export function DayPlan({
  day,
  today,
  locale,
  activePrograms,
}: {
  day: CalendarDay;
  today: string;
  locale: string;
  activePrograms: ActiveProgram[];
}) {
  const t = useTranslations('Calendar.plan');
  const isOnline = useOnlineStatus();
  const selectId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPast = day.date < today;
  const disabled = pending || !isOnline;
  const unscheduled = activePrograms.filter(
    (program) =>
      !day.scheduledWorkouts.some(
        (scheduled) => scheduled.trainingProgramId === program.id,
      ),
  );

  async function run(action: () => Promise<void>) {
    setError(null);
    setPending(true);
    try {
      await action();
    } catch {
      setError(t('failed'));
    } finally {
      setPending(false);
    }
  }

  // A successful start redirects to the new Workout Log; only a failure
  // returns.
  function start(scheduled: ScheduledWorkout) {
    void run(async () => {
      const result = await startWorkoutLog(locale, day.date, {
        trainingProgramId: scheduled.trainingProgramId,
      });
      if (result) throw new Error(result.error);
    });
  }

  function onSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const programId = String(
      new FormData(event.currentTarget).get('trainingProgramId'),
    );
    void run(() => scheduleWorkout(day.date, programId));
  }

  return (
    <>
      {day.scheduledWorkouts.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="kicker px-3">{t('heading')}</h3>
          <ul>
            {day.scheduledWorkouts.map((scheduled) => (
              <li
                key={scheduled.oneOffId}
                className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1"
              >
                <CalendarMark kind={scheduled.state} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {scheduled.title}
                  </span>
                  <span className="block text-xs text-muted">
                    {t(`states.${scheduled.state}`)}
                  </span>
                </span>
                {scheduled.state === 'planned' && day.date === today && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => start(scheduled)}
                    className="btn-primary btn-sm"
                  >
                    {t('start')}
                  </button>
                )}
                {scheduled.state === 'planned' && !isPast && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      void run(() => removeScheduledWorkout(scheduled.oneOffId))
                    }
                    aria-label={t('removeLabel', { title: scheduled.title })}
                    className="btn-ghost btn-sm"
                  >
                    {t('remove')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!isPast && (
        <section className="flex flex-col gap-2 border-t border-line-soft px-3 pt-3">
          {unscheduled.length > 0 ? (
            <form onSubmit={onSchedule} className="flex flex-col gap-1">
              <label htmlFor={selectId} className="label">
                {t('scheduleLabel')}
              </label>
              <div className="flex gap-2">
                <select
                  id={selectId}
                  name="trainingProgramId"
                  disabled={disabled}
                  className="input min-w-0 flex-1"
                >
                  {unscheduled.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.title}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={disabled}
                  className="btn-primary"
                >
                  {t('schedule')}
                </button>
              </div>
            </form>
          ) : (
            <p className="text-sm text-muted">
              {activePrograms.length === 0
                ? t('noActivePrograms')
                : t('allScheduled')}
            </p>
          )}
          <Link
            href={`/${locale}/training`}
            className="self-start text-sm font-semibold underline underline-offset-2"
          >
            {t('newProgram')}
          </Link>
          {!isOnline && (
            <p role="status" className="text-xs text-warn">
              {t('offline')}
            </p>
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="px-3 text-xs text-warn">
          {error}
        </p>
      )}
    </>
  );
}
