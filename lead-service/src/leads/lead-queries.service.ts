import { Injectable } from '@nestjs/common';
import { FilterQuery, Types } from 'mongoose';
import {
  ACTIVE_STAGES,
  Actor,
  addDays,
  AppException,
  BoardDto,
  FollowUpsDto,
  Interest,
  istMonthRangeUtc,
  LeadDto,
  LeadStage,
  LeadSummaryDto,
  OverviewDto,
  paged,
  Paged,
  Role,
  todayIst,
} from '../common';
import { BoardQueryDto, FollowUpsQueryDto, LeadFilterDto, ListLeadsQueryDto } from './dto/lead.dto';
import { toLeadDto, toLeadSummary } from './lead.mapper';
import { Lead } from './lead.schema';
import { LeadsRepository } from './leads.repository';

const ALL_STAGES = Object.values(LeadStage);

/** Read side: list, detail, follow-up dashboard, board and company overview. */
@Injectable()
export class LeadQueriesService {
  constructor(private readonly leads: LeadsRepository) {}

  async list(actor: Actor, query: ListLeadsQueryDto): Promise<Paged<LeadSummaryDto>> {
    const filter = this.filter(actor, query);
    const { items, total } = await this.leads.list(
      filter,
      query.sort,
      (query.page - 1) * query.limit,
      query.limit,
    );
    const today = todayIst();
    return paged(
      items.map((l) => toLeadSummary(l, actor, today)),
      total,
      query.page,
      query.limit,
    );
  }

  /** Reps can read every lead; archived leads are visible to Managers only. */
  async get(actor: Actor, id: string): Promise<LeadDto> {
    const lead = await this.leads.findById(id);
    if (!lead || (lead.archived && actor.role !== Role.MANAGER))
      throw AppException.notFound('Lead');
    return toLeadDto(lead, actor, todayIst());
  }

  /** Overdue, due today and the next 7 days. Reps see their assigned leads; Managers see all. */
  async followUps(actor: Actor, query: FollowUpsQueryDto): Promise<FollowUpsDto> {
    const today = todayIst();
    const base: FilterQuery<Lead> = { archived: false, isClosed: false };
    if (actor.role === Role.SALES_REP) {
      base['assignees.userId'] = new Types.ObjectId(actor.userId);
    } else if (query.assigneeId) {
      base['assignees.userId'] = new Types.ObjectId(query.assigneeId);
    }
    const oldestFirst = { nextFollowUpDate: 1 as const, _id: 1 as const };
    const [overdue, dueToday, upcoming] = await Promise.all([
      this.leads.section({ ...base, nextFollowUpDate: { $lt: today } }, oldestFirst, query.limit),
      this.leads.section(
        { ...base, nextFollowUpDate: today },
        { updatedAt: 1, _id: 1 },
        query.limit,
      ),
      this.leads.section(
        { ...base, nextFollowUpDate: { $gt: today, $lte: addDays(today, 7) } },
        oldestFirst,
        query.limit,
      ),
    ]);
    const map = (s: { items: Lead[]; total: number }) => ({
      total: s.total,
      items: s.items.map((l) => toLeadSummary(l, actor, today)),
    });
    return { today, overdue: map(overdue), dueToday: map(dueToday), upcoming: map(upcoming) };
  }

  async board(actor: Actor, query: BoardQueryDto): Promise<BoardDto> {
    const filter = this.filter(actor, query);
    const stages = query.stage?.length
      ? ALL_STAGES.filter((s) => query.stage!.includes(s))
      : ALL_STAGES;
    const today = todayIst();
    const columns = await Promise.all(
      stages.map(async (stage) => {
        const { items, total } = await this.leads.section(
          { ...filter, stage },
          { updatedAt: -1, _id: -1 },
          query.limitPerStage,
        );
        return { stage, total, items: items.map((l) => toLeadSummary(l, actor, today)) };
      }),
    );
    return { columns };
  }

  /** Aggregate counts only: safe for Employees, no contact data is ever read. */
  async overview(): Promise<OverviewDto> {
    const { start, end } = istMonthRangeUtc();
    const raw = await this.leads.overview(start, end);
    const count = (stage: LeadStage) => raw?.byStage.find((s) => s._id === stage)?.count ?? 0;
    const byStage = ALL_STAGES.map((stage) => ({ stage, count: count(stage) }));
    return {
      totals: {
        all: byStage.reduce((n, s) => n + s.count, 0),
        active: ACTIVE_STAGES.reduce((n, s) => n + count(s), 0),
        won: count(LeadStage.WON),
        lost: count(LeadStage.LOST),
      },
      wonThisMonth: raw?.wonThisMonth[0]?.count ?? 0,
      byStage,
      byArea: (raw?.byArea ?? []).map((a) => ({ area: a.area, count: a.count })),
      byInterest: Object.values(Interest).map((interest) => ({
        interest,
        count: raw?.byInterest.find((i) => i._id === interest)?.count ?? 0,
      })),
    };
  }

  private filter(actor: Actor, query: LeadFilterDto): FilterQuery<Lead> {
    return this.leads.buildFilter({
      stages: query.stage,
      area: query.area,
      interests: query.interest,
      assigneeId: query.assigneeId === 'me' ? actor.userId : query.assigneeId,
      q: query.q,
      followUpFrom: query.followUpFrom,
      followUpTo: query.followUpTo,
      includeArchived: actor.role === Role.MANAGER && query.includeArchived === true,
    });
  }
}
