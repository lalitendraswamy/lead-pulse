import { AssignableUserDto, InternalUserDto, UserDto } from '../common';
import { User } from './user.schema';

export function toUserDto(user: User): UserDto {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toAssignableDto(user: User): AssignableUserDto {
  return { id: user._id.toString(), name: user.name, role: user.role };
}

export function toInternalUserDto(user: User): InternalUserDto {
  return { id: user._id.toString(), name: user.name, role: user.role, status: user.status };
}
