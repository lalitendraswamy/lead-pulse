import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsMongoId,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ActivityKind, LeadEventType, LeadStage, LIMITS, LoggedActivityType } from '../../common';

export class CreateActivityDto {
  @IsIn(Object.values(LoggedActivityType), {
    message: 'type must be CALL, MEETING, EMAIL or WHATSAPP',
  })
  type: LoggedActivityType;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(LIMITS.activitySummary.min, LIMITS.activitySummary.max)
  summary: string;

  /** Defaults to now; not in the future and not older than 30 days. */
  @IsOptional()
  @IsDateString({}, { message: 'occurredAt must be an ISO 8601 timestamp' })
  occurredAt?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'nextFollowUpDate must be a date in YYYY-MM-DD format',
  })
  nextFollowUpDate?: string;
}

export class TimelineQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIMITS.page.maxLimit)
  limit: number = LIMITS.page.defaultLimit;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @IsOptional()
  @IsEnum(ActivityKind)
  kind?: ActivityKind;
}

class EventActorDto {
  @IsMongoId()
  userId: string;

  @IsString()
  @Length(1, 80)
  name: string;
}

class UserRefDto extends EventActorDto {}

class EventDataDto {
  @IsOptional()
  @IsString()
  @MaxLength(LIMITS.initialNote.max)
  initialNote?: string;

  @IsOptional()
  @IsMongoId()
  noteActivityId?: string;

  @IsOptional()
  @IsEnum(LeadStage)
  fromStage?: LeadStage;

  @IsOptional()
  @IsEnum(LeadStage)
  toStage?: LeadStage;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  nextFollowUpDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(LIMITS.lostReason.max)
  lostReason?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UserRefDto)
  added?: UserRefDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UserRefDto)
  removed?: UserRefDto[];
}

/** Envelope delivered by lead-service's outbox. */
export class LeadEventDto {
  @IsUUID()
  eventId: string;

  @IsEnum(LeadEventType)
  type: LeadEventType;

  @IsMongoId()
  leadId: string;

  @IsDateString()
  occurredAt: string;

  @ValidateNested()
  @Type(() => EventActorDto)
  actor: EventActorDto;

  @IsObject()
  @ValidateNested()
  @Type(() => EventDataDto)
  data: EventDataDto;
}
