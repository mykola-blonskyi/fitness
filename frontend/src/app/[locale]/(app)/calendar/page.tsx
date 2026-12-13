import { getFormatter, getTranslations } from 'next-intl/server';
import {
  CalendarGrid,
  CalendarLegend,
  buildCalendarGrid,
  parseCalendarParams,
  weekStartFor,
} from '@features/calendar';
import { apiFetch } from '@libs/api-client';
import { todayIso } from '@libs/date';
import type { CalendarDay } from '@shared/types/calendar';
import type { TrainingProgram } from '@shared/types/training-program';
import { Page } from '@shared/ui/components/Page';
import { ChevronLeftIcon, ChevronRightIcon } from '@shared/ui/icons';

const utc = (date: string) => new Date(date + 'T00:00:00Z');

export default async function CalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ view?: string; date?: string }>;
}) {
  const { locale } = await params;
  const today = todayIso();
  const { view, anchor } = parseCalendarParams(await searchParams, today);
  const firstDay = weekStartFor(locale);
  const grid = buildCalendarGrid(view, anchor, firstDay);

  const [t, format, days, programs] = await Promise.all([
    getTranslations('Calendar'),
    getFormatter(),
    apiFetch<CalendarDay[]>(`/calendar?from=${grid.from}&to=${grid.to}`),
    apiFetch<TrainingProgram[]>('/training-programs'),
  ]);
  const activePrograms = programs
    .filter((program) => program.isActive)
    .map(({ id, title }) => ({ id, title }));

  // Plain anchors rather than Link: the service worker caches document
  // loads only, so this keeps every range the user opened readable offline.
  const href = (nextView: string, date: string) =>
    `/${locale}/calendar?view=${nextView}&date=${date}`;
  const heading =
    view === 'month'
      ? format.dateTime(utc(anchor), { month: 'long', year: 'numeric' })
      : format.dateTimeRange(utc(grid.from), utc(grid.to), {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });

  return (
    <Page>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <span className="kicker">{t('kicker')}</span>
          <h1 className="text-2xl font-extrabold first-letter:uppercase md:text-[26px]">
            {heading}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label={t('viewLabel')}
            className="flex rounded-ctl border border-line bg-surface p-0.5"
          >
            {(['month', 'week'] as const).map((option) => (
              <a
                key={option}
                href={href(option, anchor)}
                aria-current={option === view ? 'page' : undefined}
                className={`flex min-h-9 items-center rounded-[8px] px-3 text-xs font-semibold ${
                  option === view ? 'bg-inv text-inv-ink' : 'hover:bg-hover'
                }`}
              >
                {t(`views.${option}`)}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <a
              href={href(view, grid.previous)}
              aria-label={t(`previous.${view}`)}
              className="btn-ghost btn-sm px-2"
            >
              <ChevronLeftIcon className="size-4" />
            </a>
            <a href={href(view, today)} className="btn-ghost btn-sm">
              {t('today')}
            </a>
            <a
              href={href(view, grid.next)}
              aria-label={t(`next.${view}`)}
              className="btn-ghost btn-sm px-2"
            >
              <ChevronRightIcon className="size-4" />
            </a>
          </div>
        </div>
      </div>

      <section className="card flex flex-col gap-2 p-2 md:p-4">
        <CalendarGrid
          weeks={grid.weeks}
          days={days}
          today={today}
          firstDay={firstDay}
          month={view === 'month' ? anchor.slice(0, 7) : null}
          locale={locale}
          activePrograms={activePrograms}
        />
      </section>

      <CalendarLegend />
    </Page>
  );
}
