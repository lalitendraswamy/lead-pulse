import { Injectable, Logger } from '@nestjs/common';
import { Actor, AppException, InviteDto, InviteStatus, paged, Paged, Role } from '../common';
import { AuthService } from '../auth/auth.service';
import { UsersRepository } from '../users/users.repository';
import { ListInvitesQueryDto } from './invites.dto';
import { Invite } from './invite.schema';
import { InvitesRepository } from './invites.repository';

export function toInviteDto(invite: Invite): InviteDto {
  return {
    id: invite._id.toString(),
    email: invite.email,
    role: invite.role,
    status: invite.status,
    invitedBy: { userId: invite.invitedBy.userId.toString(), name: invite.invitedBy.name },
    acceptedAt: invite.acceptedAt?.toISOString() ?? null,
    cancelledAt: invite.cancelledAt?.toISOString() ?? null,
    createdAt: invite.createdAt.toISOString(),
  };
}

/** Pre-assigned roles: applied when someone signs up with the invited email. */
@Injectable()
export class InvitesService {
  private readonly logger = new Logger(InvitesService.name);

  constructor(
    private readonly invites: InvitesRepository,
    private readonly users: UsersRepository,
    private readonly auth: AuthService,
  ) {}

  async list(query: ListInvitesQueryDto): Promise<Paged<InviteDto>> {
    const { items, total } = await this.invites.list(query.status, query.page, query.limit);
    return paged(items.map(toInviteDto), total, query.page, query.limit);
  }

  async create(actor: Actor, email: string, role: Role): Promise<InviteDto> {
    this.auth.assertAllowedDomain(email);
    if (await this.users.findByEmail(email)) {
      throw AppException.conflict(
        'This person already has an account; change their role from the Team list',
      );
    }
    if (await this.invites.findPendingByEmail(email)) {
      throw AppException.conflict('A pending invite already exists for this email');
    }
    const invite = await this.invites.create(email, role, {
      userId: actor.userId,
      name: actor.name,
    });
    this.logger.log(
      { event: 'invite.created', inviteId: invite._id.toString(), role, by: actor.userId },
      'Invite created',
    );
    return toInviteDto(invite);
  }

  async changeRole(id: string, role: Role): Promise<InviteDto> {
    const updated = await this.invites.updatePending(id, { role });
    return toInviteDto(updated ?? (await this.notPending(id)));
  }

  async cancel(id: string): Promise<void> {
    const updated = await this.invites.updatePending(id, {
      status: InviteStatus.CANCELLED,
      cancelledAt: new Date(),
    });
    if (!updated) await this.notPending(id);
  }

  private async notPending(id: string): Promise<never> {
    const existing = await this.invites.findById(id);
    if (!existing) throw AppException.notFound('Invite');
    throw AppException.rule(`This invite is already ${existing.status.toLowerCase()}`);
  }
}
