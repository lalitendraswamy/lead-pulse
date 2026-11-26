import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Types } from 'mongoose';
import request from 'supertest';
import {
  addDays,
  AllExceptionsFilter,
  createValidationPipe,
  InternalTokenService,
  LeadAccessDto,
  LeadEventType,
  Role,
  ServiceName,
  todayIst,
} from '../src/common';
import { AppModule } from '../src/app.module';
import { LeadClient } from '../src/clients/lead.client';
import { loadActivityConfig } from '../src/config/config';

describe('activity-service (integration)', () => {
  let mongo: MongoMemoryReplSet;
  let app: INestApplication;
  let gateway: InternalTokenService;
  let leadService: InternalTokenService;
  const secret = 'a'.repeat(48);
  const leadId = new Types.ObjectId().toString();
  const priya = { userId: new Types.ObjectId().toString(), role: Role.SALES_REP, name: 'Priya S' };
  const arjun = { userId: new Types.ObjectId().toString(), role: Role.SALES_REP, name: 'Arjun M' };
  const summaries: unknown[] = [];

  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    const config = loadActivityConfig({
      NODE_ENV: 'test',
      PORT: '3003',
      LOG_LEVEL: 'silent',
      MONGO_URI: mongo.getUri(),
      MONGO_DB_NAME: 'leadpulse_test',
      INTERNAL_JWT_SECRET: secret,
      LEAD_SERVICE_URL: 'http://127.0.0.1:1',
    });
    const fakeLeads = {
      access: async (_id: string, actor: { userId: string }): Promise<LeadAccessDto> => ({
        exists: true,
        archived: false,
        active: true,
        canWork: actor.userId === priya.userId,
      }),
      recordActivity: async (_id: string, body: unknown) => {
        summaries.push(body);
        return { leadUpdated: true, version: 1 };
      },
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(config)] })
      .overrideProvider(LeadClient)
      .useValue(fakeLeads)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(createValidationPipe());
    await app.init();
    gateway = new InternalTokenService({ self: ServiceName.GATEWAY, secret });
    leadService = new InternalTokenService({ self: ServiceName.LEAD, secret });
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  const http = () => request(app.getHttpServer());

  it('stores a lead event once, however often it is delivered', async () => {
    const event = {
      eventId: randomUUID(),
      type: LeadEventType.CREATED,
      leadId,
      occurredAt: new Date(Date.now() - 60_000).toISOString(),
      actor: { userId: priya.userId, name: priya.name },
      data: {
        initialNote: 'Wants to promote weekend offers',
        noteActivityId: new Types.ObjectId().toString(),
      },
    };
    const auth = `Bearer ${leadService.sign(ServiceName.ACTIVITY)}`;
    const first = await http().post('/internal/events').set('authorization', auth).send(event);
    expect(first.status).toBe(201);
    expect(first.body.created).toBe(2);
    const again = await http().post('/internal/events').set('authorization', auth).send(event);
    expect(again.status).toBe(200);
    expect(again.body.created).toBe(0);

    const fromGateway = await http()
      .post('/internal/events')
      .set('authorization', `Bearer ${gateway.sign(ServiceName.ACTIVITY, priya)}`)
      .send(event);
    expect(fromGateway.status).toBe(403);
  });

  it('lets an assigned Rep log a call and updates the lead summary', async () => {
    const res = await http()
      .post(`/leads/${leadId}/activities`)
      .set('authorization', `Bearer ${gateway.sign(ServiceName.ACTIVITY, priya)}`)
      .send({
        type: 'CALL',
        summary: 'Owner keen, wants pricing',
        nextFollowUpDate: addDays(todayIst(), 2),
      });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ kind: 'PERSON', type: 'CALL', leadUpdated: true });
    expect(summaries).toHaveLength(1);
  });

  it('refuses a Rep who is not assigned, and invalid input', async () => {
    const denied = await http()
      .post(`/leads/${leadId}/activities`)
      .set('authorization', `Bearer ${gateway.sign(ServiceName.ACTIVITY, arjun)}`)
      .send({ type: 'CALL', summary: 'hi' });
    expect(denied.status).toBe(403);

    const invalid = await http()
      .post(`/leads/${leadId}/activities`)
      .set('authorization', `Bearer ${gateway.sign(ServiceName.ACTIVITY, priya)}`)
      .send({ type: 'STAGE_CHANGED', summary: '', occurredAt: '2099-01-01T00:00:00Z' });
    expect(invalid.status).toBe(400);
  });

  it('pages the timeline newest first with a cursor', async () => {
    const auth = `Bearer ${gateway.sign(ServiceName.ACTIVITY, arjun)}`;
    const page1 = await http()
      .get(`/leads/${leadId}/activities?limit=2`)
      .set('authorization', auth);
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.data[0].type).toBe('CALL');
    expect(page1.body.meta.hasMore).toBe(true);

    const page2 = await http()
      .get(`/leads/${leadId}/activities?limit=2&cursor=${page1.body.meta.nextCursor}`)
      .set('authorization', auth);
    expect(page2.body.data).toHaveLength(1);
    expect(page2.body.data[0].type).toBe('CREATED');
    expect(page2.body.meta).toEqual({ hasMore: false, nextCursor: null });
  });
});
