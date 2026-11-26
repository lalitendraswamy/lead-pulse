import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';
import { LIMITS } from '../../common';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class SignupDto {
  @Transform(trim)
  @IsString()
  @Length(LIMITS.userName.min, LIMITS.userName.max)
  name: string;

  @Transform(lower)
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254)
  email: string;

  @IsString()
  @Length(LIMITS.password.min, LIMITS.password.max)
  @Matches(/[A-Za-z]/, { message: 'password must contain a letter' })
  @Matches(/\d/, { message: 'password must contain a digit' })
  password: string;
}

export class LoginDto {
  @Transform(lower)
  @IsEmail({}, { message: 'email must be a valid email address' })
  email: string;

  @IsString()
  @Length(1, LIMITS.password.max)
  password: string;
}
