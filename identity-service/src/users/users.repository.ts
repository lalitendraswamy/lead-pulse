import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { escapeRegex, Role, UserStatus } from '../common';
import { User } from './user.schema';

export interface UserListFilter {
  role?: Role;
  status?: UserStatus;
  q?: string;
}

/** All MongoDB access for `users`. Services never touch the model directly. */
@Injectable()
export class UsersRepository {
  constructor(@InjectModel(User.name) private readonly model: Model<User>) {}

  findById(id: string): Promise<User | null> {
    return this.model.findById(id).lean<User>().exec();
  }

  findByEmail(email: string): Promise<User | null> {
    return this.model.findOne({ email }).lean<User>().exec();
  }

  findByEmailWithPassword(email: string): Promise<(User & { passwordHash: string }) | null> {
    return this.model
      .findOne({ email })
      .select('+passwordHash')
      .lean<User & { passwordHash: string }>()
      .exec();
  }

  async create(
    data: Pick<User, 'name' | 'email' | 'passwordHash' | 'role'> &
      Partial<Pick<User, 'inviteId' | 'isSeed'>>,
    session?: ClientSession,
  ): Promise<User> {
    const [doc] = await this.model.create([data], { session });
    return doc.toObject();
  }

  async list(
    filter: UserListFilter,
    page: number,
    limit: number,
    sort: string,
  ): Promise<{ items: User[]; total: number }> {
    const query: FilterQuery<User> = {};
    if (filter.role) query.role = filter.role;
    if (filter.status) query.status = filter.status;
    if (filter.q) {
      const re = new RegExp(escapeRegex(filter.q), 'i');
      query.$or = [{ name: re }, { email: re }];
    }
    const sortSpec: Record<string, 1 | -1> =
      sort === 'name' ? { name: 1, _id: 1 } : { createdAt: -1, _id: -1 };
    const [items, total] = await Promise.all([
      this.model
        .find(query)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean<User[]>()
        .exec(),
      this.model.countDocuments(query).exec(),
    ]);
    return { items, total };
  }

  findAssignable(q?: string): Promise<User[]> {
    const query: FilterQuery<User> = {
      status: UserStatus.ACTIVE,
      role: { $in: [Role.SALES_REP, Role.MANAGER] },
    };
    if (q) query.name = new RegExp(escapeRegex(q), 'i');
    return this.model.find(query).sort({ name: 1 }).limit(100).lean<User[]>().exec();
  }

  findManyByIds(ids: string[]): Promise<User[]> {
    return this.model
      .find({ _id: { $in: ids.map((id) => new Types.ObjectId(id)) } })
      .lean<User[]>()
      .exec();
  }

  updateById(
    id: string,
    update: Partial<Pick<User, 'role' | 'status' | 'lastLoginAt'>>,
  ): Promise<User | null> {
    return this.model
      .findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true })
      .lean<User>()
      .exec();
  }

  countManagers(): Promise<number> {
    return this.model.countDocuments({ role: Role.MANAGER, status: UserStatus.ACTIVE }).exec();
  }
}
