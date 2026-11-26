import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { ActivityKind, TimelineCursor } from '../common';
import { Activity } from './activity.schema';

export type NewActivity = Omit<Activity, '_id' | 'createdAt'> & { _id?: Types.ObjectId };

/** Insert and read only: the repository exposes no update or delete. */
@Injectable()
export class ActivitiesRepository {
  constructor(@InjectModel(Activity.name) private readonly model: Model<Activity>) {}

  async insert(data: NewActivity): Promise<Activity> {
    const doc = await this.model.create(data);
    return doc.toObject();
  }

  /** Inserts an event-sourced entry; returns false if this event was already stored. */
  async insertOnce(data: NewActivity): Promise<boolean> {
    try {
      await this.model.create(data);
      return true;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) return false;
      throw err;
    }
  }

  /** Newest first, keyset pagination on (occurredAt, _id). Fetches one extra row to know if more exist. */
  page(
    leadId: string,
    limit: number,
    cursor?: TimelineCursor,
    kind?: ActivityKind,
  ): Promise<Activity[]> {
    const query: FilterQuery<Activity> = { leadId: new Types.ObjectId(leadId) };
    if (kind) query.kind = kind;
    if (cursor) {
      const at = new Date(cursor.occurredAt);
      const id = new Types.ObjectId(cursor.id);
      query.$or = [{ occurredAt: { $lt: at } }, { occurredAt: at, _id: { $lt: id } }];
    }
    return this.model
      .find(query)
      .sort({ occurredAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean<Activity[]>()
      .exec();
  }
}
