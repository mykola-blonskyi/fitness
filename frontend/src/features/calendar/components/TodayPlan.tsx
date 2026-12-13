'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ScheduledWorkout } from '@shared/types/calendar';
import { useOnlineStatus } from '@shared/offline/useOnlineStatus';
import { CalendarIcon } from '@shared/ui/icons';
import { startScheduledWorkout } from '@features/calendar/start-scheduled-workout';

export function TodayPlan({
  scheduledWorkouts,
  today,
  locale,
  className,
}: {
  scheduledWorkouts: ScheduledWorkout[];
  today: string;
  locale: string;
  className: string;
}) {
  const t = useTranslations('Home.todayPlan');
  const isOnline = useOnlineStatus();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const planned = scheduledWorkouts.filter(
    (scheduled) => scheduled.state === 'planned',
  );
  if (planned.length === 0) return null;

  async function start(trainingProgramId: string) {
    setError(null);
    setPending(true);
    try {
      await startScheduledWorkout(locale, today, trainingProgramId);
    } catch {
      setError(t('failed'));
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="today-plan" className={`tile ${className}`}>
      <div className="flex items-center justify-between text-xs font-semibold text-muted">
        <h2 id="today-plan">{t('label')}</h2>
        <CalendarIcon className="size-[18px] text-accent-strong" />
      </div>
      <ul className="grid gap-x-8 gap-y-2 md:grid-cols-2 xl:grid-cols-3">
        {planned.map((scheduled) => (
          <li
            key={scheduled.trainingProgramId}
            className="flex items-center justify-between gap-3 border-t border-line-soft pt-2"
          >
            <span className="min-w-0 truncate font-display text-lg font-extrabold">
              {scheduled.title}
            </span>
            <button
              type="button"
              disabled={pending || !isOnline}
              onClick={() => void start(scheduled.trainingProgramId)}
              aria-label={t('startLabel', { title: scheduled.title })}
              className="btn-primary shrink-0"
            >
              {t('start')}
            </button>
          </li>
        ))}
      </ul>
      {!isOnline && (
        <p role="status" className="text-xs text-warn">
          {t('offline')}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-warn">
          {error}
        </p>
      )}
    </section>
  );
}
