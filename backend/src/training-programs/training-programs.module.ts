import { Module, forwardRef } from '@nestjs/common';
import { ExercisesModule } from '../exercises/exercises.module';
import { ScheduledWorkoutsModule } from '../scheduled-workouts/scheduled-workouts.module';
import { TrainingProgramsController } from './training-programs.controller';
import { TrainingProgramsService } from './training-programs.service';

@Module({
  imports: [ExercisesModule, forwardRef(() => ScheduledWorkoutsModule)],
  controllers: [TrainingProgramsController],
  providers: [TrainingProgramsService],
  exports: [TrainingProgramsService],
})
export class TrainingProgramsModule {}
