import { Injectable, Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { Counter } from 'prom-client';
import {
  ActivityDto,
  ActivityKind,
  ActivityType,
  Actor,
  AppException,
  cleanText,
  CreateActivityResponse,
  CursorPage,
  decodeCursor,
  encodeCursor,
  isValidDateOnly,
  LeadEvent,
  LIMITS,
  metricsRegistry,
  Role,
  todayIst,
} from '../common';
import { LeadClient } from '../clients/lead.client';
import { ActivitiesRepository } from './activities.repository';
import { Activity } from './activity.schema';
import { CreateActivityDto, TimelineQueryDto } from './dto/activity.dto';
import { entriesForEvent } from './event-mapper';

const activitiesLogged = new Counter({
  name: 'activities_logged_total',
  help: 'Activities logged by people',
  labelNames: ['type'],
  registers: [metricsRegistry],
});

const FUTURE_SKEW_MS = 2 * 60 * 1000;

export function toActivityDto(a: Activity): ActivityDto {
  return {
    id: a._id.toString(),
    leadId: a.leadId.toString(),
    kind: a.kind,
    type: a.type,
    summary: a.summary,
    occurredAt: a.occurredAt.toISOString(),
    actor: { userId: a.actor.userId.toString(), name: a.actor.name },
    meta: a.meta ?? null,
    nextFollowUpDateSet: a.nextFollowUpDateSet ?? null,
    createdAt: a.createdAt.toISOString(),
  };
}

@Injectable()
export class ActivitiesService {
  private readonly logger = new Logger(ActivitiesService.name);

  constructor(
    private readonly activities: ActivitiesRepository,
    private readonly leads: LeadClient,
  ) {}

  /** Any non-archived lead for Reps and Managers; archived leads for Managers only. */
  async timeline(
    actor: Actor,
    leadId: string,
    query: TimelineQueryDto,
    requestId?: string,
  ): Promise<CursorPage<ActivityDto>> {
    const access = await this.leads.access(leadId, actor, requestId);
    if (!access.exists || (access.archived && actor.role !== Role.MANAGER)) {
      throw AppException.notFound('Lead');
    }
    const cursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const rows = await this.activities.page(leadId, query.limit, cursor, query.kind);
    const hasMore = rows.length > query.limit;
    const items = rows.slice(0, query.limit);
    const last = items[items.length - 1];
    return {
      data: items.map(toActivityDto),
      meta: {
        hasMore,
        nextCursor:
          hasMore && last
            ? encodeCursor({ occurredAt: last.occurredAt.toISOString(), id: last._id.toString() })
            : null,
      },
    };
  }

  /**
   * Logs a call, meeting, email or WhatsApp. The entry is saved first; updating the lead's
   * latest-activity summary and follow-up date is a second step that may fail without losing it.
   */
  async log(
    actor: Actor,
    leadId: string,
    dto: CreateActivityDto,
    requestId?: string,
  ): Promise<CreateActivityResponse> {
    const access = await this.leads.access(leadId, actor, requestId);
    if (!access.exists) throw AppException.notFound('Lead');
    if (access.archived)
      throw AppException.rule('This lead is archived and can no longer be changed');
    if (!access.canWork)
      throw AppException.notPermitted(
        'Only assigned Sales Reps or a Manager can log activity on this lead',
      );

    const occurredAt = this.occurredAt(dto.occurredAt);
    if (dto.nextFollowUpDate !== undefined) {
      if (!access.active) throw AppException.rule('A closed lead has no follow-up date');
      if (!isValidDateOnly(dto.nextFollowUpDate) || dto.nextFollowUpDate < todayIst()) {
        throw AppException.field(
          'nextFollowUpDate',
          'notInPast',
          'Next follow-up date cannot be in the past',
        );
      }
    }

    const saved = await this.activities.insert({
      leadId: new Types.ObjectId(leadId),
      kind: ActivityKind.PERSON,
      type: dto.type as unknown as ActivityType,
      summary: cleanText(dto.summary),
      occurredAt,
      actor: { userId: new Types.ObjectId(actor.userId), name: actor.name },
      meta: null,
      nextFollowUpDateSet: dto.nextFollowUpDate ?? null,
    });
    activitiesLogged.inc({ type: dto.type });

    let leadUpdated = false;
    try {
      const res = await this.leads.recordActivity(
        leadId,
        {
          activityId: saved._id.toString(),
          type: saved.type,
          summary: saved.summary,
          occurredAt: saved.occurredAt.toISOString(),
          actor: { userId: actor.userId, name: actor.name },
          nextFollowUpDate: dto.nextFollowUpDate,
        },
        actor,
        requestId,
      );
      leadUpdated = res.leadUpdated;
    } catch (err) {
      this.logger.warn(
        { leadId, activityId: saved._id.toString(), err: (err as Error).message },
        'Activity saved but lead summary/follow-up update failed',
      );
    }
    return { ...toActivityDto(saved), leadUpdated };
  }

  /** Stores the timeline entries for one lead event. Redelivery of the same event is a no-op. */
  async ingest(event: LeadEvent): Promise<{ created: number }> {
    let created = 0;
    for (const entry of entriesForEvent(event)) {
      if (await this.activities.insertOnce(entry)) created++;
    }
    return { created };
  }

  private occurredAt(raw?: string): Date {
    if (!raw) return new Date();
    const at = new Date(raw);
    const now = Date.now();
    if (at.getTime() > now + FUTURE_SKEW_MS) {
      throw AppException.field('occurredAt', 'notInFuture', 'occurredAt cannot be in the future');
    }
    if (at.getTime() < now - LIMITS.activityBackdateDays * 24 * 60 * 60 * 1000) {
      throw AppException.field(
        'occurredAt',
        'maxAge',
        `occurredAt cannot be more than ${LIMITS.activityBackdateDays} days ago`,
      );
    }
    return at;
  }
}
