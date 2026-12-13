'use client';

import { useState } from 'react';
import { useFormatter } from 'next-intl';
import type { CalendarDay } from '@shared/types/calendar';
import { DayCell } from '@features/calendar/components/DayCell';
import { DayPanel } from '@features/calendar/components/DayPanel';

export function CalendarGrid({
  weeks,
  days,
  today,
  month,
  locale,
}: {
  weeks: string[][];
  days: CalendarDay[];
  today: string;
  // The visible month as YYYY-MM; null in week view, where no day is outside.
  month: string | null;
  locale: string;
}) {
  const format = useFormatter();
  const [selected, setSelected] = useState<CalendarDay | null>(null);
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
              onOpen={() => setSelected(day)}
            />
          );
        })}
      </div>
      <DayPanel
        day={selected}
        locale={locale}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
