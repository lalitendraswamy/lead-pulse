import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsIn, IsOptional, MaxLength } from 'class-validator';
import { InviteStatus, PageQueryDto, Role } from '../common';

const INVITABLE = [Role.SALES_REP, Role.MANAGER];

export class CreateInviteDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254)
  email: string;

  @IsIn(INVITABLE, { message: 'role must be SALES_REP or MANAGER' })
  role: Role;
}

export class UpdateInviteDto {
  @IsIn(INVITABLE, { message: 'role must be SALES_REP or MANAGER' })
  role: Role;
}

export class ListInvitesQueryDto extends PageQueryDto {
  @IsOptional()
  @IsEnum(InviteStatus)
  status?: InviteStatus;
}
