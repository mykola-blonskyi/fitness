import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../identity/current-user.decorator';
import type { Identity } from '../identity/identity.types';
import { assertValidDate } from '../shared/date';
import { ScheduleWorkoutDto } from './dto/schedule-workout.dto';
import { SkipScheduledWorkoutDto } from './dto/skip-scheduled-workout.dto';
import { ScheduledWorkoutsService } from './scheduled-workouts.service';

@Controller('scheduled-workouts')
export class ScheduledWorkoutsController {
  constructor(
    private readonly scheduledWorkoutsService: ScheduledWorkoutsService,
  ) {}

  @Post(':date')
  @HttpCode(HttpStatus.NO_CONTENT)
  async create(
    @CurrentUser() identity: Identity,
    @Param('date') date: string,
    @Body() dto: ScheduleWorkoutDto,
  ): Promise<void> {
    assertValidDate(date);
    return this.scheduledWorkoutsService.create(
      identity.userId,
      date,
      dto.trainingProgramId,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() identity: Identity,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.scheduledWorkoutsService.remove(identity.userId, id);
  }

  @Put(':date/:trainingProgramId/skip')
  @HttpCode(HttpStatus.NO_CONTENT)
  async skip(
    @CurrentUser() identity: Identity,
    @Param('date') date: string,
    @Param('trainingProgramId', ParseUUIDPipe) trainingProgramId: string,
    @Body() dto: SkipScheduledWorkoutDto,
  ): Promise<void> {
    assertValidDate(date);
    return this.scheduledWorkoutsService.skip(
      identity.userId,
      date,
      trainingProgramId,
      dto.reason ?? null,
    );
  }

  @Delete(':date/:trainingProgramId/skip')
  @HttpCode(HttpStatus.NO_CONTENT)
  async unskip(
    @CurrentUser() identity: Identity,
    @Param('date') date: string,
    @Param('trainingProgramId', ParseUUIDPipe) trainingProgramId: string,
  ): Promise<void> {
    assertValidDate(date);
    return this.scheduledWorkoutsService.unskip(
      identity.userId,
      date,
      trainingProgramId,
    );
  }
}
