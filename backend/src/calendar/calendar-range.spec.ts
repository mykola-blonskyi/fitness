import { BadRequestException } from '@nestjs/common';
import { daysInRange } from './calendar-range';

describe('daysInRange', () => {
  it('lists every day from from to to inclusive, across a month boundary', () => {
    expect(daysInRange('2026-11-29', '2026-12-02')).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
  });

  it('accepts a single day', () => {
    expect(daysInRange('2026-12-13', '2026-12-13')).toEqual(['2026-12-13']);
  });

  it('accepts six full weeks, the largest month grid', () => {
    expect(daysInRange('2026-11-30', '2027-01-10')).toHaveLength(42);
  });

  it('rejects a range longer than six weeks', () => {
    expect(() => daysInRange('2026-11-30', '2027-01-11')).toThrow(
      BadRequestException,
    );
  });

  it('rejects from after to', () => {
    expect(() => daysInRange('2026-12-02', '2026-12-01')).toThrow(
      BadRequestException,
    );
  });

  it('accepts the first day of 1900 and the last day of 2999', () => {
    expect(daysInRange('1900-01-01', '1900-01-01')).toEqual(['1900-01-01']);
    expect(daysInRange('2999-12-31', '2999-12-31')).toEqual(['2999-12-31']);
  });

  it.each([
    ['0000-01-01', '0000-01-02'],
    ['1899-12-31', '1900-01-01'],
    ['2999-12-31', '3000-01-01'],
  ])('rejects %s..%s as outside the years 1900 to 2999', (from, to) => {
    expect(() => daysInRange(from, to)).toThrow(BadRequestException);
  });

  it.each([
    ['2026-02-30', '2026-03-01'],
    ['2026-12-1', '2026-12-31'],
    ['2026-12-01', undefined as unknown as string],
  ])('rejects %s..%s as not a real date', (from, to) => {
    expect(() => daysInRange(from, to)).toThrow(BadRequestException);
  });
});
