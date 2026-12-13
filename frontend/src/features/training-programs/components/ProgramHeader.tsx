import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ActiveBadge } from '@features/training-programs/components/ActiveBadge';
import { ProgramStatusButton } from '@features/training-programs/components/ProgramStatusButton';
import type { TrainingProgram } from '@shared/types/training-program';

interface ProgramHeaderProps {
  program: TrainingProgram;
  locale: string;
}

export const ProgramHeader = async ({
  program,
  locale,
}: ProgramHeaderProps) => {
  const t = await getTranslations('Training');
  return (
    <div>
      <Link
        href={`/${locale}/training`}
        className="text-sm text-muted transition-colors hover:text-ink"
      >
        &larr; {t('backLink')}
      </Link>
      <div className="mt-1 flex items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <h1 className="text-2xl font-extrabold md:text-[26px]">
            {program.title}
          </h1>
          {program.isActive && <ActiveBadge />}
        </span>
        <div className="flex items-center gap-2">
          {!program.isArchived && (
            <ProgramStatusButton
              program={program}
              change={program.isActive ? 'deactivate' : 'activate'}
            />
          )}
          <ProgramStatusButton
            program={program}
            change={program.isArchived ? 'reactivate' : 'archive'}
          />
        </div>
      </div>
      {program.isArchived && (
        <p className="mt-1 text-sm text-muted">{t('archivedNote')}</p>
      )}
    </div>
  );
};
