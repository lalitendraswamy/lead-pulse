import { Actor, followUpStatus, LeadDto, LeadSummaryDto, UserRef } from '../common';
import { canWork } from './lead.rules';
import { Lead, UserSnapshot } from './lead.schema';

const ref = (u: UserSnapshot): UserRef => ({ userId: u.userId.toString(), name: u.name });

export function toLeadDto(lead: Lead, actor: Actor, today: string): LeadDto {
  return {
    id: lead._id.toString(),
    businessName: lead.businessName,
    area: lead.area,
    city: lead.city ?? null,
    contact: {
      name: lead.contact.name,
      phone: lead.contact.phone ?? null,
      email: lead.contact.email ?? null,
    },
    interests: lead.interests,
    stage: lead.stage,
    nextFollowUpDate: lead.nextFollowUpDate ?? null,
    followUpStatus: followUpStatus(lead.nextFollowUpDate, lead.isClosed, today),
    lostReason: lead.lostReason ?? null,
    closedAt: lead.closedAt?.toISOString() ?? null,
    assignees: lead.assignees.map(ref),
    createdBy: ref(lead.createdBy),
    lastActivity: lead.lastActivity
      ? {
          activityId: lead.lastActivity.activityId.toString(),
          type: lead.lastActivity.type,
          summary: lead.lastActivity.summary,
          occurredAt: lead.lastActivity.occurredAt.toISOString(),
          byName: lead.lastActivity.byName,
        }
      : null,
    archived: lead.archived,
    canWork: canWork(lead, actor),
    version: lead.version,
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  };
}

/** List rows and board cards: no contact email, no lost reason. */
export function toLeadSummary(lead: Lead, actor: Actor, today: string): LeadSummaryDto {
  const { contact, lostReason: _lostReason, ...rest } = toLeadDto(lead, actor, today);
  return { ...rest, contact: { name: contact.name, phone: contact.phone } };
}
