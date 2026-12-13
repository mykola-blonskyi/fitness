'use client';

import { useId } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { weekStartFor, weekdaysFrom } from '@features/calendar/calendar-grid';

// 2024-01-01 is a Monday, so day N of that month is ISO weekday N.
const weekdayDate = (weekday: number) => new Date(Date.UTC(2024, 0, weekday));

export function useWeekdayNames(locale: string) {
  const format = useFormatter();
  return weekdaysFrom(weekStartFor(locale)).map((weekday) => ({
    weekday,
    short: format.dateTime(weekdayDate(weekday), { weekday: 'short' }),
    long: format.dateTime(weekdayDate(weekday), { weekday: 'long' }),
  }));
}

export function readScheduleFields(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    weekdays: data.getAll('weekdays').map(Number),
    endDate: String(data.get('endDate') ?? '') || null,
  };
}

export function WorkoutScheduleFields({
  locale,
  weekdays,
  endDate,
  minEndDate,
  disabled,
}: {
  locale: string;
  weekdays: number[];
  endDate: string | null;
  minEndDate: string;
  disabled: boolean;
}) {
  const t = useTranslations('Calendar.plan');
  const endDateId = useId();
  const names = useWeekdayNames(locale);

  return (
    <>
      <fieldset className="flex flex-col gap-1">
        <legend className="label mb-1">{t('weekdays')}</legend>
        <div className="grid grid-cols-7 gap-1">
          {names.map(({ weekday, short, long }) => (
            <label
              key={weekday}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-ctl border border-line bg-surface text-xs font-semibold transition-colors hover:bg-hover has-[:disabled]:cursor-not-allowed has-[:checked]:border-ink has-[:checked]:bg-inv has-[:checked]:text-inv-ink has-[:disabled]:opacity-50 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
            >
              <input
                type="checkbox"
                name="weekdays"
                value={weekday}
                defaultChecked={weekdays.includes(weekday)}
                disabled={disabled}
                aria-label={long}
                className="sr-only"
              />
              {short}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1">
        <label htmlFor={endDateId} className="label">
          {t('endDate')}
        </label>
        <input
          id={endDateId}
          type="date"
          name="endDate"
          defaultValue={endDate ?? ''}
          min={minEndDate}
          disabled={disabled}
          className="input"
        />
      </div>
    </>
  );
}
