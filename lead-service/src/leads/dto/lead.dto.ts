import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Interest, LeadStage, LIMITS } from '../../common';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const toArray = ({ value }: { value: unknown }) =>
  value === undefined ? undefined : Array.isArray(value) ? value : [value];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MSG = 'must be a date in YYYY-MM-DD format';

export class ContactInputDto {
  @Transform(trim)
  @IsString()
  @Length(LIMITS.contactName.min, LIMITS.contactName.max)
  name: string;

  /** Indian mobile; normalised to +91XXXXXXXXXX by the service. */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'contact.email must be a valid email address' })
  @MaxLength(254)
  email?: string;
}

export class CreateLeadDto {
  @Transform(trim)
  @IsString()
  @Length(LIMITS.businessName.min, LIMITS.businessName.max)
  businessName: string;

  @Transform(trim)
  @IsString()
  @Length(LIMITS.area.min, LIMITS.area.max)
  area: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(LIMITS.city.max)
  city?: string;

  @ValidateNested()
  @Type(() => ContactInputDto)
  contact: ContactInputDto;

  @IsArray()
  @ArrayMinSize(LIMITS.interests.min)
  @ArrayMaxSize(LIMITS.interests.max)
  @ArrayUnique()
  @IsEnum(Interest, { each: true })
  interests: Interest[];

  @IsOptional()
  @IsEnum(LeadStage)
  stage?: LeadStage;

  @IsOptional()
  @Matches(DATE, { message: `nextFollowUpDate ${DATE_MSG}` })
  nextFollowUpDate?: string;

  /** Manager only; a Rep is always the sole assignee of a lead they create. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(LIMITS.assignees.min)
  @ArrayMaxSize(LIMITS.assignees.max)
  @ArrayUnique()
  @IsMongoId({ each: true })
  assigneeIds?: string[];

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(LIMITS.initialNote.max)
  initialNote?: string;
}

/** Detail edits only; stage and assignees have their own endpoints. */
export class UpdateLeadDto {
  @IsInt()
  @Min(0)
  version: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(LIMITS.businessName.min, LIMITS.businessName.max)
  businessName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(LIMITS.area.min, LIMITS.area.max)
  area?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(LIMITS.city.max)
  city?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ContactInputDto)
  contact?: ContactInputDto;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(LIMITS.interests.min)
  @ArrayMaxSize(LIMITS.interests.max)
  @ArrayUnique()
  @IsEnum(Interest, { each: true })
  interests?: Interest[];

  @IsOptional()
  @Matches(DATE, { message: `nextFollowUpDate ${DATE_MSG}` })
  nextFollowUpDate?: string;
}

export class ChangeStageDto {
  @IsInt()
  @Min(0)
  version: number;

  @IsEnum(LeadStage)
  stage: LeadStage;

  @IsOptional()
  @Matches(DATE, { message: `nextFollowUpDate ${DATE_MSG}` })
  nextFollowUpDate?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(LIMITS.lostReason.max)
  lostReason?: string;
}

export class ReopenLeadDto {
  @IsInt()
  @Min(0)
  version: number;

  @IsEnum(LeadStage)
  stage: LeadStage;

  @Matches(DATE, { message: `nextFollowUpDate ${DATE_MSG}` })
  nextFollowUpDate: string;
}

export class SetAssigneesDto {
  @IsInt()
  @Min(0)
  version: number;

  @IsArray()
  @ArrayMinSize(LIMITS.assignees.min)
  @ArrayMaxSize(LIMITS.assignees.max)
  @ArrayUnique()
  @IsMongoId({ each: true })
  assigneeIds: string[];
}

export class ArchiveLeadDto {
  @IsInt()
  @Min(0)
  version: number;
}

export const LEAD_SORTS = ['-updatedAt', 'nextFollowUpDate', 'businessName', '-createdAt'] as const;
export type LeadSort = (typeof LEAD_SORTS)[number];

/** Filters shared by the list and the board. */
export class LeadFilterDto {
  @IsOptional()
  @Transform(toArray)
  @IsEnum(LeadStage, { each: true })
  stage?: LeadStage[];

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(LIMITS.area.max)
  area?: string;

  @IsOptional()
  @Transform(toArray)
  @IsEnum(Interest, { each: true })
  interest?: Interest[];

  /** A user id, or `me`. */
  @IsOptional()
  @Matches(/^(me|[a-f0-9]{24})$/, { message: 'assigneeId must be a user id or "me"' })
  assigneeId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(LIMITS.businessName.max)
  q?: string;

  @IsOptional()
  @Matches(DATE, { message: `followUpFrom ${DATE_MSG}` })
  followUpFrom?: string;

  @IsOptional()
  @Matches(DATE, { message: `followUpTo ${DATE_MSG}` })
  followUpTo?: string;

  /** Managers only; ignored for others. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeArchived?: boolean;
}

export class ListLeadsQueryDto extends LeadFilterDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIMITS.page.maxLimit)
  limit: number = LIMITS.page.defaultLimit;

  @IsOptional()
  @IsIn(LEAD_SORTS)
  sort: LeadSort = '-updatedAt';
}

export class BoardQueryDto extends LeadFilterDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIMITS.boardColumn.maxLimit)
  limitPerStage: number = LIMITS.boardColumn.defaultLimit;
}

export class FollowUpsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIMITS.dashboardSection.maxLimit)
  limit: number = LIMITS.dashboardSection.defaultLimit;

  /** Managers only: one Rep's follow-ups. */
  @IsOptional()
  @IsMongoId()
  assigneeId?: string;
}
