import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { ActivitySummaryRequest, ActivityType, LIMITS } from '../../common';

class UserRefDto {
  @IsMongoId()
  userId: string;

  @IsString()
  @Length(1, 80)
  name: string;
}

export class ActivitySummaryDto implements ActivitySummaryRequest {
  @IsMongoId()
  activityId: string;

  @IsEnum(ActivityType)
  type: ActivityType;

  @IsString()
  @Length(0, LIMITS.activitySummary.max)
  summary: string;

  @IsDateString()
  occurredAt: string;

  @ValidateNested()
  @Type(() => UserRefDto)
  actor: UserRefDto;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  nextFollowUpDate?: string;
}
