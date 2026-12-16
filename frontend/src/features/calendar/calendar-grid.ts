import {
  dateFromDayIndex,
  dayIndex,
} from '@features/daily-log/components/WeightTrendChart';
import { isIsoDate } from '@libs/date';

export type CalendarView = 'month' | 'week';

export interface CalendarGrid {
  from: string;
  to: string;
  weeks: string[][];
  previous: string;
  next: string;
}

// ISO weekday, 1 is Monday. TypeScript does not type getWeekInfo yet.
export function weekStartFor(locale: string): number {
  const intlLocale = new Intl.Locale(locale) as Intl.Locale & {
    getWeekInfo: () => { firstDay: number };
  };
  return intlLocale.getWeekInfo().firstDay;
}

export function parseCalendarParams(
  params: { view?: string; date?: string },
  today: string,
): { view: CalendarView; anchor: string } {
  return {
    view: params.view === 'week' ? 'week' : 'month',
    anchor: isIsoDate(params.date) ? params.date : today,
  };
}

export function isoWeekday(date: string): number {
  return ((new Date(date).getUTCDay() + 6) % 7) + 1;
}

export function weekdaysFrom(firstDay: number): number[] {
  return Array.from(
    { length: 7 },
    (_, offset) => ((firstDay + offset - 1) % 7) + 1,
  );
}

function weekStartIndex(date: string, firstDay: number): number {
  return dayIndex(date) - ((isoWeekday(date) - firstDay + 7) % 7);
}

function firstOfMonth(date: string, monthOffset: number): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7)) - 1 + monthOffset;
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

export function buildCalendarGrid(
  view: CalendarView,
  anchor: string,
  firstDay: number,
): CalendarGrid {
  let start: number;
  let end: number;
  let previous: string;
  let next: string;

  if (view === 'month') {
    previous = firstOfMonth(anchor, -1);
    next = firstOfMonth(anchor, 1);
    start = weekStartIndex(firstOfMonth(anchor, 0), firstDay);
    end = weekStartIndex(dateFromDayIndex(dayIndex(next) - 1), firstDay) + 6;
  } else {
    start = weekStartIndex(anchor, firstDay);
    end = start + 6;
    previous = dateFromDayIndex(start - 7);
    next = dateFromDayIndex(start + 7);
  }

  const weeks = Array.from({ length: (end - start + 1) / 7 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) =>
      dateFromDayIndex(start + week * 7 + day),
    ),
  );

  return {
    from: dateFromDayIndex(start),
    to: dateFromDayIndex(end),
    weeks,
    previous,
    next,
  };
}
