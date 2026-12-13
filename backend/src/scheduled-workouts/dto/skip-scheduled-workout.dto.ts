import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SkipScheduledWorkoutDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reason?: string | null;
}
