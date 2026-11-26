import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, FilterQuery, Model, Types } from 'mongoose';
import { areaKey, escapeRegex, Interest, LeadStage } from '../common';
import { Lead, LeadDocument } from './lead.schema';
import { LeadSort } from './dto/lead.dto';

/**
 * Case-insensitive "contains" match on the business name: "bakery", "BAKERY" and "nagar bak" all
 * find "Anna Nagar Bakery". The stored `businessNameLower` is lowercase with single spaces, so the
 * search text is normalised the same way. User input is regex-escaped, so "a.b" or "(" match
 * literally and cannot form an expensive pattern.
 */
export function businessNameContains(q: string): { $regex: string } {
  const needle = q.trim().replace(/\s+/g, ' ').toLowerCase();
  return { $regex: escapeRegex(needle) };
}

export interface LeadFilter {
  stages?: LeadStage[];
  area?: string;
  interests?: Interest[];
  assigneeId?: string;
  q?: string;
  followUpFrom?: string;
  followUpTo?: string;
  includeArchived?: boolean;
}

const SORTS: Record<LeadSort, Record<string, 1 | -1>> = {
  '-updatedAt': { updatedAt: -1, _id: -1 },
  nextFollowUpDate: { isClosed: 1, nextFollowUpDate: 1, _id: 1 },
  businessName: { businessNameLower: 1, _id: 1 },
  '-createdAt': { createdAt: -1, _id: -1 },
};

/** All MongoDB access for `leads`. */
@Injectable()
export class LeadsRepository {
  constructor(
    @InjectModel(Lead.name) private readonly model: Model<Lead>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  /** Runs `fn` in a MongoDB transaction (lead write + outbox record commit together). */
  transaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
    return this.connection.transaction(fn);
  }

  newDocument(data: Partial<Lead>): LeadDocument {
    return new this.model(data);
  }

  findDocById(id: string): Promise<LeadDocument | null> {
    return this.model.findById(id).exec();
  }

  findById(id: string): Promise<Lead | null> {
    return this.model.findById(id).lean<Lead>().exec();
  }

  buildFilter(filter: LeadFilter): FilterQuery<Lead> {
    const query: FilterQuery<Lead> = {};
    if (!filter.includeArchived) query.archived = false;
    if (filter.stages?.length) query.stage = { $in: filter.stages };
    if (filter.area) query.areaKey = areaKey(filter.area);
    if (filter.interests?.length) query.interests = { $in: filter.interests };
    if (filter.assigneeId) query['assignees.userId'] = new Types.ObjectId(filter.assigneeId);
    if (filter.q) query.businessNameLower = businessNameContains(filter.q);
    if (filter.followUpFrom || filter.followUpTo) {
      query.nextFollowUpDate = {
        ...(filter.followUpFrom ? { $gte: filter.followUpFrom } : {}),
        ...(filter.followUpTo ? { $lte: filter.followUpTo } : {}),
      };
    }
    return query;
  }

  async list(filter: FilterQuery<Lead>, sort: LeadSort, skip: number, limit: number) {
    const [items, total] = await Promise.all([
      this.model.find(filter).sort(SORTS[sort]).skip(skip).limit(limit).lean<Lead[]>().exec(),
      this.model.countDocuments(filter).exec(),
    ]);
    return { items, total };
  }

  async section(filter: FilterQuery<Lead>, sort: Record<string, 1 | -1>, limit: number) {
    const [items, total] = await Promise.all([
      this.model.find(filter).sort(sort).limit(limit).lean<Lead[]>().exec(),
      this.model.countDocuments(filter).exec(),
    ]);
    return { items, total };
  }

  /** Counts for the company overview. Archived leads are excluded; no contact data is read. */
  async overview(monthStart: Date, monthEnd: Date) {
    const [result] = await this.model
      .aggregate<{
        byStage: { _id: LeadStage; count: number }[];
        byArea: { _id: string; area: string; count: number }[];
        byInterest: { _id: Interest; count: number }[];
        wonThisMonth: { count: number }[];
      }>([
        { $match: { archived: false } },
        {
          $facet: {
            byStage: [{ $group: { _id: '$stage', count: { $sum: 1 } } }],
            byArea: [
              { $group: { _id: '$areaKey', area: { $first: '$area' }, count: { $sum: 1 } } },
              { $sort: { count: -1, _id: 1 } },
              { $limit: 10 },
            ],
            byInterest: [
              { $unwind: '$interests' },
              { $group: { _id: '$interests', count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
            wonThisMonth: [
              { $match: { stage: LeadStage.WON, closedAt: { $gte: monthStart, $lt: monthEnd } } },
              { $count: 'count' },
            ],
          },
        },
      ])
      .exec();
    return result;
  }

  async save(doc: LeadDocument, session?: ClientSession): Promise<LeadDocument> {
    return doc.save({ session });
  }
}
