import { Body, Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  Actor,
  ActivityDto,
  AllowCallers,
  CreateActivityResponse,
  CurrentActor,
  CursorPage,
  ParseObjectIdPipe,
  RequestId,
  Role,
  Roles,
  ServiceName,
} from '../common';
import { ActivitiesService } from './activities.service';
import { CreateActivityDto, LeadEventDto, TimelineQueryDto } from './dto/activity.dto';

@Controller('leads/:leadId/activities')
@Roles(Role.SALES_REP, Role.MANAGER)
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get()
  timeline(
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
    @Param('leadId', ParseObjectIdPipe) leadId: string,
    @Query() query: TimelineQueryDto,
  ): Promise<CursorPage<ActivityDto>> {
    return this.activities.timeline(actor, leadId, query, requestId);
  }

  @Post()
  @HttpCode(201)
  log(
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
    @Param('leadId', ParseObjectIdPipe) leadId: string,
    @Body() dto: CreateActivityDto,
  ): Promise<CreateActivityResponse> {
    return this.activities.log(actor, leadId, dto, requestId);
  }
}

/** Receives lead events from lead-service's outbox. Never forwarded by the gateway. */
@Controller('internal/events')
export class EventsInternalController {
  constructor(private readonly activities: ActivitiesService) {}

  @Post()
  @AllowCallers(ServiceName.LEAD)
  async ingest(@Body() event: LeadEventDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.activities.ingest(event);
    // 201 when something new was stored, 200 when this event was already processed.
    res.status(result.created > 0 ? 201 : 200);
    return result;
  }
}
