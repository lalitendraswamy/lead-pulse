import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { generateKeyPairSync } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import {
  AllExceptionsFilter,
  createValidationPipe,
  InternalTokenService,
  Role,
  ServiceName,
} from '../src/common';
import { AppModule } from '../src/app.module';
import { loadIdentityConfig } from '../src/config/config';

/**
 * End-to-end through identity-service's HTTP layer against an in-memory MongoDB replica set
 * (transactions need a replica set). Requests are signed the way the gateway signs them.
 */
describe('identity-service (integration)', () => {
  let mongo: MongoMemoryReplSet;
  let app: INestApplication;
  let gateway: InternalTokenService;
  const secret = 'x'.repeat(48);

  const asGateway = (actor?: { userId: string; role: Role; name: string }) =>
    `Bearer ${gateway.sign(ServiceName.IDENTITY, actor)}`;

  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const config = loadIdentityConfig({
      NODE_ENV: 'test',
      PORT: '3001',
      LOG_LEVEL: 'silent',
      MONGO_URI: mongo.getUri(),
      MONGO_DB_NAME: 'leadpulse_test',
      INTERNAL_JWT_SECRET: secret,
      JWT_PRIVATE_KEY_B64: Buffer.from(privateKey).toString('base64'),
      JWT_PUBLIC_KEY_B64: Buffer.from(publicKey).toString('base64'),
      ALLOWED_EMAIL_DOMAINS: 'kynhood.com',
      SEED_MANAGER_EMAIL: 'manager@kynhood.com',
      SEED_MANAGER_PASSWORD: 'Manager123',
    });
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register(config)],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(createValidationPipe());
    await app.init();
    gateway = new InternalTokenService({ self: ServiceName.GATEWAY, secret });
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  const http = () => request(app.getHttpServer());
  const csrf = { 'x-requested-with': 'lead-pulse' };

  it('rejects requests without the gateway token', async () => {
    const res = await http().post('/auth/login').send({ email: 'a@kynhood.com', password: 'x' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('seeds the Manager and logs in with a refresh cookie', async () => {
    const res = await http()
      .post('/auth/login')
      .set('authorization', asGateway())
      .send({ email: 'Manager@Kynhood.com', password: 'Manager123' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe(Role.MANAGER);
    expect(res.body.accessToken).toBeTruthy();
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/lp_refresh=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
  });

  it('rejects sign-up outside the allowed domain', async () => {
    const res = await http()
      .post('/auth/signup')
      .set('authorization', asGateway())
      .send({ name: 'Out Sider', email: 'x@gmail.com', password: 'Passw0rd1' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
  });

  it('returns field-level validation errors and rejects unknown fields', async () => {
    const res = await http()
      .post('/auth/signup')
      .set('authorization', asGateway())
      .send({ name: 'A', email: 'bad', password: 'short', role: 'MANAGER' });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password', 'role']));
  });

  it('applies a pre-assigned role on sign-up', async () => {
    const login = await http()
      .post('/auth/login')
      .set('authorization', asGateway())
      .send({ email: 'manager@kynhood.com', password: 'Manager123' });
    const manager = { userId: login.body.user.id, role: Role.MANAGER, name: login.body.user.name };

    const invite = await http()
      .post('/invites')
      .set('authorization', asGateway(manager))
      .send({ email: 'priya@kynhood.com', role: Role.SALES_REP });
    expect(invite.status).toBe(201);

    const signup = await http()
      .post('/auth/signup')
      .set('authorization', asGateway())
      .send({ name: 'Priya S', email: 'priya@kynhood.com', password: 'Passw0rd1' });
    expect(signup.status).toBe(201);
    expect(signup.body.user.role).toBe(Role.SALES_REP);

    const plain = await http()
      .post('/auth/signup')
      .set('authorization', asGateway())
      .send({ name: 'Meera V', email: 'meera@kynhood.com', password: 'Passw0rd1' });
    expect(plain.body.user.role).toBe(Role.EMPLOYEE);
  });

  it('rotates the refresh token and detects reuse', async () => {
    const login = await http()
      .post('/auth/login')
      .set('authorization', asGateway())
      .send({ email: 'priya@kynhood.com', password: 'Passw0rd1' });
    const first = login.headers['set-cookie'][0].split(';')[0];

    const noCsrf = await http()
      .post('/auth/refresh')
      .set('authorization', asGateway())
      .set('cookie', first);
    expect(noCsrf.status).toBe(403);

    const refreshed = await http()
      .post('/auth/refresh')
      .set('authorization', asGateway())
      .set(csrf)
      .set('cookie', first);
    expect(refreshed.status).toBe(200);
    const second = refreshed.headers['set-cookie'][0].split(';')[0];
    expect(second).not.toBe(first);

    const reused = await http()
      .post('/auth/refresh')
      .set('authorization', asGateway())
      .set(csrf)
      .set('cookie', first);
    expect(reused.status).toBe(401);
    expect(reused.body.error.code).toBe('REFRESH_REUSED');

    // The legitimate newer token was revoked too.
    const after = await http()
      .post('/auth/refresh')
      .set('authorization', asGateway())
      .set(csrf)
      .set('cookie', second);
    expect(after.body.error.code).toBe('REFRESH_INVALID');
  });

  it('lets only Managers list users and blocks self role changes', async () => {
    const login = await http()
      .post('/auth/login')
      .set('authorization', asGateway())
      .send({ email: 'priya@kynhood.com', password: 'Passw0rd1' });
    const rep = { userId: login.body.user.id, role: Role.SALES_REP, name: 'Priya S' };
    const denied = await http().get('/users').set('authorization', asGateway(rep));
    expect(denied.status).toBe(403);

    const mLogin = await http()
      .post('/auth/login')
      .set('authorization', asGateway())
      .send({ email: 'manager@kynhood.com', password: 'Manager123' });
    const manager = { userId: mLogin.body.user.id, role: Role.MANAGER, name: 'M' };
    const list = await http().get('/users?limit=2&page=1').set('authorization', asGateway(manager));
    expect(list.status).toBe(200);
    expect(list.body.meta).toMatchObject({ page: 1, limit: 2, total: 3 });

    const self = await http()
      .patch(`/users/${manager.userId}/role`)
      .set('authorization', asGateway(manager))
      .send({ role: Role.SALES_REP });
    expect(self.status).toBe(422);
  });

  it('wrong password and unknown email look the same', async () => {
    const a = await http()
      .post('/auth/login')
      .set('authorization', asGateway())
      .send({ email: 'priya@kynhood.com', password: 'wrong-pass1' });
    const b = await http()
      .post('/auth/login')
      .set('authorization', asGateway())
      .send({ email: 'ghost@kynhood.com', password: 'wrong-pass1' });
    expect(a.status).toBe(401);
    expect(b.body).toMatchObject({
      error: { code: a.body.error.code, message: a.body.error.message },
    });
  });
});
