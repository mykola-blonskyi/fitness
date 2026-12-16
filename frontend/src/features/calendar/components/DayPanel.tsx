'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type { CalendarDay } from '@shared/types/calendar';
import { ChevronRightIcon, CloseIcon } from '@shared/ui/icons';
import {
  CalendarMark,
  type MarkKind,
} from '@features/calendar/components/CalendarMark';
import {
  DayPlan,
  type ActiveProgram,
} from '@features/calendar/components/DayPlan';

function PanelLink({
  href,
  kind,
  children,
}: {
  href: string;
  kind: MarkKind;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-11 items-center gap-3 rounded-ctl px-3 text-sm font-medium hover:bg-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <CalendarMark kind={kind} />
        <span className="min-w-0 flex-1 truncate">{children}</span>
        <ChevronRightIcon className="size-4 text-muted" />
      </Link>
    </li>
  );
}

export function DayPanel({
  day,
  today,
  firstDay,
  locale,
  activePrograms,
  onClose,
}: {
  day: CalendarDay | null;
  today: string;
  firstDay: number;
  locale: string;
  activePrograms: ActiveProgram[];
  onClose: () => void;
}) {
  const t = useTranslations('Calendar.panel');
  const format = useFormatter();
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  useEffect(() => {
    if (day && !ref.current?.open) ref.current?.showModal();
  }, [day]);

  const isEmpty =
    day !== null &&
    day.scheduledWorkouts.length === 0 &&
    day.workoutLogs.length === 0 &&
    !day.hasWeighIn &&
    day.photoSessions.length === 0;

  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
      className="card m-auto w-[min(28rem,calc(100%-2rem))] p-0 text-ink backdrop:bg-black/40"
    >
      {day && (
        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id={headingId} className="text-[15px] font-bold">
              {format.dateTime(new Date(day.date + 'T00:00:00Z'), {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </h2>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              aria-label={t('close')}
              className="flex size-9 shrink-0 items-center justify-center rounded-ctl hover:bg-hover"
            >
              <CloseIcon className="size-4" />
            </button>
          </div>

          {isEmpty && <p className="text-sm text-muted">{t('empty')}</p>}

          {day.workoutLogs.length > 0 && (
            <section className="flex flex-col gap-1">
              <h3 className="kicker px-3">{t('workouts')}</h3>
              <ul>
                {day.workoutLogs.map((log) => (
                  <PanelLink
                    key={log.id}
                    href={`/${locale}/workouts/${log.id}`}
                    kind="workout"
                  >
                    {log.title}
                  </PanelLink>
                ))}
              </ul>
            </section>
          )}

          {day.hasWeighIn && (
            <section className="flex flex-col gap-1">
              <h3 className="kicker px-3">{t('weighIn')}</h3>
              <ul>
                <PanelLink
                  href={`/${locale}/diary?date=${day.date}`}
                  kind="weighIn"
                >
                  {t('openDiary')}
                </PanelLink>
              </ul>
            </section>
          )}

          {day.photoSessions.length > 0 && (
            <section className="flex flex-col gap-1">
              <h3 className="kicker px-3">{t('photoSessions')}</h3>
              <ul>
                {day.photoSessions.map((session, index) => (
                  <PanelLink
                    key={session.id}
                    href={`/${locale}/photos/gallery/${session.id}`}
                    kind="photoSession"
                  >
                    {t('photoSession', {
                      total: day.photoSessions.length,
                      number: index + 1,
                    })}
                  </PanelLink>
                ))}
              </ul>
            </section>
          )}

          <DayPlan
            day={day}
            today={today}
            firstDay={firstDay}
            locale={locale}
            activePrograms={activePrograms}
          />
        </div>
      )}
    </dialog>
  );
}
