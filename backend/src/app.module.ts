import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';
import { AccountModule } from './account/account.module';
import { AdminExercisesModule } from './admin/exercises/admin-exercises.module';
import { AdminFoodItemsModule } from './admin/food-items/admin-food-items.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CalendarModule } from './calendar/calendar.module';
import { CalorieTargetsModule } from './calorie-targets/calorie-targets.module';
import { DailyLogsModule } from './daily-logs/daily-logs.module';
import { DbModule } from './db/db.module';
import { DemoModule } from './demo/demo.module';
import { DietPreferencesModule } from './diet-preferences/diet-preferences.module';
import { DietsModule } from './diets/diets.module';
import { ExercisesModule } from './exercises/exercises.module';
import { FoodItemsModule } from './food-items/food-items.module';
import { FoodPreferencesModule } from './food-preferences/food-preferences.module';
import { IdentityGuard } from './identity/identity.guard';
import { PhotoSessionsModule } from './photo-sessions/photo-sessions.module';
import { ScheduledWorkoutsModule } from './scheduled-workouts/scheduled-workouts.module';
import { TrainingProgramsModule } from './training-programs/training-programs.module';
import { UsersModule } from './users/users.module';
import { WorkoutLogsModule } from './workout-logs/workout-logs.module';

@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule.forRoot({ isGlobal: true }),
    // Keyed on the caller: every request comes from the frontend's one IP.
    // IdentityGuard runs first and has checked the secret, so the header holds.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 300 }],
      getTracker: (req: Request) => req.header('x-user-id') ?? req.ip ?? '',
    }),
    DbModule,
    UsersModule,
    DailyLogsModule,
    ExercisesModule,
    FoodItemsModule,
    FoodPreferencesModule,
    DietPreferencesModule,
    CalorieTargetsModule,
    DietsModule,
    TrainingProgramsModule,
    WorkoutLogsModule,
    PhotoSessionsModule,
    ScheduledWorkoutsModule,
    CalendarModule,
    AdminExercisesModule,
    AdminFoodItemsModule,
    DemoModule,
    AccountModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Registered before IdentityGuard's own APP_GUARD provider so it can
    // still capture exceptions the guard itself throws.
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    { provide: APP_GUARD, useClass: IdentityGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
