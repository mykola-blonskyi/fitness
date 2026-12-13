import { IsUUID } from 'class-validator';

export class ScheduleWorkoutDto {
  @IsUUID()
  trainingProgramId: string;
}
