/**
 * Lead business rules (BR-1 to BR-8 in the PRD) as pure functions over a lead's state.
 * No database, no HTTP: the service loads the lead, applies a rule, then saves.
 */
import {
  ACTIVE_STAGES,
  Actor,
  AppException,
  isClosedStage,
  isValidDateOnly,
  LeadEventData,
  LeadStage,
  LIMITS,
  Role,
} from '../common';

export interface RuleLead {
  stage: LeadStage;
  isClosed: boolean;
  nextFollowUpDate: string | null;
  lostReason: string | null;
  closedAt: Date | null;
  archived: boolean;
  assignees: { userId: { toString(): string }; name: string }[];
}

export function isAssigned(lead: Pick<RuleLead, 'assignees'>, userId: string): boolean {
  return lead.assignees.some((a) => a.userId.toString() === userId);
}

/** Managers can work any lead; Reps only leads they are assigned to. Archived leads are read-only. */
export function canWork(lead: Pick<RuleLead, 'assignees' | 'archived'>, actor: Actor): boolean {
  if (lead.archived) return false;
  return (
    actor.role === Role.MANAGER || (actor.role === Role.SALES_REP && isAssigned(lead, actor.userId))
  );
}

export function assertCanWork(lead: Pick<RuleLead, 'assignees' | 'archived'>, actor: Actor): void {
  if (lead.archived) throw AppException.rule('This lead is archived and can no longer be changed');
  if (!canWork(lead, actor)) {
    throw AppException.notPermitted('Only assigned Sales Reps or a Manager can change this lead');
  }
}

/** BR-2: a follow-up date being set cannot be in the past (IST). */
export function assertFollowUpDate(
  date: string | undefined | null,
  today: string,
  field = 'nextFollowUpDate',
): string {
  if (!date) throw AppException.field(field, 'required', `${field} is required for an active lead`);
  if (!isValidDateOnly(date))
    throw AppException.field(field, 'isDate', `${field} must be a valid YYYY-MM-DD date`);
  if (date < today)
    throw AppException.field(field, 'notInPast', 'Next follow-up date cannot be in the past');
  return date;
}

export interface StageChange {
  stage: LeadStage;
  nextFollowUpDate?: string;
  lostReason?: string;
}

/**
 * BR-2 / BR-3: change stage on an active lead.
 * Active stages move freely and need a follow-up date; WON/LOST clear it; LOST needs a reason.
 * Closed leads are refused here: only a Manager reopens them (BR-4).
 */
export function applyStageChange(
  lead: RuleLead,
  change: StageChange,
  today: string,
  now: Date,
): LeadEventData {
  if (lead.isClosed) {
    throw AppException.rule('This lead is closed. A Manager can reopen it.');
  }
  const fromStage = lead.stage;
  if (change.stage === fromStage && !isClosedStage(change.stage)) {
    // Same active stage: only the follow-up date changes.
    lead.nextFollowUpDate = assertFollowUpDate(change.nextFollowUpDate, today);
    return { fromStage, toStage: change.stage, nextFollowUpDate: lead.nextFollowUpDate };
  }

  if (change.stage === LeadStage.WON) {
    lead.stage = LeadStage.WON;
    lead.nextFollowUpDate = null;
    lead.lostReason = null;
  } else if (change.stage === LeadStage.LOST) {
    const reason = change.lostReason?.trim();
    if (!reason)
      throw AppException.field(
        'lostReason',
        'required',
        'A reason is required when a lead is lost',
      );
    if (reason.length > LIMITS.lostReason.max) {
      throw AppException.field(
        'lostReason',
        'maxLength',
        `lostReason must be at most ${LIMITS.lostReason.max} characters`,
      );
    }
    lead.stage = LeadStage.LOST;
    lead.nextFollowUpDate = null;
    lead.lostReason = reason;
  } else {
    lead.stage = change.stage;
    lead.nextFollowUpDate = assertFollowUpDate(change.nextFollowUpDate, today);
  }

  lead.isClosed = isClosedStage(lead.stage);
  lead.closedAt = lead.isClosed ? now : null;
  return {
    fromStage,
    toStage: lead.stage,
    nextFollowUpDate: lead.nextFollowUpDate,
    ...(lead.lostReason && lead.stage === LeadStage.LOST ? { lostReason: lead.lostReason } : {}),
  };
}

/** BR-4: a Manager moves a WON or LOST lead back to an active stage with a new follow-up date. */
export function applyReopen(
  lead: RuleLead,
  change: { stage: LeadStage; nextFollowUpDate: string },
  actor: Actor,
  today: string,
): LeadEventData {
  if (actor.role !== Role.MANAGER) throw AppException.rule('Only a Manager can reopen a lead');
  if (!lead.isClosed) throw AppException.rule('Only a won or lost lead can be reopened');
  if (!ACTIVE_STAGES.includes(change.stage)) {
    throw AppException.field(
      'stage',
      'isActiveStage',
      'A lead can only be reopened to an active stage',
    );
  }
  const fromStage = lead.stage;
  lead.stage = change.stage;
  lead.isClosed = false;
  lead.closedAt = null;
  lead.lostReason = null;
  lead.nextFollowUpDate = assertFollowUpDate(change.nextFollowUpDate, today);
  return { fromStage, toStage: lead.stage, nextFollowUpDate: lead.nextFollowUpDate };
}

export interface AssigneeDiff {
  added: { userId: string; name: string }[];
  removed: { userId: string; name: string }[];
}

/** BR-6: 1-10 unique assignees. Returns who was added and removed. */
export function diffAssignees(
  current: { userId: { toString(): string }; name: string }[],
  next: { userId: string; name: string }[],
): AssigneeDiff {
  if (next.length < LIMITS.assignees.min)
    throw AppException.rule('A lead must keep at least one assigned Rep');
  if (next.length > LIMITS.assignees.max)
    throw AppException.rule(`A lead can have at most ${LIMITS.assignees.max} assignees`);
  if (new Set(next.map((a) => a.userId)).size !== next.length) {
    throw AppException.field('assigneeIds', 'unique', 'assigneeIds must not repeat');
  }
  const before = new Set(current.map((a) => a.userId.toString()));
  const after = new Set(next.map((a) => a.userId));
  return {
    added: next.filter((a) => !before.has(a.userId)),
    removed: current
      .filter((a) => !after.has(a.userId.toString()))
      .map((a) => ({ userId: a.userId.toString(), name: a.name })),
  };
}

/** Optimistic concurrency (BR-8): the client sends the version it read. */
export function assertVersion(current: number, sent: number): void {
  if (current !== sent) {
    throw AppException.staleVersion();
  }
}
