'use client';

import { useId, useRef } from 'react';
import { useTranslations } from 'next-intl';
import {
  activateTrainingProgram,
  archiveTrainingProgram,
  deactivateTrainingProgram,
  reactivateTrainingProgram,
} from '@features/training-programs/actions';
import type { TrainingProgram } from '@shared/types/training-program';

const ACTIONS = {
  activate: activateTrainingProgram,
  deactivate: deactivateTrainingProgram,
  archive: archiveTrainingProgram,
  reactivate: reactivateTrainingProgram,
};

export function ProgramStatusButton({
  program,
  change,
}: {
  program: TrainingProgram;
  change: keyof typeof ACTIONS;
}) {
  const t = useTranslations('Training');
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const action = ACTIONS[change].bind(null, program.id);

  if (
    !program.hasUpcomingSchedule ||
    (change !== 'deactivate' && change !== 'archive')
  ) {
    return (
      <form action={action}>
        <button type="submit" className="btn-ghost">
          {t(change)}
        </button>
      </form>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="btn-ghost"
      >
        {t(change)}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={headingId}
        onClick={(event) => {
          if (event.target === event.currentTarget) ref.current?.close();
        }}
        className="card m-auto w-[min(28rem,calc(100%-2rem))] p-0 text-ink backdrop:bg-black/40"
      >
        <form
          action={action}
          onSubmit={() => ref.current?.close()}
          className="flex flex-col gap-3 p-4"
        >
          <h2 id={headingId} className="text-[15px] font-bold">
            {t(`confirm.${change}Title`, { title: program.title })}
          </h2>
          <p className="text-sm text-muted">{t('confirm.scheduleRemoved')}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="btn-ghost"
            >
              {t('confirm.cancel')}
            </button>
            <button type="submit" className="btn-primary">
              {t(change)}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
