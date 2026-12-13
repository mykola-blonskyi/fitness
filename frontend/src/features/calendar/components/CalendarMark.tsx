import { useTranslations } from 'next-intl';
import {
  CalendarIcon,
  CameraIcon,
  CheckIcon,
  CloseIcon,
  ScaleIcon,
  SkipIcon,
  TrainingIcon,
} from '@shared/ui/icons';

export type MarkKind =
  | 'workout'
  | 'weighIn'
  | 'photoSession'
  | 'planned'
  | 'completed'
  | 'skipped'
  | 'missed';

const MARKS = {
  workout: {
    Icon: TrainingIcon,
    className:
      'rounded-full border-accent bg-[color-mix(in_srgb,var(--accent)_30%,transparent)]',
  },
  weighIn: {
    Icon: ScaleIcon,
    className:
      'rounded-[3px] border-accent-2 bg-[color-mix(in_srgb,var(--accent-2)_30%,transparent)]',
  },
  photoSession: {
    Icon: CameraIcon,
    className:
      'rounded-[7px] border-accent-3 bg-[color-mix(in_srgb,var(--accent-3)_30%,transparent)]',
  },
  planned: {
    Icon: CalendarIcon,
    className: 'rounded-full border-dashed border-ink bg-transparent',
  },
  completed: {
    Icon: CheckIcon,
    className: 'rounded-full border-ok bg-ok-soft',
  },
  skipped: {
    Icon: SkipIcon,
    className: 'rounded-full border-muted bg-track',
  },
  missed: {
    Icon: CloseIcon,
    className: 'rounded-full border-dashed border-warn bg-warn-soft',
  },
} as const;

export function CalendarMark({ kind }: { kind: MarkKind }) {
  const { Icon, className } = MARKS[kind];
  return (
    <span
      className={`flex size-5 shrink-0 items-center justify-center border-[1.5px] text-ink ${className}`}
      aria-hidden="true"
    >
      <Icon className="size-3" strokeWidth={2.2} />
    </span>
  );
}

export function CalendarLegend() {
  const t = useTranslations('Calendar.legend');
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
      {(Object.keys(MARKS) as MarkKind[]).map((kind) => (
        <li key={kind} className="flex items-center gap-1.5">
          <CalendarMark kind={kind} />
          {t(kind)}
        </li>
      ))}
    </ul>
  );
}
