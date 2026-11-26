import { Injectable, Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  Actor,
  AppException,
  AssignableUserDto,
  InternalUserDto,
  LIMITS,
  paged,
  Paged,
  RevokeReason,
  Role,
  UserDto,
  UserStatus,
} from '../common';
import { RefreshTokenService } from '../auth/refresh-token.service';
import { ListUsersQueryDto } from './dto/users.dto';
import { toAssignableDto, toInternalUserDto, toUserDto } from './user.mapper';
import { UsersRepository } from './users.repository';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  async list(query: ListUsersQueryDto): Promise<Paged<UserDto>> {
    const { items, total } = await this.users.list(
      { role: query.role, status: query.status, q: query.q },
      query.page,
      query.limit,
      query.sort,
    );
    return paged(items.map(toUserDto), total, query.page, query.limit);
  }

  async assignable(q?: string): Promise<AssignableUserDto[]> {
    return (await this.users.findAssignable(q)).map(toAssignableDto);
  }

  /** A role change ends every session of that user, so the next refresh carries the new role. */
  async changeRole(actor: Actor, userId: string, role: Role): Promise<UserDto> {
    if (actor.userId === userId) throw AppException.rule('You cannot change your own role');
    const user = await this.users.findById(userId);
    if (!user) throw AppException.notFound('User');
    if (user.role === role) return toUserDto(user);

    const updated = await this.users.updateById(userId, { role });
    await this.refreshTokens.revokeAllForUser(userId, RevokeReason.ROLE_CHANGED);
    this.logger.log(
      { event: 'user.role_changed', userId, from: user.role, to: role, by: actor.userId },
      'Role changed',
    );
    return toUserDto(updated!);
  }

  async changeStatus(actor: Actor, userId: string, status: UserStatus): Promise<UserDto> {
    if (actor.userId === userId)
      throw AppException.rule('You cannot deactivate or reactivate yourself');
    const user = await this.users.findById(userId);
    if (!user) throw AppException.notFound('User');
    if (user.status === status) return toUserDto(user);

    const updated = await this.users.updateById(userId, { status });
    if (status === UserStatus.DEACTIVATED) {
      await this.refreshTokens.revokeAllForUser(userId, RevokeReason.DEACTIVATED);
    }
    this.logger.log(
      { event: 'user.status_changed', userId, status, by: actor.userId },
      'Status changed',
    );
    return toUserDto(updated!);
  }

  async findForInternal(ids: string[]): Promise<InternalUserDto[]> {
    const valid = [...new Set(ids)].filter((id) => Types.ObjectId.isValid(id) && id.length === 24);
    if (valid.length > LIMITS.assignees.max) {
      throw AppException.field(
        'ids',
        'maxItems',
        `At most ${LIMITS.assignees.max} ids per request`,
      );
    }
    if (valid.length === 0) return [];
    return (await this.users.findManyByIds(valid)).map(toInternalUserDto);
  }
}
