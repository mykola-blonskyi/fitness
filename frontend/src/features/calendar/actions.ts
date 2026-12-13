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

export async function createWorkoutSchedule(schedule: {
  trainingProgramId: string;
  weekdays: number[];
  startDate: string;
  endDate: string | null;
}): Promise<void> {
  return Sentry.withServerActionInstrumentation(
    'createWorkoutSchedule',
    {},
    async () => {
      await apiFetch<void>('/workout-schedules', {
        method: 'POST',
        body: JSON.stringify(schedule),
      });
      revalidatePath(CALENDAR_PAGE, 'page');
    },
  );
}

export async function updateWorkoutSchedule(
  id: string,
  change: { weekdays: number[]; endDate: string | null },
): Promise<void> {
  return Sentry.withServerActionInstrumentation(
    'updateWorkoutSchedule',
    {},
    async () => {
      await apiFetch<void>(`/workout-schedules/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(change),
      });
      revalidatePath(CALENDAR_PAGE, 'page');
    },
  );
}

export async function deleteWorkoutSchedule(id: string): Promise<void> {
  return Sentry.withServerActionInstrumentation(
    'deleteWorkoutSchedule',
    {},
    async () => {
      await apiFetch<void>(`/workout-schedules/${id}`, { method: 'DELETE' });
      revalidatePath(CALENDAR_PAGE, 'page');
    },
  );
}

export async function skipScheduledWorkout(
  date: string,
  trainingProgramId: string,
  reason: string,
): Promise<void> {
  return Sentry.withServerActionInstrumentation(
    'skipScheduledWorkout',
    {},
    async () => {
      await apiFetch<void>(
        `/scheduled-workouts/${date}/${trainingProgramId}/skip`,
        { method: 'PUT', body: JSON.stringify({ reason }) },
      );
      revalidatePath(CALENDAR_PAGE, 'page');
    },
  );
}

export async function unskipScheduledWorkout(
  date: string,
  trainingProgramId: string,
): Promise<void> {
  return Sentry.withServerActionInstrumentation(
    'unskipScheduledWorkout',
    {},
    async () => {
      await apiFetch<void>(
        `/scheduled-workouts/${date}/${trainingProgramId}/skip`,
        { method: 'DELETE' },
      );
      revalidatePath(CALENDAR_PAGE, 'page');
    },
  );
}
