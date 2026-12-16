import { describe, expect, it } from 'vitest';
import {
  buildCalendarGrid,
  parseCalendarParams,
  weekStartFor,
} from '@features/calendar/calendar-grid';

describe('weekStartFor', () => {
  it('starts the week on Sunday for en and Monday for uk, ru and es', () => {
    expect(weekStartFor('en')).toBe(7);
    expect(weekStartFor('uk')).toBe(1);
    expect(weekStartFor('ru')).toBe(1);
    expect(weekStartFor('es')).toBe(1);
  });
});

describe('buildCalendarGrid month view', () => {
  it('pads a month that starts mid-week back to the locale week start (Monday)', () => {
    // 1 December 2026 is a Tuesday.
    const grid = buildCalendarGrid('month', '2026-12-13', weekStartFor('uk'));

    expect(grid.weeks[0]).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(grid.weeks).toHaveLength(5);
    expect(grid.from).toBe('2026-11-30');
    expect(grid.to).toBe('2027-01-03');
  });

  it('pads the same month back to Sunday for en', () => {
    const grid = buildCalendarGrid('month', '2026-12-13', weekStartFor('en'));

    expect(grid.weeks[0][0]).toBe('2026-11-29');
    expect(grid.weeks[0][2]).toBe('2026-12-01');
    expect(grid.to).toBe('2027-01-02');
  });

  it('needs six weeks when the month starts late in the week', () => {
    // 1 August 2026 is a Saturday, 31 August a Monday.
    const grid = buildCalendarGrid('month', '2026-08-01', 1);

    expect(grid.weeks).toHaveLength(6);
    expect(grid.from).toBe('2026-07-27');
    expect(grid.to).toBe('2026-09-06');
  });

  it('fits a 28-day month that starts on the week start into four weeks', () => {
    // 1 February 2026 is a Sunday.
    expect(buildCalendarGrid('month', '2026-02-10', 7).weeks).toHaveLength(4);
    expect(buildCalendarGrid('month', '2026-02-10', 1).weeks).toHaveLength(5);
  });

  it('steps to the first of the previous and next month across a year', () => {
    const grid = buildCalendarGrid('month', '2027-01-20', 1);

    expect(grid.previous).toBe('2026-12-01');
    expect(grid.next).toBe('2027-02-01');
  });
});

describe('buildCalendarGrid week view', () => {
  it('shows the seven days of the week holding the anchor', () => {
    // 16 December 2026 is a Wednesday.
    expect(buildCalendarGrid('week', '2026-12-16', 1).weeks).toEqual([
      [
        '2026-12-14',
        '2026-12-15',
        '2026-12-16',
        '2026-12-17',
        '2026-12-18',
        '2026-12-19',
        '2026-12-20',
      ],
    ]);
    expect(buildCalendarGrid('week', '2026-12-16', 7).weeks[0][0]).toBe(
      '2026-12-13',
    );
  });

  it('steps a week back and forward', () => {
    const grid = buildCalendarGrid('week', '2026-12-31', 1);

    expect(grid.from).toBe('2026-12-28');
    expect(grid.to).toBe('2027-01-03');
    expect(grid.previous).toBe('2026-12-21');
    expect(grid.next).toBe('2027-01-04');
  });
});

describe('parseCalendarParams', () => {
  it('reads view and date from the URL', () => {
    expect(
      parseCalendarParams({ view: 'week', date: '2026-11-02' }, '2026-12-13'),
    ).toEqual({ view: 'week', anchor: '2026-11-02' });
  });

  it('falls back to the month around today for a missing or invalid value', () => {
    expect(
      parseCalendarParams({ view: 'year', date: '2026-02-30' }, '2026-12-13'),
    ).toEqual({ view: 'month', anchor: '2026-12-13' });
    expect(parseCalendarParams({}, '2026-12-13')).toEqual({
      view: 'month',
      anchor: '2026-12-13',
    });
  });

  it('accepts dates from 1900 to 2999 and falls back to today outside them', () => {
    for (const date of ['1900-01-01', '2999-12-31']) {
      expect(parseCalendarParams({ date }, '2026-12-13').anchor).toBe(date);
    }
    for (const date of ['0000-01-01', '1899-12-31', '3000-01-01']) {
      expect(parseCalendarParams({ date }, '2026-12-13').anchor).toBe(
        '2026-12-13',
      );
    }
  });
});
