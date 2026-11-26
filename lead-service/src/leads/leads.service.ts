import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Error as MongooseError, Types } from 'mongoose';
import { Counter } from 'prom-client';
import {
  Actor,
  ActivitySummaryRequest,
  ActivityType,
  ActivitySummaryResponse,
  AppException,
  isClosedStage,
  LeadAccessDto,
  LeadDto,
  LeadEvent,
  LeadEventData,
  LeadEventType,
  LeadStage,
  LIMITS,
  metricsRegistry,
  normalizeIndianPhone,
  Role,
  singleLine,
  todayIst,
  truncate,
  UserStatus,
  areaKey,
} from '../common';
import { IdentityClient } from '../clients/clients';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  ArchiveLeadDto,
  ChangeStageDto,
  ContactInputDto,
  CreateLeadDto,
  ReopenLeadDto,
  SetAssigneesDto,
  UpdateLeadDto,
} from './dto/lead.dto';
import { toLeadDto } from './lead.mapper';
import {
  applyReopen,
  applyStageChange,
  assertCanWork,
  assertFollowUpDate,
  assertVersion,
  canWork,
  diffAssignees,
} from './lead.rules';
import { Contact, LeadDocument } from './lead.schema';
import { LeadsRepository } from './leads.repository';

const leadsCreated = new Counter({
  name: 'leads_created_total',
  help: 'Leads created',
  registers: [metricsRegistry],
});
const stageChanges = new Counter({
  name: 'lead_stage_changes_total',
  help: 'Lead stage changes, by target stage',
  labelNames: ['stage'],
  registers: [metricsRegistry],
});

interface Ctx {
  actor: Actor;
  requestId?: string;
}

