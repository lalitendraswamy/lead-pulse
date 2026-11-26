/**
 * API shapes as the browser sees them, matching the services' response DTOs.
 * Plain string unions: the web app has no dependency on any backend code.
 */
export type Role = 'EMPLOYEE' | 'SALES_REP' | 'MANAGER';
export type UserStatus = 'ACTIVE' | 'DEACTIVATED';
export type InviteStatus = 'PENDING' | 'ACCEPTED' | 'CANCELLED';
export type LeadStage =
  'NEW_LEAD' | 'CONTACTED' | 'INTERESTED' | 'MEETING_SCHEDULED' | 'WON' | 'LOST';
export type Interest =
  'EVENT_PROMOTION' | 'DEALS_OFFERS' | 'MARKETPLACE_PRESENCE' | 'BRAND_PARTNERSHIP' | 'OTHER';
export type FollowUpStatus = 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING' | 'NONE';
export type LoggedActivityType = 'CALL' | 'MEETING' | 'EMAIL' | 'WHATSAPP';
export type ActivityType =
  | LoggedActivityType
  | 'NOTE'
  | 'CREATED'
  | 'STAGE_CHANGED'
  | 'REOPENED'
  | 'ASSIGNEES_CHANGED'
  | 'ARCHIVED';

export interface UserRef {
  userId: string;
  name: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AssignableUser {
  id: string;
  name: string;
  role: Role;
}

export interface Invite {
  id: string;
  email: string;
  role: Role;
  status: InviteStatus;
  invitedBy: UserRef;
  acceptedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: User;
}

export interface Contact {
  name: string;
  phone: string | null;
  email?: string | null;
}

export interface Lead {
  id: string;
  businessName: string;
  area: string;
  city: string | null;
  contact: Contact;
  interests: Interest[];
  stage: LeadStage;
  nextFollowUpDate: string | null;
  followUpStatus: FollowUpStatus;
  lostReason?: string | null;
  closedAt: string | null;
  assignees: UserRef[];
  createdBy: UserRef;
  lastActivity: {
    activityId: string;
    type: ActivityType;
    summary: string;
    occurredAt: string;
    byName: string;
  } | null;
  archived: boolean;
  canWork: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Paged<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface CursorPage<T> {
  data: T[];
  meta: { nextCursor: string | null; hasMore: boolean };
}

export interface FollowUpSection {
  total: number;
  items: Lead[];
}

export interface FollowUps {
  today: string;
  overdue: FollowUpSection;
  dueToday: FollowUpSection;
  upcoming: FollowUpSection;
}

export interface Board {
  columns: { stage: LeadStage; total: number; items: Lead[] }[];
}

export interface Overview {
  totals: { all: number; active: number; won: number; lost: number };
  wonThisMonth: number;
  byStage: { stage: LeadStage; count: number }[];
  byArea: { area: string; count: number }[];
  byInterest: { interest: Interest; count: number }[];
}

export interface Activity {
  id: string;
  leadId: string;
  kind: 'PERSON' | 'SYSTEM';
  type: ActivityType;
  summary: string;
  occurredAt: string;
  actor: UserRef;
  meta: {
    fromStage?: LeadStage;
    toStage?: LeadStage;
    nextFollowUpDate?: string | null;
    lostReason?: string;
    added?: UserRef[];
    removed?: UserRef[];
  } | null;
  nextFollowUpDateSet: string | null;
  createdAt: string;
  leadUpdated?: boolean;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: { field: string; rule: string; message?: string }[];
    requestId?: string;
  };
}

export interface LeadInput {
  businessName: string;
  area: string;
  city?: string;
  contact: { name: string; phone?: string; email?: string };
  interests: Interest[];
  stage?: LeadStage;
  nextFollowUpDate?: string;
  assigneeIds?: string[];
  initialNote?: string;
}

export interface LeadFilters {
  stage?: LeadStage[];
  area?: string;
  interest?: Interest[];
  assigneeId?: string;
  q?: string;
  includeArchived?: boolean;
}
