import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { InviteStatus, Role, UserRef } from '../common';
import { Invite } from './invite.schema';

@Injectable()
export class InvitesRepository {
  constructor(@InjectModel(Invite.name) private readonly model: Model<Invite>) {}

  findById(id: string): Promise<Invite | null> {
    return this.model.findById(id).lean<Invite>().exec();
  }

  findPendingByEmail(email: string, session?: ClientSession): Promise<Invite | null> {
    return this.model
      .findOne({ email, status: InviteStatus.PENDING })
      .session(session ?? null)
      .lean<Invite>()
      .exec();
  }

  async create(email: string, role: Role, invitedBy: UserRef): Promise<Invite> {
    const doc = await this.model.create({
      email,
      role,
      invitedBy: { userId: new Types.ObjectId(invitedBy.userId), name: invitedBy.name },
    });
    return doc.toObject();
  }

  async list(status: InviteStatus | undefined, page: number, limit: number) {
    const query: FilterQuery<Invite> = status ? { status } : {};
    const [items, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean<Invite[]>()
        .exec(),
      this.model.countDocuments(query).exec(),
    ]);
    return { items, total };
  }

  /** Changes only a still-pending invite; returns null if it is no longer pending. */
  updatePending(
    id: string,
    update: Partial<Invite>,
    session?: ClientSession,
  ): Promise<Invite | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, status: InviteStatus.PENDING },
        { $set: update },
        { new: true, runValidators: true, session },
      )
      .lean<Invite>()
      .exec();
  }
}
