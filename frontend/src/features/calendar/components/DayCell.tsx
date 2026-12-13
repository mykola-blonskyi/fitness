import { useFormatter, useTranslations } from 'next-intl';
import type { CalendarDay } from '@shared/types/calendar';
import { CalendarMark } from '@features/calendar/components/CalendarMark';

export function DayCell({
  day,
  isToday,
  isOutside,
  expanded,
  onOpen,
}: {
  day: CalendarDay;
  isToday: boolean;
  isOutside: boolean;
  expanded: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations('Calendar.summary');
  const format = useFormatter();
  const date = new Date(day.date + 'T00:00:00Z');

  const parts = [
    ...day.scheduledWorkouts.map((scheduled) =>
      t('scheduledWorkout', {
        title: scheduled.title,
        state: scheduled.state,
      }),
    ),
    day.workoutLogs.length > 0 &&
      t('workouts', { count: day.workoutLogs.length }),
    day.hasWeighIn && t('weighIn'),
    day.photoSessions.length > 0 &&
      t('photoSessions', { count: day.photoSessions.length }),
  ].filter((part): part is string => part !== false);
  const label = t('day', {
    date: format.dateTime(date, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }),
    summary: parts.length > 0 ? format.list(parts) : t('empty'),
  });

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      aria-current={isToday ? 'date' : undefined}
      className={`flex min-w-0 flex-col items-start gap-1 rounded-ctl border p-1 text-left transition-colors hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:p-1.5 ${
        expanded ? 'min-h-32 md:min-h-44' : 'min-h-14 md:min-h-24'
      } ${
        isOutside
          ? 'border-transparent text-muted'
          : 'border-line-soft bg-surface'
      }`}
    >
      <span
        className={`flex size-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
          isToday ? 'bg-inv text-inv-ink' : ''
        }`}
      >
        {format.dateTime(date, { day: 'numeric' })}
      </span>
      <span className="flex flex-wrap items-center gap-0.5 md:gap-1">
        {day.scheduledWorkouts.map((scheduled) => (
          <CalendarMark
            key={scheduled.trainingProgramId}
            kind={scheduled.state}
          />
        ))}
        {day.workoutLogs.length > 0 && (
          <span className="flex items-center gap-0.5">
            <CalendarMark kind="workout" />
            {day.workoutLogs.length > 1 && (
              <span className="text-[11px] font-semibold tabular-nums">
                {day.workoutLogs.length}
              </span>
            )}
          </span>
        )}
        {day.hasWeighIn && <CalendarMark kind="weighIn" />}
        {day.photoSessions.length > 0 && <CalendarMark kind="photoSession" />}
      </span>
      {expanded && (
        <span className="hidden w-full flex-col gap-0.5 md:flex">
          {day.scheduledWorkouts
            .filter((scheduled) => scheduled.state !== 'completed')
            .map((scheduled) => (
              <span
                key={scheduled.trainingProgramId}
                className="truncate text-xs text-muted"
              >
                {scheduled.title}
              </span>
            ))}
          {day.workoutLogs.map((log) => (
            <span key={log.id} className="truncate text-xs">
              {log.title}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}
