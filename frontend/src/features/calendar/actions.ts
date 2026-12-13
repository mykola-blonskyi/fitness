'use server';

import { revalidatePath } from 'next/cache';
import * as Sentry from '@sentry/nextjs';
import { apiFetch } from '@libs/api-client';

const CALENDAR_PAGE = '/[locale]/calendar';

export async function scheduleWorkout(
  date: string,
  trainingProgramId: string,
): Promise<void> {
  return Sentry.withServerActionInstrumentation(
    'scheduleWorkout',
    {},
    async () => {
      await apiFetch<void>(`/scheduled-workouts/${date}`, {
        method: 'POST',
        body: JSON.stringify({ trainingProgramId }),
      });
      revalidatePath(CALENDAR_PAGE, 'page');
    },
  );
}

export async function removeScheduledWorkout(id: string): Promise<void> {
  return Sentry.withServerActionInstrumentation(
    'removeScheduledWorkout',
    {},
    async () => {
      await apiFetch<void>(`/scheduled-workouts/${id}`, { method: 'DELETE' });
      revalidatePath(CALENDAR_PAGE, 'page');
    },
  );
}
