import { Types } from 'mongoose';
import { ActivityKind, ActivityMeta, ActivityType, LeadEvent, LeadEventType } from '../common';
import { NewActivity } from './activities.repository';

const SYSTEM_TYPE: Record<LeadEventType, ActivityType> = {
  [LeadEventType.CREATED]: ActivityType.CREATED,
  [LeadEventType.STAGE_CHANGED]: ActivityType.STAGE_CHANGED,
  [LeadEventType.REOPENED]: ActivityType.REOPENED,
  [LeadEventType.ASSIGNEES_CHANGED]: ActivityType.ASSIGNEES_CHANGED,
  [LeadEventType.ARCHIVED]: ActivityType.ARCHIVED,
};

/**
 * Turns one lead event into the timeline entries it produces: one SYSTEM entry, plus a PERSON
 * NOTE for a lead created with an initial note. Each carries a sourceEventId for idempotency.
 */
export function entriesForEvent(event: LeadEvent): NewActivity[] {
  const base = {
    leadId: new Types.ObjectId(event.leadId),
    occurredAt: new Date(event.occurredAt),
    actor: { userId: new Types.ObjectId(event.actor.userId), name: event.actor.name },
    nextFollowUpDateSet: null,
  };
  const { initialNote, noteActivityId, ...rest } = event.data;
  const meta: ActivityMeta = Object.fromEntries(
    Object.entries(rest).filter(([, v]) => v !== undefined),
  ) as ActivityMeta;

  const entries: NewActivity[] = [
    {
      ...base,
      kind: ActivityKind.SYSTEM,
      type: SYSTEM_TYPE[event.type],
      summary: '',
      meta: Object.keys(meta).length ? meta : null,
      sourceEventId: event.eventId,
    },
  ];

  if (event.type === LeadEventType.CREATED && initialNote) {
    entries.push({
      ...base,
      ...(noteActivityId ? { _id: new Types.ObjectId(noteActivityId) } : {}),
      // One millisecond later so the note sorts above "created the lead".
      occurredAt: new Date(base.occurredAt.getTime() + 1),
      kind: ActivityKind.PERSON,
      type: ActivityType.NOTE,
      summary: initialNote,
      meta: null,
      sourceEventId: `${event.eventId}:note`,
    });
  }
  return entries;
}
