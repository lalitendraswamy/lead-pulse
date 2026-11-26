import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import {
  Actor,
  ActivitySummaryResponse,
  AllowCallers,
  BoardDto,
  CurrentActor,
  FollowUpsDto,
  LeadAccessDto,
  LeadDto,
  LeadSummaryDto,
  OverviewDto,
  Paged,
  ParseObjectIdPipe,
  RequestId,
  Role,
  Roles,
  ServiceName,
} from '../common';
import {
  ArchiveLeadDto,
  BoardQueryDto,
  ChangeStageDto,
  CreateLeadDto,
  FollowUpsQueryDto,
  ListLeadsQueryDto,
  ReopenLeadDto,
  SetAssigneesDto,
  UpdateLeadDto,
} from './dto/lead.dto';
import { ActivitySummaryDto } from './dto/internal.dto';
import { LeadQueriesService } from './lead-queries.service';
import { LeadsService } from './leads.service';

@Controller('leads')
@Roles(Role.SALES_REP, Role.MANAGER)
export class LeadsController {
  constructor(
    private readonly leads: LeadsService,
    private readonly queries: LeadQueriesService,
  ) {}

  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Query() query: ListLeadsQueryDto,
  ): Promise<Paged<LeadSummaryDto>> {
    return this.queries.list(actor, query);
  }

  // Declared before ':id' so "board" is not parsed as an id.
  @Get('board')
  board(@CurrentActor() actor: Actor, @Query() query: BoardQueryDto): Promise<BoardDto> {
    return this.queries.board(actor, query);
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
    @Body() dto: CreateLeadDto,
  ): Promise<LeadDto> {
    return this.leads.create({ actor, requestId }, dto);
  }

  @Get(':id')
  get(@CurrentActor() actor: Actor, @Param('id', ParseObjectIdPipe) id: string): Promise<LeadDto> {
    return this.queries.get(actor, id);
  }

  @Patch(':id')
  update(
    @CurrentActor() actor: Actor,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateLeadDto,
  ): Promise<LeadDto> {
    return this.leads.update({ actor }, id, dto);
  }

  @Patch(':id/stage')
  changeStage(
    @CurrentActor() actor: Actor,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ChangeStageDto,
  ): Promise<LeadDto> {
    return this.leads.changeStage({ actor }, id, dto);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  @Roles(Role.MANAGER)
  reopen(
    @CurrentActor() actor: Actor,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ReopenLeadDto,
  ): Promise<LeadDto> {
    return this.leads.reopen({ actor }, id, dto);
  }

  @Put(':id/assignees')
  @Roles(Role.MANAGER)
  setAssignees(
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: SetAssigneesDto,
  ): Promise<LeadDto> {
    return this.leads.setAssignees({ actor, requestId }, id, dto);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @Roles(Role.MANAGER)
  archive(
    @CurrentActor() actor: Actor,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ArchiveLeadDto,
  ): Promise<LeadDto> {
    return this.leads.archive({ actor }, id, dto);
  }
}

@Controller('dashboard')
@Roles(Role.SALES_REP, Role.MANAGER)
export class DashboardController {
  constructor(private readonly queries: LeadQueriesService) {}

  @Get('follow-ups')
  followUps(
    @CurrentActor() actor: Actor,
    @Query() query: FollowUpsQueryDto,
  ): Promise<FollowUpsDto> {
    return this.queries.followUps(actor, query);
  }
}

/** Aggregate counts for every role, Employees included. */
@Controller('overview')
@Roles(Role.EMPLOYEE, Role.SALES_REP, Role.MANAGER)
export class OverviewController {
  constructor(private readonly queries: LeadQueriesService) {}

  @Get()
  overview(): Promise<OverviewDto> {
    return this.queries.overview();
  }
}

/** Service-to-service routes for activity-service. Never forwarded by the gateway. */
@Controller('internal/leads')
@AllowCallers(ServiceName.ACTIVITY)
export class LeadsInternalController {
  constructor(private readonly leads: LeadsService) {}

  @Get(':id/access')
  access(
    @CurrentActor() actor: Actor,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<LeadAccessDto> {
    return this.leads.access(id, actor);
  }

  @Post(':id/activity-summary')
  @HttpCode(200)
  activitySummary(
    @CurrentActor() actor: Actor,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ActivitySummaryDto,
  ): Promise<ActivitySummaryResponse> {
    return this.leads.recordActivity(id, actor, dto);
  }
}
