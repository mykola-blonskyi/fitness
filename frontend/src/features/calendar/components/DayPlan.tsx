'use client';

import { useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type {
  CalendarDay,
  ScheduledWorkout,
  WorkoutSchedule,
} from '@shared/types/calendar';
import { useOnlineStatus } from '@shared/offline/useOnlineStatus';
import {
  createWorkoutSchedule,
  deleteWorkoutSchedule,
  removeScheduledWorkout,
  scheduleWorkout,
  skipScheduledWorkout,
  startScheduledWorkout,
  unskipScheduledWorkout,
  updateWorkoutSchedule,
} from '@features/calendar/actions';
import { isoWeekday } from '@features/calendar/calendar-grid';
import { CalendarMark } from '@features/calendar/components/CalendarMark';
import {
  WorkoutScheduleFields,
  readScheduleFields,
  useWeekdayNames,
} from '@features/calendar/components/WorkoutScheduleFields';

export interface ActiveProgram {
  id: string;
  title: string;
}

export function DayPlan({
  day,
  today,
  firstDay,
  locale,
  activePrograms,
}: {
  day: CalendarDay;
  today: string;
  firstDay: number;
  locale: string;
  activePrograms: ActiveProgram[];
}) {
  const t = useTranslations('Calendar.plan');
  const format = useFormatter();
  const weekdayNames = useWeekdayNames(firstDay);
  const isOnline = useOnlineStatus();
  const selectId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [repeat, setRepeat] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [skipping, setSkipping] = useState<string | null>(null);

  const isPast = day.date < today;
  const disabled = pending || !isOnline;
  const hasControls =
    !isPast ||
    day.scheduledWorkouts.some((scheduled) => scheduled.state !== 'completed');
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

  function start(scheduled: ScheduledWorkout) {
    void run(async () => {
      if (await startScheduledWorkout(locale, scheduled.trainingProgramId)) {
        setError(t('failed'));
      }
    });
  }

  function repeatSummary(schedule: WorkoutSchedule) {
    const weekdays = format.list(
      weekdayNames
        .filter(({ weekday }) => schedule.weekdays.includes(weekday))
        .map(({ short }) => short),
    );
    return schedule.endDate === null
      ? t('repeats', { weekdays })
      : t('repeatsUntil', {
          weekdays,
          date: format.dateTime(new Date(schedule.endDate + 'T00:00:00Z'), {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }),
        });
  }

  function onSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trainingProgramId = String(
      new FormData(event.currentTarget).get('trainingProgramId'),
    );
    if (!repeat) {
      void run(() => scheduleWorkout(day.date, trainingProgramId));
      return;
    }
    const fields = readScheduleFields(event.currentTarget);
    if (fields.weekdays.length === 0) {
      setError(t('pickWeekday'));
      return;
    }
    void run(async () => {
      const result = await createWorkoutSchedule({
        trainingProgramId,
        startDate: day.date,
        ...fields,
      });
      if (result?.overlaps) {
        setError(t('scheduleOverlap'));
        return;
      }
      setRepeat(false);
    });
  }

  function onEditSchedule(
    event: FormEvent<HTMLFormElement>,
    schedule: WorkoutSchedule,
  ) {
    event.preventDefault();
    const fields = readScheduleFields(event.currentTarget);
    if (fields.weekdays.length === 0) {
      setError(t('pickWeekday'));
      return;
    }
    void run(async () => {
      const result = await updateWorkoutSchedule(schedule.id, fields);
      if (result?.overlaps) {
        setError(t('scheduleOverlap'));
        return;
      }
      setEditing(null);
    });
  }

  function onSkip(
    event: FormEvent<HTMLFormElement>,
    scheduled: ScheduledWorkout,
  ) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason'));
    void run(async () => {
      await skipScheduledWorkout(day.date, scheduled.trainingProgramId, reason);
      setSkipping(null);
    });
  }

  return (
    <>
      {day.scheduledWorkouts.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="kicker px-3">{t('heading')}</h3>
          <ul>
            {day.scheduledWorkouts.map((scheduled) => {
              const removableId =
                scheduled.state === 'planned' &&
                !isPast &&
                scheduled.schedule === null
                  ? scheduled.oneOffId
                  : null;
              return (
                <li
                  key={scheduled.trainingProgramId}
                  className="flex flex-col gap-2 px-3 py-1"
                >
                  <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
                    <CalendarMark kind={scheduled.state} />
                    <span className="min-w-32 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {scheduled.title}
                      </span>
                      <span className="block text-xs text-muted">
                        {t(`states.${scheduled.state}`)}
                        {scheduled.schedule &&
                          ` · ${repeatSummary(scheduled.schedule)}`}
                      </span>
                      {scheduled.skipReason && (
                        <span className="block text-xs">
                          {t('skipReason', { reason: scheduled.skipReason })}
                        </span>
                      )}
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
                    {removableId !== null && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          void run(() => removeScheduledWorkout(removableId))
                        }
                        aria-label={t('removeLabel', {
                          title: scheduled.title,
                        })}
                        className="btn-ghost btn-sm"
                      >
                        {t('remove')}
                      </button>
                    )}
                    {scheduled.state !== 'completed' && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          setSkipping(
                            skipping === scheduled.trainingProgramId
                              ? null
                              : scheduled.trainingProgramId,
                          )
                        }
                        aria-expanded={skipping === scheduled.trainingProgramId}
                        aria-label={t(
                          scheduled.state === 'skipped'
                            ? 'editSkipLabel'
                            : 'skipLabel',
                          { title: scheduled.title },
                        )}
                        className="btn-ghost btn-sm"
                      >
                        {t(scheduled.state === 'skipped' ? 'editSkip' : 'skip')}
                      </button>
                    )}
                    {scheduled.schedule && !isPast && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditing(
                            editing === scheduled.trainingProgramId
                              ? null
                              : scheduled.trainingProgramId,
                          )
                        }
                        aria-expanded={editing === scheduled.trainingProgramId}
                        aria-label={t('editScheduleLabel', {
                          title: scheduled.title,
                        })}
                        className="btn-ghost btn-sm"
                      >
                        {t('editSchedule')}
                      </button>
                    )}
                  </div>
                  {scheduled.state !== 'completed' &&
                    skipping === scheduled.trainingProgramId && (
                      <SkipForm
                        scheduled={scheduled}
                        disabled={disabled}
                        onSubmit={onSkip}
                        onRemove={() =>
                          void run(async () => {
                            await unskipScheduledWorkout(
                              day.date,
                              scheduled.trainingProgramId,
                            );
                            setSkipping(null);
                          })
                        }
                        onCancel={() => setSkipping(null)}
                      />
                    )}
                  {scheduled.schedule &&
                    editing === scheduled.trainingProgramId && (
                      <EditScheduleForm
                        schedule={scheduled.schedule}
                        title={scheduled.title}
                        today={today}
                        firstDay={firstDay}
                        disabled={disabled}
                        onSubmit={onEditSchedule}
                        onDelete={(schedule) =>
                          void run(async () => {
                            await deleteWorkoutSchedule(schedule.id);
                            setEditing(null);
                          })
                        }
                        onCancel={() => setEditing(null)}
                      />
                    )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!isPast && (
        <section className="flex flex-col gap-2 border-t border-line-soft px-3 pt-3">
          {unscheduled.length > 0 ? (
            <form onSubmit={onSchedule} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor={selectId} className="label">
                  {t('scheduleLabel')}
                </label>
                <select
                  id={selectId}
                  name="trainingProgramId"
                  disabled={disabled}
                  className="input"
                >
                  {unscheduled.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.title}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-ctl border border-line px-3 py-2 text-sm font-semibold">
                {t('repeat')}
                <input
                  type="checkbox"
                  checked={repeat}
                  onChange={(event) => setRepeat(event.target.checked)}
                  disabled={disabled}
                  className="size-5 accent-[color:var(--accent-strong)]"
                />
              </label>
              {repeat && (
                <WorkoutScheduleFields
                  firstDay={firstDay}
                  weekdays={[isoWeekday(day.date)]}
                  endDate={null}
                  minEndDate={day.date}
                  disabled={disabled}
                />
              )}
              <button
                type="submit"
                disabled={disabled}
                className="btn-primary self-start"
              >
                {t('schedule')}
              </button>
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
        </section>
      )}

      {!isOnline && hasControls && (
        <p role="status" className="px-3 text-xs text-warn">
          {t('offline')}
        </p>
      )}
      {error && (
        <p role="alert" className="px-3 text-xs text-warn">
          {error}
        </p>
      )}
    </>
  );
}

