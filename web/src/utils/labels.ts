import type { ActivityType, FollowUpStatus, Interest, LeadStage, Role } from '../services/types';

export const STAGES: LeadStage[] = [
  'NEW_LEAD',
  'CONTACTED',
  'INTERESTED',
  'MEETING_SCHEDULED',
  'WON',
  'LOST',
];
export const ACTIVE_STAGES: LeadStage[] = [
  'NEW_LEAD',
  'CONTACTED',
  'INTERESTED',
  'MEETING_SCHEDULED',
];
export const isClosed = (stage: LeadStage) => stage === 'WON' || stage === 'LOST';

export const STAGE_LABEL: Record<LeadStage, string> = {
  NEW_LEAD: 'New lead',
  CONTACTED: 'Contacted',
  INTERESTED: 'Interested',
  MEETING_SCHEDULED: 'Meeting scheduled',
  WON: 'Won',
  LOST: 'Lost',
};

export const STAGE_STYLE: Record<LeadStage, string> = {
  NEW_LEAD: 'bg-slate-100 text-slate-700',
  CONTACTED: 'bg-sky-100 text-sky-800',
  INTERESTED: 'bg-indigo-100 text-indigo-800',
  MEETING_SCHEDULED: 'bg-amber-100 text-amber-800',
  WON: 'bg-emerald-100 text-emerald-800',
  LOST: 'bg-zinc-200 text-zinc-700',
};

export const INTERESTS: Interest[] = [
  'EVENT_PROMOTION',
  'DEALS_OFFERS',
  'MARKETPLACE_PRESENCE',
  'BRAND_PARTNERSHIP',
  'OTHER',
];

export const INTEREST_LABEL: Record<Interest, string> = {
  EVENT_PROMOTION: 'Event promotion',
  DEALS_OFFERS: 'Deals & offers',
  MARKETPLACE_PRESENCE: 'Marketplace presence',
  BRAND_PARTNERSHIP: 'Brand partnership',
  OTHER: 'Other',
};

export const ROLE_LABEL: Record<Role, string> = {
  EMPLOYEE: 'Employee',
  SALES_REP: 'Sales Rep',
  MANAGER: 'Manager',
};

export const FOLLOW_UP_STYLE: Record<FollowUpStatus, string> = {
  OVERDUE: 'bg-red-100 text-red-700',
  DUE_TODAY: 'bg-amber-100 text-amber-800',
  UPCOMING: 'bg-brand-50 text-brand-700',
  NONE: 'bg-slate-100 text-slate-500',
};

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  CALL: 'Call',
  MEETING: 'Meeting',
  EMAIL: 'Email',
  WHATSAPP: 'WhatsApp',
  NOTE: 'Note',
  CREATED: 'Created',
  STAGE_CHANGED: 'Stage changed',
  REOPENED: 'Reopened',
  ASSIGNEES_CHANGED: 'Reps changed',
  ARCHIVED: 'Archived',
};
