import { Module, forwardRef } from '@nestjs/common';
import { TrainingProgramsModule } from '../training-programs/training-programs.module';
import { ScheduledWorkoutsController } from './scheduled-workouts.controller';
import { ScheduledWorkoutsService } from './scheduled-workouts.service';
import { WorkoutSchedulesController } from './workout-schedules.controller';

@Module({
  imports: [forwardRef(() => TrainingProgramsModule)],
  controllers: [ScheduledWorkoutsController, WorkoutSchedulesController],
  providers: [ScheduledWorkoutsService],
  exports: [ScheduledWorkoutsService],
})
export class ScheduledWorkoutsModule {}
