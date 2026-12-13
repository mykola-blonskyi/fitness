import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { DATE_RE } from '../../shared/date';

export class UpdateWorkoutScheduleDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays: number[];

  @IsOptional()
  @Matches(DATE_RE)
  @IsISO8601({ strict: true })
  endDate?: string | null;
}

export class CreateWorkoutScheduleDto extends UpdateWorkoutScheduleDto {
  @IsUUID()
  trainingProgramId: string;

  @Matches(DATE_RE)
  @IsISO8601({ strict: true })
  startDate: string;
}
