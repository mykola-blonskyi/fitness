import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../identity/current-user.decorator';
import type { Identity } from '../identity/identity.types';
import {
  CreateWorkoutScheduleDto,
  UpdateWorkoutScheduleDto,
} from './dto/workout-schedule.dto';
import { ScheduledWorkoutsService } from './scheduled-workouts.service';

@Controller('workout-schedules')
export class WorkoutSchedulesController {
  constructor(
    private readonly scheduledWorkoutsService: ScheduledWorkoutsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async create(
    @CurrentUser() identity: Identity,
    @Body() dto: CreateWorkoutScheduleDto,
  ): Promise<void> {
    return this.scheduledWorkoutsService.createSchedule(identity.userId, {
      trainingProgramId: dto.trainingProgramId,
      weekdays: dto.weekdays,
      startDate: dto.startDate,
      endDate: dto.endDate ?? null,
    });
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async update(
    @CurrentUser() identity: Identity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkoutScheduleDto,
  ): Promise<void> {
    return this.scheduledWorkoutsService.updateSchedule(identity.userId, id, {
      weekdays: dto.weekdays,
      endDate: dto.endDate ?? null,
    });
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() identity: Identity,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.scheduledWorkoutsService.removeSchedule(identity.userId, id);
  }
}
