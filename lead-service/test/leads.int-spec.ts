import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import {
  addDays,
  AllExceptionsFilter,
  createValidationPipe,
  InternalTokenService,
  LeadEvent,
  LeadEventType,
  LeadStage,
  Role,
  ServiceName,
  todayIst,
  UserStatus,
} from '../src/common';
import { AppModule } from '../src/app.module';
import { ActivityClient, IdentityClient } from '../src/clients/clients';
import { loadLeadConfig } from '../src/config/config';
import { OutboxDispatcher } from '../src/outbox/outbox.dispatcher';
import { OutboxRecord, OutboxStatus } from '../src/outbox/outbox.schema';

/**
 * lead-service over HTTP against an in-memory MongoDB replica set.
 * identity-service and activity-service are replaced with in-process fakes.
 */
describe('lead-service (integration)', () => {
  let mongo: MongoMemoryReplSet;
  let app: INestApplication;
  let gateway: InternalTokenService;
  let activityService: InternalTokenService;
  const delivered: LeadEvent[] = [];
  const secret = 's'.repeat(48);

  const users = {
    priya: { userId: new Types.ObjectId().toString(), role: Role.SALES_REP, name: 'Priya S' },
    arjun: { userId: new Types.ObjectId().toString(), role: Role.SALES_REP, name: 'Arjun M' },
    manager: { userId: new Types.ObjectId().toString(), role: Role.MANAGER, name: 'Lallu' },
    meera: { userId: new Types.ObjectId().toString(), role: Role.EMPLOYEE, name: 'Meera V' },
  };
  type Who = keyof typeof users;
  const as = (who: Who) => `Bearer ${gateway.sign(ServiceName.LEAD, users[who])}`;
  const today = todayIst();
  const tomorrow = addDays(today, 1);

  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    const config = loadLeadConfig({
      NODE_ENV: 'test',
      PORT: '3002',
      LOG_LEVEL: 'silent',
      MONGO_URI: mongo.getUri(),
      MONGO_DB_NAME: 'leadpulse_test',
      INTERNAL_JWT_SECRET: secret,
      IDENTITY_SERVICE_URL: 'http://127.0.0.1:1',
      ACTIVITY_SERVICE_URL: 'http://127.0.0.1:1',
      OUTBOX_POLL_MS: '0',
    });
    const fakeIdentity = {
      findUsers: async (ids: string[]) =>
        Object.values(users)
          .filter((u) => ids.includes(u.userId))
          .map((u) => ({ id: u.userId, name: u.name, role: u.role, status: UserStatus.ACTIVE })),
    };
    const fakeActivity = { deliver: async (e: LeadEvent) => delivered.push(e) };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(config)] })
      .overrideProvider(IdentityClient)
      .useValue(fakeIdentity)
      .overrideProvider(ActivityClient)
      .useValue(fakeActivity)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(createValidationPipe());
    await app.init();
    gateway = new InternalTokenService({ self: ServiceName.GATEWAY, secret });
    activityService = new InternalTokenService({ self: ServiceName.ACTIVITY, secret });
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  const http = () => request(app.getHttpServer());
  const bakery = {
    businessName: 'Anna Nagar Bakery',
    area: 'Anna Nagar',
    city: 'Chennai',
    contact: { name: 'Ravi K', phone: '98765 43210' },
    interests: ['DEALS_OFFERS', 'EVENT_PROMOTION'],
    nextFollowUpDate: tomorrow,
    initialNote: 'Wants to promote weekend offers',
  };
  let leadId: string;
  let version: number;

  it('lets a Rep create a lead assigned to themselves, with an outbox event', async () => {
    const res = await http().post('/leads').set('authorization', as('priya')).send(bakery);
    expect(res.status).toBe(201);
    expect(res.body.contact.phone).toBe('+919876543210');
    expect(res.body.assignees).toEqual([{ userId: users.priya.userId, name: 'Priya S' }]);
    expect(res.body.followUpStatus).toBe('UPCOMING');
    expect(res.body.canWork).toBe(true);
    leadId = res.body.id;
    version = res.body.version;

    const outbox = app.get<Model<OutboxRecord>>(getModelToken(OutboxRecord.name));
    const records = await outbox.find({ leadId }).lean();
    expect(records).toHaveLength(1);
    expect(records[0].payload.data.initialNote).toBe('Wants to promote weekend offers');
  });

  it('validates input with field-level details', async () => {
    const res = await http()
      .post('/leads')
      .set('authorization', as('priya'))
      .send({
        ...bakery,
        contact: { name: 'R' },
        interests: [],
        nextFollowUpDate: '2020-01-01',
        hack: { $gt: '' },
      });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['interests', 'hack']));
  });

  it('refuses a Rep assigning someone else', async () => {
    const res = await http()
      .post('/leads')
      .set('authorization', as('priya'))
      .send({ ...bakery, assigneeIds: [users.arjun.userId] });
    expect(res.status).toBe(403);
  });

  it('lets another Rep read but not change the lead; Employees cannot read it', async () => {
    const read = await http().get(`/leads/${leadId}`).set('authorization', as('arjun'));
    expect(read.status).toBe(200);
    expect(read.body.canWork).toBe(false);

    const write = await http()
      .patch(`/leads/${leadId}/stage`)
      .set('authorization', as('arjun'))
      .send({ version, stage: 'CONTACTED', nextFollowUpDate: tomorrow });
    expect(write.status).toBe(403);

    const employee = await http().get(`/leads/${leadId}`).set('authorization', as('meera'));
    expect(employee.status).toBe(403);
  });

  it('changes stage, writes an event and rejects a stale version', async () => {
    const res = await http()
      .patch(`/leads/${leadId}/stage`)
      .set('authorization', as('priya'))
      .send({ version, stage: 'INTERESTED', nextFollowUpDate: addDays(today, 3) });
    expect(res.status).toBe(200);
    expect(res.body.stage).toBe(LeadStage.INTERESTED);

    const stale = await http()
      .patch(`/leads/${leadId}`)
      .set('authorization', as('priya'))
      .send({ version, city: 'Chennai Metro' });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('CONFLICT');
    version = res.body.version;
  });

  it('needs a reason for LOST and only a Manager can reopen', async () => {
    const noReason = await http()
      .patch(`/leads/${leadId}/stage`)
      .set('authorization', as('priya'))
      .send({ version, stage: 'LOST' });
    expect(noReason.status).toBe(400);

    const lost = await http()
      .patch(`/leads/${leadId}/stage`)
      .set('authorization', as('priya'))
      .send({ version, stage: 'LOST', lostReason: 'No budget this quarter' });
    expect(lost.body).toMatchObject({
      stage: 'LOST',
      nextFollowUpDate: null,
      followUpStatus: 'NONE',
    });
    version = lost.body.version;

    const repReopen = await http()
      .post(`/leads/${leadId}/reopen`)
      .set('authorization', as('priya'))
      .send({ version, stage: 'CONTACTED', nextFollowUpDate: tomorrow });
    expect(repReopen.status).toBe(403);

    const reopened = await http()
      .post(`/leads/${leadId}/reopen`)
      .set('authorization', as('manager'))
      .send({ version, stage: 'CONTACTED', nextFollowUpDate: tomorrow });
    expect(reopened.status).toBe(200);
    expect(reopened.body.stage).toBe('CONTACTED');
    version = reopened.body.version;
  });

  it('lets a Manager add a second Rep, who can then work the lead', async () => {
    const res = await http()
      .put(`/leads/${leadId}/assignees`)
      .set('authorization', as('manager'))
      .send({ version, assigneeIds: [users.priya.userId, users.arjun.userId] });
    expect(res.status).toBe(200);
    expect(res.body.assignees).toHaveLength(2);
    const asArjun = await http().get(`/leads/${leadId}`).set('authorization', as('arjun'));
    expect(asArjun.body.canWork).toBe(true);
    version = res.body.version;
  });

  it('shows the lead on the follow-up dashboard of each assigned Rep', async () => {
    const dash = await http().get('/dashboard/follow-ups').set('authorization', as('arjun'));
    expect(dash.status).toBe(200);
    expect(dash.body.upcoming.items.map((l: { id: string }) => l.id)).toContain(leadId);
    // Summaries never carry the contact email.
    expect(dash.body.upcoming.items[0].contact.email).toBeUndefined();
  });

  it('serves the overview to Employees with no contact data', async () => {
    const res = await http().get('/overview').set('authorization', as('meera'));
    expect(res.status).toBe(200);
    expect(res.body.totals.all).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(res.body)).not.toContain('Ravi');
  });

  it('answers activity-service access checks and records the latest activity idempotently', async () => {
    const asActivity = (who: Who) => `Bearer ${activityService.sign(ServiceName.LEAD, users[who])}`;
    const access = await http()
      .get(`/internal/leads/${leadId}/access`)
      .set('authorization', asActivity('priya'));
    expect(access.body).toEqual({ exists: true, archived: false, active: true, canWork: true });

    const fromGateway = await http()
      .get(`/internal/leads/${leadId}/access`)
      .set('authorization', as('priya'));
    expect(fromGateway.status).toBe(403);

    const body = {
      activityId: new Types.ObjectId().toString(),
      type: 'CALL',
      summary: 'Owner keen, wants pricing',
      occurredAt: new Date().toISOString(),
      actor: { userId: users.priya.userId, name: 'Priya S' },
      nextFollowUpDate: addDays(today, 2),
    };
    const first = await http()
      .post(`/internal/leads/${leadId}/activity-summary`)
      .set('authorization', asActivity('priya'))
      .send(body);
    expect(first.status).toBe(200);
    const again = await http()
      .post(`/internal/leads/${leadId}/activity-summary`)
      .set('authorization', asActivity('priya'))
      .send(body);
    expect(again.body.version).toBe(first.body.version);

    const lead = await http().get(`/leads/${leadId}`).set('authorization', as('priya'));
    expect(lead.body.lastActivity.summary).toBe('Owner keen, wants pricing');
    expect(lead.body.nextFollowUpDate).toBe(addDays(today, 2));
  });

  it('delivers outbox events and marks them sent', async () => {
    const dispatcher = app.get(OutboxDispatcher);
    while ((await dispatcher.tick()) > 0);
    expect(delivered.map((e) => e.type)).toEqual(
      expect.arrayContaining([
        LeadEventType.CREATED,
        LeadEventType.STAGE_CHANGED,
        LeadEventType.REOPENED,
        LeadEventType.ASSIGNEES_CHANGED,
      ]),
    );
    const outbox = app.get<Model<OutboxRecord>>(getModelToken(OutboxRecord.name));
    expect(await outbox.countDocuments({ status: OutboxStatus.PENDING })).toBe(0);
  });
});
