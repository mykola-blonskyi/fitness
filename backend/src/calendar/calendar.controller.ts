import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../identity/current-user.decorator';
import type { Identity } from '../identity/identity.types';
import { daysInRange } from './calendar-range';
import { CalendarService, type CalendarDay } from './calendar.service';

@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendarService: CalendarService) {}

  @Get()
  async getDays(
    @CurrentUser() identity: Identity,
    @Query('from') from: string,
    @Query('to') to: string,
  ): Promise<CalendarDay[]> {
    return this.calendarService.getDays(identity.userId, daysInRange(from, to));
  }
}
