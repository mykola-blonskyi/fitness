'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { weightSchema, type WeightInput } from '@shared/schemas/weight';
import { WEIGHT_UNITS, type WeightUnit } from '@shared/types/user';
import { FieldError } from '@shared/ui/components/FieldError';
import { useZodForm } from '@shared/libs/use-zod-form';
import { useLastWeightUnit } from '@shared/libs/use-last-weight-unit';
import { applyFormActionError } from '@shared/libs/apply-form-action-error';
import { clearWeight, type DailyLog } from '@features/daily-log/actions';
import { syncedSetWeight } from '@features/daily-log/offline';

export function WeightForm({
  date,
  isToday,
  dailyLog,
  defaultWeightUnit,
}: {
  date: string;
  isToday: boolean;
  dailyLog: DailyLog | null;
  defaultWeightUnit: WeightUnit;
}) {
  // Set (not replaced) when a submit gets queued instead of saved
  // immediately (FITNESS-13) - cleared on the next submit attempt so it
  // never lingers past a subsequent successful/errored save.
  const t = useTranslations('Diary.weightForm');
  const tSignIn = useTranslations('SignIn');
  const tv = useTranslations('Validation');
  const schema = useMemo(() => weightSchema(tv), [tv]);
  const [queued, setQueued] = useState(false);

  // Falls back to the session/profile default only when today has no
  // weigh-in yet - re-editing today's entry always shows its own unit.
  const [rememberedUnit, rememberUnit] = useLastWeightUnit(defaultWeightUnit);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useZodForm<WeightInput>(schema, {
    defaultValues: {
      weight: dailyLog?.weight ?? undefined,
      unit: dailyLog?.weightUnit ?? rememberedUnit,
    },
  });
  const unitField = register('unit');

  async function onSubmit(input: WeightInput) {
    setQueued(false);
    const outcome = await syncedSetWeight({ date, input });
    if (outcome.status === 'queued') {
      // Offline (or the request just failed on the network) - the
      // write is safely in IndexedDB and will flush automatically once
      // connectivity returns (see OfflineIndicator in the header for
      // sync status), not lost.
      setQueued(true);
      return;
    }
    if (outcome.status === 'sessionExpired') {
      setError('root', { message: tSignIn('expired') });
      return;
    }
    applyFormActionError(setError, outcome.result);
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-wrap items-end gap-2 sm:flex-nowrap"
      >
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="weight" className="label">
            {t(isToday ? 'label' : 'labelDay')}
          </label>
          <div className="flex gap-2">
            <input
              id="weight"
              type="number"
              step="any"
              className="input"
              {...register('weight', { valueAsNumber: true })}
            />
            <select
              id="unit"
              aria-label={t('unitAriaLabel')}
              className="input w-24"
              {...unitField}
              onChange={(e) => {
                unitField.onChange(e);
                rememberUnit(e.target.value as WeightUnit);
              }}
            >
              {WEIGHT_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <FieldError message={errors.weight?.message} />
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary w-full sm:w-auto"
        >
          {isSubmitting
            ? t('saving')
            : dailyLog?.weight != null
              ? t('update')
              : t('log')}
        </button>
      </form>

      <FieldError message={errors.root?.message} />

      {queued && (
        <p className="text-sm text-muted" role="status">
          {t('savedOffline')}
        </p>
      )}

      {dailyLog?.weight != null && (
        <form action={clearWeight.bind(null, date)}>
          <button
            type="submit"
            className="text-sm text-muted underline hover:text-ink"
          >
            {t(isToday ? 'remove' : 'removeDay')}
          </button>
        </form>
      )}
    </div>
  );
}
