import { BadRequestException } from '@nestjs/common';

export const MAX_RANGE_DAYS = 42;

const MIN_DATE = '1900-01-01';
const MAX_DATE = '2999-12-31';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function parseDay(value: string, name: string): number {
  const time = Date.parse(`${value}T00:00:00Z`);
  if (
    !DATE_RE.test(value) ||
    Number.isNaN(time) ||
    new Date(time).toISOString().slice(0, 10) !== value
  ) {
    throw new BadRequestException(
      `${name} must be a date in YYYY-MM-DD format`,
    );
  }
  if (value < MIN_DATE || value > MAX_DATE) {
    throw new BadRequestException(
      `${name} must be between ${MIN_DATE} and ${MAX_DATE}`,
    );
  }
  return time;
}

export function daysInRange(from: string, to: string): string[] {
  const start = parseDay(from, 'from');
  const end = parseDay(to, 'to');
  const count = (end - start) / DAY_MS + 1;
  if (count < 1) {
    throw new BadRequestException('from must not be after to');
  }
  if (count > MAX_RANGE_DAYS) {
    throw new BadRequestException(
      `A calendar range spans at most ${MAX_RANGE_DAYS} days`,
    );
  }
  return Array.from({ length: count }, (_, i) =>
    new Date(start + i * DAY_MS).toISOString().slice(0, 10),
  );
}
