import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from './setup/render-with-intl';
import { ProgramStatusButton } from '@features/training-programs/components/ProgramStatusButton';
import type { TrainingProgram } from '@shared/types/training-program';

vi.mock('@features/training-programs/actions', () => ({
  activateTrainingProgram: vi.fn(),
  deactivateTrainingProgram: vi.fn(),
  archiveTrainingProgram: vi.fn(),
  reactivateTrainingProgram: vi.fn(),
}));

const program = (hasUpcomingSchedule: boolean): TrainingProgram => ({
  id: 'program-1',
  title: 'Push day',
  isArchived: false,
  isActive: true,
  hasUpcomingSchedule,
  exercises: [],
});

const warning = /removed from the calendar/i;

describe('ProgramStatusButton', () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute('open', '');
    };
  });

  it.each(['deactivate', 'archive'] as const)(
    'warns before %s when the program has something scheduled',
    async (change) => {
      const user = userEvent.setup();
      renderWithIntl(
        <ProgramStatusButton program={program(true)} change={change} />,
      );

      await user.click(
        screen.getByRole('button', { name: new RegExp(change, 'i') }),
      );

      expect(screen.getByRole('dialog')).toHaveTextContent(warning);
      expect(
        screen.getByRole('heading', {
          name: new RegExp(`${change} push day`, 'i'),
        }),
      ).toBeInTheDocument();
    },
  );

  it.each(['deactivate', 'archive'] as const)(
    'says nothing extra on %s when nothing is scheduled',
    (change) => {
      renderWithIntl(
        <ProgramStatusButton program={program(false)} change={change} />,
      );

      expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();
      expect(screen.queryByText(warning)).toBeNull();
      expect(
        screen.getByRole('button', { name: new RegExp(change, 'i') }),
      ).toHaveAttribute('type', 'submit');
    },
  );

  it('does not warn on activate, which removes nothing', () => {
    renderWithIntl(
      <ProgramStatusButton program={program(true)} change="activate" />,
    );

    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();
  });
});
