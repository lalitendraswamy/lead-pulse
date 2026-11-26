import { Types } from 'mongoose';
import { ActivityKind, ActivityType, LeadEvent, LeadEventType, LeadStage } from '../common';
import { entriesForEvent } from './event-mapper';

const event = (type: LeadEventType, data: LeadEvent['data']): LeadEvent => ({
  eventId: '0f6c8a2e-5d1b-4c3e-9a7f-2b8e4d6c1a90',
  type,
  leadId: new Types.ObjectId().toString(),
  occurredAt: '2026-11-26T06:15:00.000Z',
  actor: { userId: new Types.ObjectId().toString(), name: 'Priya S' },
  data,
});

describe('entriesForEvent', () => {
  it('maps a stage change to one SYSTEM entry with meta and the event id', () => {
    const [entry, ...rest] = entriesForEvent(
      event(LeadEventType.STAGE_CHANGED, {
        fromStage: LeadStage.CONTACTED,
        toStage: LeadStage.INTERESTED,
        nextFollowUpDate: '2026-11-29',
      }),
    );
    expect(rest).toHaveLength(0);
    expect(entry).toMatchObject({
      kind: ActivityKind.SYSTEM,
      type: ActivityType.STAGE_CHANGED,
      summary: '',
      meta: { fromStage: 'CONTACTED', toStage: 'INTERESTED', nextFollowUpDate: '2026-11-29' },
      sourceEventId: '0f6c8a2e-5d1b-4c3e-9a7f-2b8e4d6c1a90',
    });
  });

  it('adds a PERSON note entry for a lead created with a note, using the pre-generated id', () => {
    const noteId = new Types.ObjectId().toString();
    const entries = entriesForEvent(
      event(LeadEventType.CREATED, { initialNote: 'Wants weekend offers', noteActivityId: noteId }),
    );
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ type: ActivityType.CREATED, meta: null });
    expect(entries[1]).toMatchObject({
      kind: ActivityKind.PERSON,
      type: ActivityType.NOTE,
      summary: 'Wants weekend offers',
      sourceEventId: '0f6c8a2e-5d1b-4c3e-9a7f-2b8e4d6c1a90:note',
    });
    expect(entries[1]._id?.toString()).toBe(noteId);
    expect(entries[1].occurredAt.getTime()).toBeGreaterThan(entries[0].occurredAt.getTime());
  });

  it('keeps added and removed assignees in meta', () => {
    const [entry] = entriesForEvent(
      event(LeadEventType.ASSIGNEES_CHANGED, {
        added: [{ userId: 'a', name: 'Arjun M' }],
        removed: [],
      }),
    );
    expect(entry.meta).toEqual({ added: [{ userId: 'a', name: 'Arjun M' }], removed: [] });
  });
});
