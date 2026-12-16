'use client';

import { useState } from 'react';
import { useFormatter } from 'next-intl';
import type { CalendarDay } from '@shared/types/calendar';
import { DayCell } from '@features/calendar/components/DayCell';
import { DayPanel } from '@features/calendar/components/DayPanel';
import type { ActiveProgram } from '@features/calendar/components/DayPlan';

export function CalendarGrid({
  weeks,
  days,
  today,
  firstDay,
  month,
  locale,
  activePrograms,
}: {
  weeks: string[][];
  days: CalendarDay[];
  today: string;
  firstDay: number;
  // The visible month as YYYY-MM; null in week view, where no day is outside.
  month: string | null;
  locale: string;
  activePrograms: ActiveProgram[];
}) {
  const format = useFormatter();
  // A date, not the day, so a write's re-render reaches the open panel.
  const [selected, setSelected] = useState<string | null>(null);
  const byDate = new Map(days.map((day) => [day.date, day]));

  return (
    <>
      <div className="grid grid-cols-7 gap-1" aria-hidden="true">
        {weeks[0].map((date) => (
          <span
            key={date}
            className="kicker truncate text-center normal-case md:uppercase"
          >
            {format.dateTime(new Date(date + 'T00:00:00Z'), {
              weekday: 'short',
            })}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {weeks.flat().map((date) => {
          const day = byDate.get(date)!;
          return (
            <DayCell
              key={date}
              day={day}
              isToday={date === today}
              isOutside={month !== null && !date.startsWith(month)}
              expanded={month === null}
              onOpen={() => setSelected(date)}
            />
          );
        })}
      </div>
      <DayPanel
        day={selected === null ? null : byDate.get(selected)!}
        today={today}
        firstDay={firstDay}
        locale={locale}
        activePrograms={activePrograms}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
