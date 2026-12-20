import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import EmbeddedPostgres from 'embedded-postgres';
import request from 'supertest';
import type { App } from 'supertest/types.js';

// Ensure English PostgreSQL status messages on non-English hosts (e.g. de-DE Windows)
process.env.LC_ALL = 'C';
process.env.LANG = 'C';
process.env.LC_MESSAGES = 'C';

const TEST_PG_PORT = 54329;
const TEST_DB_USER = 'lastcall_test';
const TEST_DB_PASS = 'lastcall_test_pass';
const TEST_DB_NAME = 'lastcall_e2e';
const TEST_DATABASE_URL = `postgresql://${TEST_DB_USER}:${TEST_DB_PASS}@127.0.0.1:${TEST_PG_PORT}/${TEST_DB_NAME}?schema=public`;

function extractCookie(setCookieHeader: string | string[] | undefined): string {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const tokenCookie = list.find((c) => c.startsWith('lastcall_token='));
  return tokenCookie ? tokenCookie.split(';')[0] : '';
}

describe('LastCall API (e2e against real PostgreSQL 17)', () => {
  let pg: EmbeddedPostgres;
  let pgDir: string;
  let app: INestApplication<App>;

  beforeAll(async () => {
    pgDir = mkdtempSync(join(tmpdir(), 'lastcall-pg-e2e-'));
    pg = new EmbeddedPostgres({
      databaseDir: pgDir,
      user: TEST_DB_USER,
      password: TEST_DB_PASS,
      port: TEST_PG_PORT,
      persistent: false,
      initdbFlags: ['--locale=C', '--lc-messages=C', '--encoding=UTF8'],
    });

    await pg.initialise();
    await pg.start();
    await pg.createDatabase(TEST_DB_NAME);

    process.env.DATABASE_URL = TEST_DATABASE_URL;
    process.env.JWT_SECRET = 'lastcall-e2e-test-jwt-secret-key-at-least-32-bytes';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_URL = 'http://localhost:3000';

    execSync('npx prisma migrate deploy', {
      cwd: join(import.meta.dirname, '..'),
      env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
      stdio: 'pipe',
    });

    const [{ AppModule }, { configureApp }] = await Promise.all([
      import('../src/app.module.js'),
      import('../src/app.setup.js'),
    ]);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  }, 60_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (pg) {
      await pg.stop();
    }
    if (pgDir) {
      rmSync(pgDir, { recursive: true, force: true });
    }
  }, 30_000);

  it('GET /health returns 200 and database up', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('up');
  });

  it('enforces full auth, offer, authorization, concurrency, cancel & pickup flows', async () => {
    const server = app.getHttpServer();

    // 1. Reject public ADMIN registration
    await request(server)
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Bad',
        lastName: 'Actor',
        email: 'admin@example.com.tr',
        password: 'StrongPassword123!',
        role: 'ADMIN',
      })
      .expect(400);

    // 2. Register Partner A (with business profile)
    const partnerAReg = await request(server)
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Youssef',
        lastName: 'Gharbi',
        email: 'partner-a@lastcall.com.tr',
        password: 'StrongPassword123!',
        phone: '+90 212 245 11 20',
        role: 'PARTNER',
        business: {
          name: 'Kadıköy Simit Fırını',
          description: 'Artisanal sourdough and butter croissant bakery in Kadıköy.',
          phone: '+90 212 245 11 20',
          address: 'İstiklal Caddesi No:14, Beyoğlu',
          city: 'Istanbul',
        },
      })
      .expect(201);

    const partnerACookie = extractCookie(partnerAReg.headers['set-cookie']);
    expect(partnerACookie).toContain('lastcall_token=');
    expect(partnerAReg.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(partnerAReg.body.user.role).toBe('PARTNER');
    expect(partnerAReg.body.user.business.name).toBe('Kadıköy Simit Fırını');
    expect(partnerAReg.body.user.passwordHash).toBeUndefined();

    // Duplicate email -> 409
    await request(server)
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Dup',
        lastName: 'User',
        email: 'partner-a@lastcall.com.tr',
        password: 'StrongPassword123!',
        role: 'CUSTOMER',
      })
      .expect(409);

    // 3. Register Partner B
    const partnerBReg = await request(server)
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Meriem',
        lastName: 'Jaziri',
        email: 'partner-b@lastcall.com.tr',
        password: 'StrongPassword123!',
        role: 'PARTNER',
        business: {
          name: 'Alsancak Tatlıcısı',
          description: 'Traditional pastries and baklava in Izmir.',
          phone: '+90 232 241 88 90',
          address: '82 Boulevard 14 Janvier',
          city: 'Izmir',
        },
      })
      .expect(201);
    const partnerBCookie = extractCookie(partnerBReg.headers['set-cookie']);

    // 4. Register Customer A & Customer B
    const customerAReg = await request(server)
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Elif',
        lastName: 'Ben Salem',
        email: 'customer-a@lastcall.com.tr',
        password: 'StrongPassword123!',
        role: 'CUSTOMER',
      })
      .expect(201);
    const customerACookie = extractCookie(customerAReg.headers['set-cookie']);

    const customerBReg = await request(server)
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Salma',
        lastName: 'Trabelsi',
        email: 'customer-b@lastcall.com.tr',
        password: 'StrongPassword123!',
        role: 'CUSTOMER',
      })
      .expect(201);
    const customerBCookie = extractCookie(customerBReg.headers['set-cookie']);

    // Login wrong password -> 401; correct password -> 200; /me -> 200
    await request(server)
      .post('/api/v1/auth/login')
      .send({ email: 'customer-a@lastcall.com.tr', password: 'WrongPassword!' })
      .expect(401);

    const loginRes = await request(server)
      .post('/api/v1/auth/login')
      .send({ email: 'customer-a@lastcall.com.tr', password: 'StrongPassword123!' })
      .expect(200);
    expect(loginRes.body.user.email).toBe('customer-a@lastcall.com.tr');

    const meRes = await request(server)
      .get('/api/v1/auth/me')
      .set('Cookie', customerACookie)
      .expect(200);
    expect(meRes.body.user.email).toBe('customer-a@lastcall.com.tr');

    // 5. Customer blocked from partner endpoints (403)
    const startIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const endIso = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();

    await request(server)
      .post('/api/v1/offers')
      .set('Cookie', customerACookie)
      .send({
        title: 'Unauthorized Offer',
        description: 'Customers must not be able to create offers.',
        category: 'BAKERY',
        originalPriceKurus: 10000,
        discountedPriceKurus: 5000,
        totalQuantity: 5,
        pickupStartAt: startIso,
        pickupEndAt: endIso,
      })
      .expect(403);

    await request(server)
      .get('/api/v1/businesses/me')
      .set('Cookie', customerACookie)
      .expect(403);

    // 6. Offer validation rules (discounted >= original, start >= end)
    await request(server)
      .post('/api/v1/offers')
      .set('Cookie', partnerACookie)
      .send({
        title: 'Bad Price Offer',
        description: 'Discounted price is higher than original price.',
        category: 'BAKERY',
        originalPriceKurus: 10000,
        discountedPriceKurus: 11000,
        totalQuantity: 5,
        pickupStartAt: startIso,
        pickupEndAt: endIso,
      })
      .expect(400);

    await request(server)
      .post('/api/v1/offers')
      .set('Cookie', partnerACookie)
      .send({
        title: 'Bad Time Window',
        description: 'Pickup start time is after pickup end time.',
        category: 'BAKERY',
        originalPriceKurus: 10000,
        discountedPriceKurus: 4500,
        totalQuantity: 5,
        pickupStartAt: endIso,
        pickupEndAt: startIso,
      })
      .expect(400);

    // 7. Partner A creates a DRAFT offer (with uploaded base64 image) and publishes it
    const tinyUploadedPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const createOfferRes = await request(server)
      .post('/api/v1/offers')
      .set('Cookie', partnerACookie)
      .send({
        title: 'Evening Butter Croissant Box',
        description: 'Six golden croissants and two brioche rolls baked today.',
        category: 'BAKERY',
        imageUrl: tinyUploadedPng,
        originalPriceKurus: 18000,
        discountedPriceKurus: 7500,
        totalQuantity: 5,
        pickupStartAt: startIso,
        pickupEndAt: endIso,
        status: 'DRAFT',
      })
      .expect(201);

    const offerId = createOfferRes.body.offer.id as string;
    expect(createOfferRes.body.offer.imageUrl).toBe(tinyUploadedPng);
    expect(createOfferRes.body.offer.availableQuantity).toBe(5);
    expect(createOfferRes.body.offer.discountPercent).toBe(58);

    // Draft offer is hidden from public listing and cannot be reserved
    const publicBeforePublish = await request(server).get('/api/v1/offers').expect(200);
    expect(publicBeforePublish.body.items).toHaveLength(0);

    await request(server)
      .post('/api/v1/reservations')
      .set('Cookie', customerACookie)
      .send({ offerId, quantity: 1 })
      .expect(400);

    // Partner B cannot publish or edit Partner A's offer -> 403
    await request(server)
      .patch(`/api/v1/offers/${offerId}/status`)
      .set('Cookie', partnerBCookie)
      .send({ status: 'ACTIVE' })
      .expect(403);

    await request(server)
      .patch(`/api/v1/offers/${offerId}`)
      .set('Cookie', partnerBCookie)
      .send({ title: 'Hijacked Offer' })
      .expect(403);

    // Partner A publishes offer -> ACTIVE
    await request(server)
      .patch(`/api/v1/offers/${offerId}/status`)
      .set('Cookie', partnerACookie)
      .send({ status: 'ACTIVE' })
      .expect(200);

    // Public listing finds it via search, category, and city
    const searchRes = await request(server)
      .get('/api/v1/offers?search=Croissant&category=BAKERY&city=Istanbul')
      .expect(200);
    expect(searchRes.body.items).toHaveLength(1);
    expect(searchRes.body.items[0].id).toBe(offerId);

    // 8. Customer A reserves 3 of 5 units -> availableQuantity becomes 2
    const reserve1 = await request(server)
      .post('/api/v1/reservations')
      .set('Cookie', customerACookie)
      .send({ offerId, quantity: 3 })
      .expect(201);

    const reservation1Id = reserve1.body.reservation.id as string;
    expect(reserve1.body.reservation.totalPriceKurus).toBe(22500);
    expect(reserve1.body.reservation.pickupCode).toMatch(/^LC-/);

    const afterReserve1 = await request(server).get(`/api/v1/offers/${offerId}`).expect(200);
    expect(afterReserve1.body.offer.availableQuantity).toBe(2);

    // Trying to reserve 3 when only 2 left -> 400
    await request(server)
      .post('/api/v1/reservations')
      .set('Cookie', customerBCookie)
      .send({ offerId, quantity: 3 })
      .expect(400);

    // 9. Concurrency test: 5 parallel requests for 1 unit each when only 2 remain -> EXACTLY 2 succeed!
    const concurrentResults = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(server)
          .post('/api/v1/reservations')
          .set('Cookie', customerBCookie)
          .send({ offerId, quantity: 1 }),
      ),
    );
    const succeeded = concurrentResults.filter((r) => r.status === 201);
    const failed = concurrentResults.filter((r) => r.status === 400 || r.status === 409);
    expect(succeeded).toHaveLength(2);
    expect(failed).toHaveLength(3);

    const soldOutOffer = await request(server).get(`/api/v1/offers/${offerId}`).expect(200);
    expect(soldOutOffer.body.offer.availableQuantity).toBe(0);
    expect(soldOutOffer.body.offer.isReservable).toBe(false);

    // 10. Customer B cannot cancel Customer A's reservation -> 403
    await request(server)
      .patch(`/api/v1/reservations/${reservation1Id}/status`)
      .set('Cookie', customerBCookie)
      .send({ status: 'CANCELLED' })
      .expect(403);

    // Customer A cancels reservation 1 (qty 3) -> stock restores from 0 to 3
    const cancelRes = await request(server)
      .patch(`/api/v1/reservations/${reservation1Id}/status`)
      .set('Cookie', customerACookie)
      .send({ status: 'CANCELLED' })
      .expect(200);
    expect(cancelRes.body.reservation.status).toBe('CANCELLED');

    // Double cancel is rejected and does NOT double-restore stock
    await request(server)
      .patch(`/api/v1/reservations/${reservation1Id}/status`)
      .set('Cookie', customerACookie)
      .send({ status: 'CANCELLED' })
      .expect(400);

    const restoredOffer = await request(server).get(`/api/v1/offers/${offerId}`).expect(200);
    expect(restoredOffer.body.offer.availableQuantity).toBe(3);

    // 11. Pickup confirmation rules
    const reservationBId = succeeded[0].body.reservation.id as string;

    // Customer cannot mark own reservation picked up -> 403
    await request(server)
      .patch(`/api/v1/reservations/${reservationBId}/status`)
      .set('Cookie', customerBCookie)
      .send({ status: 'PICKED_UP' })
      .expect(403);

    // Partner B cannot mark Partner A's reservation picked up -> 403
    await request(server)
      .patch(`/api/v1/reservations/${reservationBId}/status`)
      .set('Cookie', partnerBCookie)
      .send({ status: 'PICKED_UP' })
      .expect(403);

    // Partner A marks reservation picked up -> 200
    const pickupRes = await request(server)
      .patch(`/api/v1/reservations/${reservationBId}/status`)
      .set('Cookie', partnerACookie)
      .send({ status: 'PICKED_UP' })
      .expect(200);
    expect(pickupRes.body.reservation.status).toBe('PICKED_UP');

    // Partner A cannot mark it picked up a second time -> 409
    await request(server)
      .patch(`/api/v1/reservations/${reservationBId}/status`)
      .set('Cookie', partnerACookie)
      .send({ status: 'PICKED_UP' })
      .expect(409);

    // Customer B cannot cancel after pickup -> 400
    await request(server)
      .patch(`/api/v1/reservations/${reservationBId}/status`)
      .set('Cookie', customerBCookie)
      .send({ status: 'CANCELLED' })
      .expect(400);

    // Partner dashboard stats reflect active offer, pending pickup, and realized revenue
    const dashRes = await request(server)
      .get('/api/v1/businesses/me')
      .set('Cookie', partnerACookie)
      .expect(200);
    expect(dashRes.body.stats.activeOffers).toBe(1);
    expect(dashRes.body.stats.availableSurplusUnits).toBe(3);
    expect(dashRes.body.stats.completedPickups).toBe(1);
    expect(dashRes.body.stats.realizedRevenueKurus).toBe(7500);

    // Logout clears cookie
    const logoutRes = await request(server).post('/api/v1/auth/logout').expect(200);
    expect(logoutRes.headers['set-cookie'][0]).toContain('lastcall_token=;');
  });

  it('DatabaseBootstrapService creates initial partner businesses and offers idempotently via SQL', async () => {
    const { DatabaseBootstrapService } = await import(
      '../src/prisma/database-bootstrap.service.js'
    );
    const { PrismaService } = await import('../src/prisma/prisma.service.js');

    const bootstrapper = app.get(DatabaseBootstrapService);
    const prisma = app.get(PrismaService);

    const customersBefore = await prisma.user.count({ where: { role: 'CUSTOMER' } });

    await bootstrapper.bootstrapInitialPartners();
    await bootstrapper.bootstrapInitialPartners(); // second call must not duplicate

    const customersAfter = await prisma.user.count({ where: { role: 'CUSTOMER' } });
    expect(customersAfter).toBe(customersBefore); // zero fake customers created

    const altinFirin = await prisma.business.findFirst({
      where: { name: 'Altın Fırın' },
      include: { offers: true },
    });
    expect(altinFirin).not.toBeNull();
    expect(altinFirin?.city).toBe('Istanbul');
    expect(altinFirin?.offers).toHaveLength(4);
  });
});
