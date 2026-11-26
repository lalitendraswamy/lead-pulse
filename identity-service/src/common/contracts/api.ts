/**
 * Response and event shapes shared by services and the web app.
 * These mirror the API & Database Design doc; change both together.
 */
import {
  ActivityKind,
  ActivityType,
  FollowUpStatus,
  Interest,
  InviteStatus,
  LeadEventType,
  LeadStage,
  Role,
  UserStatus,
} from '../constants/enums';

export interface UserRef {
  userId: string;
  name: string;
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AssignableUserDto {
  id: string;
  name: string;
  role: Role;
}

export interface InviteDto {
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
  user: UserDto;
}

export interface ContactDto {
  name: string;
  phone: string | null;
  email: string | null;
}

export interface LastActivityDto {
  activityId: string;
  type: ActivityType;
  summary: string;
  occurredAt: string;
  byName: string;
}

export interface LeadDto {
  id: string;
  businessName: string;
  area: string;
  city: string | null;
  contact: ContactDto;
  interests: Interest[];
  stage: LeadStage;
  nextFollowUpDate: string | null;
  followUpStatus: FollowUpStatus;
  lostReason: string | null;
  closedAt: string | null;
  assignees: UserRef[];
  createdBy: UserRef;
  lastActivity: LastActivityDto | null;
  archived: boolean;
  canWork: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** List rows and board cards omit contact email and lost reason. */
export type LeadSummaryDto = Omit<LeadDto, 'contact' | 'lostReason'> & {
  contact: Omit<ContactDto, 'email'>;
};

export interface FollowUpSection {
  total: number;
  items: LeadSummaryDto[];
}

export interface FollowUpsDto {
  today: string;
  overdue: FollowUpSection;
  dueToday: FollowUpSection;
  upcoming: FollowUpSection;
}

export interface BoardColumnDto {
  stage: LeadStage;
  total: number;
  items: LeadSummaryDto[];
}

export interface BoardDto {
  columns: BoardColumnDto[];
}

export interface OverviewDto {
  totals: { all: number; active: number; won: number; lost: number };
  wonThisMonth: number;
  byStage: { stage: LeadStage; count: number }[];
  byArea: { area: string; count: number }[];
  byInterest: { interest: Interest; count: number }[];
}

export interface ActivityMeta {
  fromStage?: LeadStage;
  toStage?: LeadStage;
  nextFollowUpDate?: string | null;
  lostReason?: string;
  added?: UserRef[];
  removed?: UserRef[];
}

export interface ActivityDto {
  id: string;
  leadId: string;
  kind: ActivityKind;
  type: ActivityType;
  summary: string;
  occurredAt: string;
  actor: UserRef;
  meta: ActivityMeta | null;
  nextFollowUpDateSet: string | null;
  createdAt: string;
}

export interface CreateActivityResponse extends ActivityDto {
  leadUpdated: boolean;
}

// ---- internal contracts ----

export interface InternalUserDto {
  id: string;
  name: string;
  role: Role;
  status: UserStatus;
}

export interface LeadAccessDto {
  exists: boolean;
  archived: boolean;
  active: boolean;
  canWork: boolean;
}

export interface ActivitySummaryRequest {
  activityId: string;
  type: ActivityType;
  summary: string;
  occurredAt: string;
  actor: UserRef;
  nextFollowUpDate?: string;
}

export interface ActivitySummaryResponse {
  leadUpdated: boolean;
  version: number;
}

export interface LeadEventData {
  initialNote?: string;
  /** Pre-generated id for the initial note's timeline entry, so the lead can show it as lastActivity. */
  noteActivityId?: string;
  fromStage?: LeadStage;
  toStage?: LeadStage;
  nextFollowUpDate?: string | null;
  lostReason?: string;
  added?: UserRef[];
  removed?: UserRef[];
}

export interface LeadEvent {
  eventId: string;
  type: LeadEventType;
  leadId: string;
  occurredAt: string;
  actor: UserRef;
  data: LeadEventData;
}
