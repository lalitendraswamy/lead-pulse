/**
 * Domain enums shared by every service and the web app.
 * Values are stored in MongoDB and sent over the API exactly as written here.
 */

export enum Role {
  EMPLOYEE = 'EMPLOYEE',
  SALES_REP = 'SALES_REP',
  MANAGER = 'MANAGER',
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  DEACTIVATED = 'DEACTIVATED',
}

export enum InviteStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  CANCELLED = 'CANCELLED',
}

/** Roles a Manager may pre-assign to an email before the person signs up. */
export const INVITABLE_ROLES = [Role.SALES_REP, Role.MANAGER] as const;

export enum RevokeReason {
  LOGOUT = 'LOGOUT',
  LOGOUT_ALL = 'LOGOUT_ALL',
  REUSE_DETECTED = 'REUSE_DETECTED',
  ROLE_CHANGED = 'ROLE_CHANGED',
  DEACTIVATED = 'DEACTIVATED',
}

export enum LeadStage {
  NEW_LEAD = 'NEW_LEAD',
  CONTACTED = 'CONTACTED',
  INTERESTED = 'INTERESTED',
  MEETING_SCHEDULED = 'MEETING_SCHEDULED',
  WON = 'WON',
  LOST = 'LOST',
}

export const ACTIVE_STAGES: readonly LeadStage[] = [
  LeadStage.NEW_LEAD,
  LeadStage.CONTACTED,
  LeadStage.INTERESTED,
  LeadStage.MEETING_SCHEDULED,
];

export const CLOSED_STAGES: readonly LeadStage[] = [LeadStage.WON, LeadStage.LOST];

export const isClosedStage = (stage: LeadStage): boolean => CLOSED_STAGES.includes(stage);

export enum Interest {
  EVENT_PROMOTION = 'EVENT_PROMOTION',
  DEALS_OFFERS = 'DEALS_OFFERS',
  MARKETPLACE_PRESENCE = 'MARKETPLACE_PRESENCE',
  BRAND_PARTNERSHIP = 'BRAND_PARTNERSHIP',
  OTHER = 'OTHER',
}

export enum FollowUpStatus {
  OVERDUE = 'OVERDUE',
  DUE_TODAY = 'DUE_TODAY',
  UPCOMING = 'UPCOMING',
  NONE = 'NONE',
}

export enum ActivityKind {
  PERSON = 'PERSON',
  SYSTEM = 'SYSTEM',
}

/** Activity types a person can log from the UI. */
export enum LoggedActivityType {
  CALL = 'CALL',
  MEETING = 'MEETING',
  EMAIL = 'EMAIL',
  WHATSAPP = 'WHATSAPP',
}

/** Every activity type stored in the timeline. */
export enum ActivityType {
  CALL = 'CALL',
  MEETING = 'MEETING',
  EMAIL = 'EMAIL',
  WHATSAPP = 'WHATSAPP',
  NOTE = 'NOTE',
  CREATED = 'CREATED',
  STAGE_CHANGED = 'STAGE_CHANGED',
  REOPENED = 'REOPENED',
  ASSIGNEES_CHANGED = 'ASSIGNEES_CHANGED',
  ARCHIVED = 'ARCHIVED',
}

export enum LeadEventType {
  CREATED = 'lead.created',
  STAGE_CHANGED = 'lead.stage_changed',
  REOPENED = 'lead.reopened',
  ASSIGNEES_CHANGED = 'lead.assignees_changed',
  ARCHIVED = 'lead.archived',
}

/** Names used as `iss` / `aud` in internal service tokens. */
export enum ServiceName {
  GATEWAY = 'api-gateway',
  IDENTITY = 'identity-service',
  LEAD = 'lead-service',
  ACTIVITY = 'activity-service',
}