function EditScheduleForm({
  schedule,
  title,
  today,
  firstDay,
  disabled,
  onSubmit,
  onDelete,
  onCancel,
}: {
  schedule: WorkoutSchedule;
  title: string;
  today: string;
  firstDay: number;
  disabled: boolean;
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    schedule: WorkoutSchedule,
  ) => void;
  onDelete: (schedule: WorkoutSchedule) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('Calendar.plan');

  return (
    <form
      onSubmit={(event) => onSubmit(event, schedule)}
      aria-label={t('editScheduleLabel', { title })}
      className="flex flex-col gap-3 rounded-ctl border border-line-soft bg-surface-2 p-3"
    >
      <WorkoutScheduleFields
        firstDay={firstDay}
        weekdays={schedule.weekdays}
        endDate={schedule.endDate}
        minEndDate={schedule.startDate > today ? schedule.startDate : today}
        disabled={disabled}
      />
      <p className="text-xs text-muted">{t('editScheduleHint')}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={disabled}
          className="btn-primary btn-sm"
        >
          {t('save')}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost btn-sm">
          {t('cancel')}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onDelete(schedule)}
          className="btn-ghost btn-sm ml-auto text-warn"
        >
          {t('deleteSchedule')}
        </button>
      </div>
    </form>
  );
}

function SkipForm({
  scheduled,
  disabled,
  onSubmit,
  onRemove,
  onCancel,
}: {
  scheduled: ScheduledWorkout;
  disabled: boolean;
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    scheduled: ScheduledWorkout,
  ) => void;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('Calendar.plan');
  const reasonId = useId();
  const isSkipped = scheduled.state === 'skipped';

  return (
    <form
      onSubmit={(event) => onSubmit(event, scheduled)}
      aria-label={t(isSkipped ? 'editSkipLabel' : 'skipLabel', {
        title: scheduled.title,
      })}
      className="flex flex-col gap-3 rounded-ctl border border-line-soft bg-surface-2 p-3"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={reasonId} className="label">
          {t('reason')}
        </label>
        <input
          id={reasonId}
          name="reason"
          type="text"
          maxLength={100}
          defaultValue={scheduled.skipReason ?? ''}
          disabled={disabled}
          className="input"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={disabled}
          className="btn-primary btn-sm"
        >
          {t(isSkipped ? 'save' : 'skip')}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost btn-sm">
          {t('cancel')}
        </button>
        {isSkipped && (
          <button
            type="button"
            disabled={disabled}
            onClick={onRemove}
            className="btn-ghost btn-sm ml-auto text-warn"
          >
            {t('removeSkip')}
          </button>
        )}
      </div>
    </form>
  );
}