/** Lead write operations. Every evented change commits the lead and its outbox record together. */
@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  constructor(
    private readonly leads: LeadsRepository,
    private readonly outbox: OutboxRepository,
    private readonly identity: IdentityClient,
  ) {}

  async create(ctx: Ctx, dto: CreateLeadDto): Promise<LeadDto> {
    const { actor } = ctx;
    const today = todayIst();
    const stage = dto.stage ?? LeadStage.NEW_LEAD;
    if (isClosedStage(stage))
      throw AppException.field(
        'stage',
        'isActiveStage',
        'A new lead must start in an active stage',
      );
    const nextFollowUpDate = assertFollowUpDate(dto.nextFollowUpDate, today);

    let assignees = [{ userId: actor.userId, name: actor.name }];
    if (dto.assigneeIds?.length) {
      if (actor.role !== Role.MANAGER) {
        throw AppException.notPermitted(
          'Only a Manager can assign other Reps; your new lead is assigned to you',
        );
      }
      assignees = await this.resolveAssignees(dto.assigneeIds, ctx);
    }

    const me = { userId: new Types.ObjectId(actor.userId), name: actor.name };
    const doc = this.leads.newDocument({
      businessName: singleLine(dto.businessName),
      businessNameLower: singleLine(dto.businessName).toLowerCase(),
      area: singleLine(dto.area),
      areaKey: areaKey(dto.area),
      city: dto.city ? singleLine(dto.city) : null,
      contact: this.contact(dto.contact),
      interests: dto.interests,
      stage,
      isClosed: false,
      nextFollowUpDate,
      assignees: assignees.map((a) => ({ userId: new Types.ObjectId(a.userId), name: a.name })),
      createdBy: me,
    });

    const note = dto.initialNote ? singleLine(dto.initialNote) : '';
    const noteActivityId = new Types.ObjectId();
    if (note) {
      doc.lastActivity = {
        activityId: noteActivityId,
        type: ActivityType.NOTE,
        summary: truncate(note, LIMITS.lastActivitySummary),
        occurredAt: new Date(),
        byName: actor.name,
      };
    }
    await this.leads.transaction(async (session) => {
      await this.leads.save(doc, session);
      await this.outbox.add(
        this.event(
          LeadEventType.CREATED,
          doc,
          actor,
          note ? { initialNote: note, noteActivityId: noteActivityId.toString() } : {},
        ),
        session,
      );
    });
    leadsCreated.inc();
    this.logger.log({ event: 'lead.created', leadId: doc.id, by: actor.userId }, 'Lead created');
    return toLeadDto(doc.toObject(), actor, today);
  }

  async update(ctx: Ctx, id: string, dto: UpdateLeadDto): Promise<LeadDto> {
    const doc = await this.load(id);
    assertCanWork(doc, ctx.actor);
    assertVersion(doc.version, dto.version);
    const today = todayIst();

    if (dto.businessName !== undefined) {
      doc.businessName = singleLine(dto.businessName);
      doc.businessNameLower = doc.businessName.toLowerCase();
    }
    if (dto.area !== undefined) {
      doc.area = singleLine(dto.area);
      doc.areaKey = areaKey(dto.area);
    }
    if (dto.city !== undefined) doc.city = dto.city ? singleLine(dto.city) : null;
    if (dto.contact !== undefined) doc.contact = this.contact(dto.contact);
    if (dto.interests !== undefined) doc.interests = dto.interests;
    if (dto.nextFollowUpDate !== undefined) {
      if (doc.isClosed) throw AppException.rule('A closed lead has no follow-up date');
      doc.nextFollowUpDate = assertFollowUpDate(dto.nextFollowUpDate, today);
    }
    await this.leads.save(doc);
    return toLeadDto(doc.toObject(), ctx.actor, today);
  }

  async changeStage(ctx: Ctx, id: string, dto: ChangeStageDto): Promise<LeadDto> {
    const doc = await this.load(id);
    assertCanWork(doc, ctx.actor);
    assertVersion(doc.version, dto.version);
    const today = todayIst();
    const data = applyStageChange(doc, dto, today, new Date());
    await this.commit(doc, LeadEventType.STAGE_CHANGED, ctx.actor, data);
    stageChanges.inc({ stage: doc.stage });
    return toLeadDto(doc.toObject(), ctx.actor, today);
  }

  async reopen(ctx: Ctx, id: string, dto: ReopenLeadDto): Promise<LeadDto> {
    const doc = await this.load(id);
    if (doc.archived) throw AppException.rule('This lead is archived and can no longer be changed');
    assertVersion(doc.version, dto.version);
    const today = todayIst();
    const data = applyReopen(doc, dto, ctx.actor, today);
    await this.commit(doc, LeadEventType.REOPENED, ctx.actor, data);
    stageChanges.inc({ stage: doc.stage });
    return toLeadDto(doc.toObject(), ctx.actor, today);
  }

  async setAssignees(ctx: Ctx, id: string, dto: SetAssigneesDto): Promise<LeadDto> {
    const doc = await this.load(id);
    if (doc.archived) throw AppException.rule('This lead is archived and can no longer be changed');
    assertVersion(doc.version, dto.version);
    const next = await this.resolveAssignees(dto.assigneeIds, ctx);
    const diff = diffAssignees(doc.assignees, next);
    if (diff.added.length || diff.removed.length) {
      doc.assignees = next.map((a) => ({ userId: new Types.ObjectId(a.userId), name: a.name }));
      await this.commit(doc, LeadEventType.ASSIGNEES_CHANGED, ctx.actor, diff);
    }
    return toLeadDto(doc.toObject(), ctx.actor, todayIst());
  }

  async archive(ctx: Ctx, id: string, dto: ArchiveLeadDto): Promise<LeadDto> {
    const doc = await this.load(id);
    if (doc.archived) throw AppException.rule('This lead is already archived');
    assertVersion(doc.version, dto.version);
    doc.archived = true;
    doc.archivedAt = new Date();
    doc.archivedBy = { userId: new Types.ObjectId(ctx.actor.userId), name: ctx.actor.name };
    await this.commit(doc, LeadEventType.ARCHIVED, ctx.actor, {});
    return toLeadDto(doc.toObject(), ctx.actor, todayIst());
  }

  // ---- internal API (called by activity-service) ----

  async access(id: string, actor: Actor): Promise<LeadAccessDto> {
    const lead = await this.leads.findById(id);
    if (!lead) return { exists: false, archived: false, active: false, canWork: false };
    return {
      exists: true,
      archived: lead.archived,
      active: !lead.isClosed,
      canWork: canWork(lead, actor),
    };
  }

  /**
   * Records the latest activity on the lead and, optionally, the next follow-up date.
   * Idempotent on activityId; never moves `lastActivity` backwards in time.
   */
  async recordActivity(
    id: string,
    actor: Actor,
    body: ActivitySummaryRequest,
  ): Promise<ActivitySummaryResponse> {
    for (let attempt = 1; ; attempt++) {
      const doc = await this.load(id);
      try {
        if (doc.lastActivity?.activityId.toString() === body.activityId) {
          return { leadUpdated: true, version: doc.version };
        }
        const occurredAt = new Date(body.occurredAt);
        if (!doc.lastActivity || occurredAt >= doc.lastActivity.occurredAt) {
          doc.lastActivity = {
            activityId: new Types.ObjectId(body.activityId),
            type: body.type,
            summary: truncate(singleLine(body.summary), LIMITS.lastActivitySummary),
            occurredAt,
            byName: body.actor.name,
          };
        }
        if (body.nextFollowUpDate) {
          assertCanWork(doc, actor);
          if (doc.isClosed) throw AppException.rule('A closed lead has no follow-up date');
          doc.nextFollowUpDate = assertFollowUpDate(body.nextFollowUpDate, todayIst());
        }
        await this.leads.save(doc);
        return { leadUpdated: true, version: doc.version };
      } catch (err) {
        // Someone else saved the lead meanwhile: reload and apply again (no client version here).
        if (err instanceof MongooseError.VersionError && attempt < 3) continue;
        throw err;
      }
    }
  }

  // ---- helpers ----

  private async load(id: string): Promise<LeadDocument> {
    const doc = await this.leads.findDocById(id);
    if (!doc) throw AppException.notFound('Lead');
    return doc;
  }

  private async commit(
    doc: LeadDocument,
    type: LeadEventType,
    actor: Actor,
    data: LeadEventData,
  ): Promise<void> {
    await this.leads.transaction(async (session) => {
      await this.leads.save(doc, session);
      await this.outbox.add(this.event(type, doc, actor, data), session);
    });
    this.logger.log({ event: type, leadId: doc.id, by: actor.userId }, 'Lead changed');
  }

  private event(
    type: LeadEventType,
    doc: LeadDocument,
    actor: Actor,
    data: LeadEventData,
  ): LeadEvent {
    return {
      eventId: randomUUID(),
      type,
      leadId: doc.id as string,
      occurredAt: new Date().toISOString(),
      actor: { userId: actor.userId, name: actor.name },
      data,
    };
  }

  /** BR-5: name required; at least one of phone (Indian mobile) or email. */
  private contact(input: ContactInputDto): Contact {
    const phoneRaw = input.phone?.trim();
    const phone = phoneRaw ? normalizeIndianPhone(phoneRaw) : null;
    if (phoneRaw && !phone) {
      throw AppException.field(
        'contact.phone',
        'indianMobile',
        'contact.phone must be a 10-digit Indian mobile number',
      );
    }
    const email = input.email?.trim() || null;
    if (!phone && !email) {
      throw AppException.field(
        'contact',
        'phoneOrEmail',
        'Add at least a phone number or an email for the contact',
      );
    }
    return { name: singleLine(input.name), phone, email };
  }

  /** Assignees must be active Sales Reps or Managers; names come from identity-service. */
  private async resolveAssignees(
    ids: string[],
    ctx: Ctx,
  ): Promise<{ userId: string; name: string }[]> {
    const users = await this.identity.findUsers(ids, ctx.actor, ctx.requestId);
    const byId = new Map(users.map((u) => [u.id, u]));
    return ids.map((id) => {
      const user = byId.get(id);
      if (
        !user ||
        user.status !== UserStatus.ACTIVE ||
        ![Role.SALES_REP, Role.MANAGER].includes(user.role)
      ) {
        throw AppException.field(
          'assigneeIds',
          'assignable',
          `User ${id} is not an active Sales Rep or Manager`,
        );
      }
      return { userId: user.id, name: user.name };
    });
  }
}
