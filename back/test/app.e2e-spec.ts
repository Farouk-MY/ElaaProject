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
    process.env.JWT_SECRET = '9f1c7e4a82b60d3c5a1e9f8b2d4c7a6e0b3f1a9c8e2d5b7a4c6f0e1d8a3b9c2e';
    process.env.JWT_EXPIRES_IN = '24h';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_URL = 'http://localhost:3000';
    delete process.env.POSTGRES_HOST;

    execSync('node scripts/prisma-env.mjs migrate deploy', {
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

  it('enforces auth, rate limiting, visibility, image removal, snapshots, concurrency, pickup verification & expiration', async () => {
    const server = app.getHttpServer();
    const { PrismaService } = await import('../src/prisma/prisma.service.js');
    const prisma = app.get(PrismaService);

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
        firstName: 'Mehmet',
        lastName: 'Yılmaz',
        email: 'partner-a@lastcall.com.tr',
        password: 'StrongPassword123!',
        phone: '+90 212 245 11 20',
        role: 'PARTNER',
        business: {
          name: 'Kadıköy Simit Fırını',
          description: 'Artisanal sourdough and sesame simit bakery in Kadıköy.',
          phone: '+90 212 245 11 20',
          address: 'İstiklal Caddesi No:14, Beyoğlu',
          city: 'Istanbul',
        },
      })
      .expect(201);

    const partnerACookie = extractCookie(partnerAReg.headers['set-cookie']);
    expect(partnerACookie).toContain('lastcall_token=');
    expect(partnerAReg.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(partnerAReg.headers['set-cookie'][0]).toContain('Max-Age=86400'); // synced to JWT_EXPIRES_IN=24h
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
        firstName: 'Zeynep',
        lastName: 'Kaya',
        email: 'partner-b@lastcall.com.tr',
        password: 'StrongPassword123!',
        role: 'PARTNER',
        business: {
          name: 'Alsancak Tatlıcısı',
          description: 'Traditional pastries and baklava in Izmir.',
          phone: '+90 232 241 88 90',
          address: 'Kıbrıs Şehitleri Caddesi No:82',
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
        lastName: 'Demir',
        email: 'customer-a@lastcall.com.tr',
        password: 'StrongPassword123!',
        role: 'CUSTOMER',
      })
      .expect(201);
    const customerACookie = extractCookie(customerAReg.headers['set-cookie']);

    const customerBReg = await request(server)
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Selin',
        lastName: 'Aydın',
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

    // Login rate limiting -> 11th request for a dedicated email within 60s returns 429
    for (let i = 0; i < 10; i += 1) {
      await request(server)
        .post('/api/v1/auth/login')
        .send({ email: 'ratelimit-target@lastcall.com.tr', password: 'WrongPassword!' })
        .expect(401);
    }
    const throttled = await request(server)
      .post('/api/v1/auth/login')
      .send({ email: 'ratelimit-target@lastcall.com.tr', password: 'WrongPassword!' })
      .expect(429);
    expect(throttled.headers['retry-after']).toBeDefined();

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
        originalPriceKurus: 20000,
        discountedPriceKurus: 10000,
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

    // 7. Partner A creates a DRAFT offer (with uploaded base64 image), then removes the image (null) and verifies visibility rules
    const tinyUploadedPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const createOfferRes = await request(server)
      .post('/api/v1/offers')
      .set('Cookie', partnerACookie)
      .send({
        title: 'Evening Simit & Pastry Box',
        description: 'Six warm sesame simits and two olive poğaça baked today.',
        category: 'BAKERY',
        imageUrl: tinyUploadedPng,
        originalPriceKurus: 30000,
        discountedPriceKurus: 12000,
        totalQuantity: 5,
        pickupStartAt: startIso,
        pickupEndAt: endIso,
        status: 'DRAFT',
      })
      .expect(201);

    const offerId = createOfferRes.body.offer.id as string;
    expect(createOfferRes.body.offer.imageUrl).toBe(tinyUploadedPng);
    expect(createOfferRes.body.offer.availableQuantity).toBe(5);
    expect(createOfferRes.body.offer.discountPercent).toBe(60);

    // Image removal via explicit null persists in PostgreSQL
    const clearedImageRes = await request(server)
      .patch(`/api/v1/offers/${offerId}`)
      .set('Cookie', partnerACookie)
      .send({ imageUrl: null })
      .expect(200);
    expect(clearedImageRes.body.offer.imageUrl).toBeNull();

    // Non-public offer visibility: DRAFT, PAUSED, ARCHIVED all return 404 to public/customer/other-partner, 200 to owner
    for (const privateStatus of ['DRAFT', 'PAUSED', 'ARCHIVED'] as const) {
      if (privateStatus !== 'DRAFT') {
        await request(server)
          .patch(`/api/v1/offers/${offerId}/status`)
          .set('Cookie', partnerACookie)
          .send({ status: privateStatus })
          .expect(200);
      }

      await request(server).get(`/api/v1/offers/${offerId}`).expect(404);
      await request(server)
        .get(`/api/v1/offers/${offerId}`)
        .set('Cookie', customerACookie)
        .expect(404);
      await request(server)
        .get(`/api/v1/offers/${offerId}`)
        .set('Cookie', partnerBCookie)
        .expect(404);

      const ownerView = await request(server)
        .get(`/api/v1/offers/${offerId}`)
        .set('Cookie', partnerACookie)
        .expect(200);
      expect(ownerView.body.offer.status).toBe(privateStatus);
    }

    // Cannot reserve non-active offer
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

    // Partner A publishes offer -> ACTIVE; Partner B creates a lower-discount offer to test DB discountDesc sort & /stats
    await request(server)
      .patch(`/api/v1/offers/${offerId}/status`)
      .set('Cookie', partnerACookie)
      .send({ status: 'ACTIVE' })
      .expect(200);

    const offerBRes = await request(server)
      .post('/api/v1/offers')
      .set('Cookie', partnerBCookie)
      .send({
        title: 'Alsancak Baklava Box',
        description: 'Fresh pistachio baklava boxed for evening collection.',
        category: 'PASTRIES',
        originalPriceKurus: 40000,
        discountedPriceKurus: 24000, // 40% off vs Partner A's 60% off
        totalQuantity: 10,
        pickupStartAt: startIso,
        pickupEndAt: endIso,
        status: 'ACTIVE',
      })
      .expect(201);
    const offerBId = offerBRes.body.offer.id as string;

    // DB-level discountDesc sorting puts 60% off before 40% off
    const sortedRes = await request(server)
      .get('/api/v1/offers?sortBy=discountDesc&limit=10')
      .expect(200);
    expect(sortedRes.body.items[0].id).toBe(offerId);
    expect(sortedRes.body.items[1].id).toBe(offerBId);

    // Accurate /api/v1/offers/stats endpoint
    const statsRes = await request(server).get('/api/v1/offers/stats').expect(200);
    expect(statsRes.body.activeOffersCount).toBe(2);
    expect(statsRes.body.partnerBusinessesCount).toBe(2);
    expect(statsRes.body.avgDiscountPercent).toBe(50); // average of 60% and 40%

    // 8. Customer A reserves 3 of 5 units -> availableQuantity becomes 2
    const reserve1 = await request(server)
      .post('/api/v1/reservations')
      .set('Cookie', customerACookie)
      .send({ offerId, quantity: 3 })
      .expect(201);

    const reservation1Id = reserve1.body.reservation.id as string;
    expect(reserve1.body.reservation.originalUnitPriceKurus).toBe(30000);
    expect(reserve1.body.reservation.discountedUnitPriceKurus).toBe(12000);
    expect(reserve1.body.reservation.totalPriceKurus).toBe(36000);
    expect(reserve1.body.reservation.pickupCode).toMatch(/^LC-/);

    // 9. Concurrency test: 5 parallel reservation requests when only 2 remain -> EXACTLY 2 succeed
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

    // 10. Concurrent Offer Edit + Concurrent Reservations test on Offer B (10 units)
    const [editOutcome, ...reserveBOutcomes] = await Promise.all([
      request(server)
        .patch(`/api/v1/offers/${offerBId}`)
        .set('Cookie', partnerBCookie)
        .send({ totalQuantity: 12, originalPriceKurus: 42000, discountedPriceKurus: 22000 }),
      ...Array.from({ length: 4 }, () =>
        request(server)
          .post('/api/v1/reservations')
          .set('Cookie', customerBCookie)
          .send({ offerId: offerBId, quantity: 1 }),
      ),
    ]);
    expect(editOutcome.status).toBe(200);
    const bSucceededCount = reserveBOutcomes.filter((r) => r.status === 201).length;
    expect(bSucceededCount).toBe(4);
    const offerBAfter = await request(server).get(`/api/v1/offers/${offerBId}`).expect(200);
    expect(offerBAfter.body.offer.totalQuantity).toBe(12);
    expect(offerBAfter.body.offer.availableQuantity).toBe(12 - bSucceededCount);
    expect(offerBAfter.body.offer.availableQuantity).toBeGreaterThanOrEqual(0);
    expect(offerBAfter.body.offer.availableQuantity).toBeLessThanOrEqual(
      offerBAfter.body.offer.totalQuantity,
    );

    // 11. Cancellation & stock restoration
    await request(server)
      .patch(`/api/v1/reservations/${reservation1Id}/status`)
      .set('Cookie', customerBCookie)
      .send({ status: 'CANCELLED' })
      .expect(403);

    const cancelRes = await request(server)
      .patch(`/api/v1/reservations/${reservation1Id}/status`)
      .set('Cookie', customerACookie)
      .send({ status: 'CANCELLED' })
      .expect(200);
    expect(cancelRes.body.reservation.status).toBe('CANCELLED');

    // Double cancel blocked and does not double-restore stock
    await request(server)
      .patch(`/api/v1/reservations/${reservation1Id}/status`)
      .set('Cookie', customerACookie)
      .send({ status: 'CANCELLED' })
      .expect(400);

    const restoredOffer = await request(server).get(`/api/v1/offers/${offerId}`).expect(200);
    expect(restoredOffer.body.offer.availableQuantity).toBe(3);

    // 12. Historical price snapshot stability: edit Offer A's prices AFTER Customer B reserved at 30000 -> 12000
    const reservationB1 = succeeded[0].body.reservation as { id: string; pickupCode: string };
    const reservationB2 = succeeded[1].body.reservation as { id: string; pickupCode: string };

    await request(server)
      .patch(`/api/v1/offers/${offerId}`)
      .set('Cookie', partnerACookie)
      .send({ originalPriceKurus: 50000, discountedPriceKurus: 25000 })
      .expect(200);

    // Partner list masks RESERVED pickup codes before collection
    const partnerListBefore = await request(server)
      .get('/api/v1/reservations/partner?status=RESERVED&page=1&limit=10')
      .set('Cookie', partnerACookie)
      .expect(200);
    expect(partnerListBefore.body.meta.total).toBe(2);
    expect(partnerListBefore.body.items[0].pickupCode).toBe('LC-••••••');

    // 13. Real pickup-code verification rules
    // Partner CANNOT mark picked up via UUID PATCH endpoint anymore (403/400)
    await request(server)
      .patch(`/api/v1/reservations/${reservationB1.id}/status`)
      .set('Cookie', partnerACookie)
      .send({ status: 'PICKED_UP' })
      .expect(403);

    // Partner B submitting Partner A's valid pickup code receives uniform 404 (no cross-business leak)
    await request(server)
      .post('/api/v1/reservations/verify-pickup')
      .set('Cookie', partnerBCookie)
      .send({ pickupCode: reservationB1.pickupCode })
      .expect(404);

    // Partner A verifies pickup using lowercase + extra whitespace input -> normalized & confirmed!
    const messyCode = `  ${reservationB1.pickupCode.toLowerCase().replace('-', ' ')}  `;
    const verifyRes = await request(server)
      .post('/api/v1/reservations/verify-pickup')
      .set('Cookie', partnerACookie)
      .send({ pickupCode: messyCode })
      .expect(200);
    expect(verifyRes.body.reservation.status).toBe('PICKED_UP');
    expect(verifyRes.body.reservation.originalUnitPriceKurus).toBe(30000); // historical snapshot preserved!
    expect(verifyRes.body.reservation.discountedUnitPriceKurus).toBe(12000);
    expect(verifyRes.body.reservation.totalPriceKurus).toBe(12000);

    // Duplicate pickup verification -> 409
    await request(server)
      .post('/api/v1/reservations/verify-pickup')
      .set('Cookie', partnerACookie)
      .send({ pickupCode: reservationB1.pickupCode })
      .expect(409);

    // Customer B cannot cancel after pickup -> 400
    await request(server)
      .patch(`/api/v1/reservations/${reservationB1.id}/status`)
      .set('Cookie', customerBCookie)
      .send({ status: 'CANCELLED' })
      .expect(400);

    // 14. Reservation EXPIRED lifecycle: move offer pickupEndAt into the past for reservationB2
    const pastStart = new Date(Date.now() - 4 * 60 * 60 * 1000);
    const pastEnd = new Date(Date.now() - 5 * 60 * 1000);
    await prisma.offer.update({
      where: { id: offerId },
      data: { pickupStartAt: pastStart, pickupEndAt: pastEnd },
    });

    // Attempting to verify expired pickup code transitions it to EXPIRED and rejects with 400
    await request(server)
      .post('/api/v1/reservations/verify-pickup')
      .set('Cookie', partnerACookie)
      .send({ pickupCode: reservationB2.pickupCode })
      .expect(400);

    // Attempting to cancel expired reservation is rejected AND does not restore stock
    await request(server)
      .patch(`/api/v1/reservations/${reservationB2.id}/status`)
      .set('Cookie', customerBCookie)
      .send({ status: 'CANCELLED' })
      .expect(400);

    const offerAfterExpiry = await prisma.offer.findUniqueOrThrow({ where: { id: offerId } });
    expect(offerAfterExpiry.availableQuantity).toBe(3); // unchanged!

    // Paginated Customer Dashboard queries reflect EXPIRED in history and preserve snapshot savings
    const customerHistory = await request(server)
      .get('/api/v1/reservations/my?scope=history&page=1&limit=10')
      .set('Cookie', customerBCookie)
      .expect(200);
    const expiredEntry = customerHistory.body.items.find(
      (item: { id: string }) => item.id === reservationB2.id,
    );
    expect(expiredEntry?.status).toBe('EXPIRED');
    expect(expiredEntry?.expiredAt).not.toBeNull();
    // Customer B collected 1 unit at snapshot 30000 -> 12000 (18000 saved) + 4 reserved on Offer B
    expect(customerHistory.body.summary.completedCount).toBe(1);
    expect(customerHistory.body.summary.expiredCount).toBe(1);

    // Optimized Partner dashboard DB aggregations match exactly (realized revenue = 12000, expired = 1)
    const dashRes = await request(server)
      .get('/api/v1/businesses/me')
      .set('Cookie', partnerACookie)
      .expect(200);
    expect(dashRes.body.stats.completedPickups).toBe(1);
    expect(dashRes.body.stats.cancelledReservations).toBe(1);
    expect(dashRes.body.stats.expiredReservations).toBe(1);
    expect(dashRes.body.stats.pendingPickups).toBe(0);
    expect(dashRes.body.stats.realizedRevenueKurus).toBe(12000);
    expect(dashRes.body.recentReservations.length).toBeLessThanOrEqual(6);

    // 15. Database CHECK constraints reject invalid raw SQL directly at PostgreSQL layer
    await expect(
      prisma.$executeRaw`UPDATE "Offer" SET "availableQuantity" = "totalQuantity" + 1 WHERE "id" = ${offerBId}`,
    ).rejects.toThrow(/Offer_availableQuantity_bounds_chk/);

    await expect(
      prisma.$executeRaw`UPDATE "Offer" SET "discountedPriceKurus" = "originalPriceKurus" WHERE "id" = ${offerBId}`,
    ).rejects.toThrow(/Offer_discounted_lt_original_chk/);

    await expect(
      prisma.$executeRaw`UPDATE "Reservation" SET "quantity" = 0 WHERE "id" = ${reservationB1.id}`,
    ).rejects.toThrow(/Reservation_quantity_positive_chk/);

    // Logout clears cookie
    const logoutRes = await request(server).post('/api/v1/auth/logout').expect(200);
    expect(logoutRes.headers['set-cookie'][0]).toContain('lastcall_token=;');
  });

  it('DatabaseBootstrapService is idempotent, protects customer email collisions, and never overwrites edited offers', async () => {
    const { DatabaseBootstrapService } = await import(
      '../src/prisma/database-bootstrap.service.js'
    );
    const { PrismaService } = await import('../src/prisma/prisma.service.js');

    const bootstrapper = app.get(DatabaseBootstrapService);
    const prisma = app.get(PrismaService);

    // Pre-create a CUSTOMER with one of the demo emails to verify collision guard
    const collidingEmail = 'market@demo.lastcall.com.tr';
    await prisma.user.create({
      data: {
        firstName: 'Real',
        lastName: 'Customer',
        email: collidingEmail,
        passwordHash: 'scrypt:00:00',
        role: 'CUSTOMER',
      },
    });

    const customersBefore = await prisma.user.count({ where: { role: 'CUSTOMER' } });

    const firstRun = await bootstrapper.bootstrapInitialPartners();
    expect(firstRun.partnersEnsured).toBe(3); // 3 clean partners; 1 skipped due to CUSTOMER email collision
    expect(firstRun.partnersSkippedRoleMismatch).toBe(1);
    expect(firstRun.offersInserted).toBe(8);

    // Verify no Business was attached to the colliding CUSTOMER
    const collidingCustomer = await prisma.user.findUniqueOrThrow({
      where: { email: collidingEmail },
      include: { business: true },
    });
    expect(collidingCustomer.role).toBe('CUSTOMER');
    expect(collidingCustomer.business).toBeNull();

    // Modify one demo offer's price & move its window into the past; repeated bootstrap must NOT overwrite it
    const altinFirin = await prisma.business.findFirstOrThrow({
      where: { name: 'Altın Fırın' },
      include: { offers: true },
    });
    expect(altinFirin.city).toBe('Istanbul');
    expect(altinFirin.offers).toHaveLength(4);

    const editedOffer = altinFirin.offers[0];
    const customPastStart = new Date(Date.now() - 10 * 60 * 60 * 1000);
    const customPastEnd = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await prisma.offer.update({
      where: { id: editedOffer.id },
      data: {
        discountedPriceKurus: 11100,
        pickupStartAt: customPastStart,
        pickupEndAt: customPastEnd,
      },
    });

    const secondRun = await bootstrapper.bootstrapInitialPartners();
    expect(secondRun.offersInserted).toBe(0);

    const offerAfterSecondRun = await prisma.offer.findUniqueOrThrow({
      where: { id: editedOffer.id },
    });
    expect(offerAfterSecondRun.discountedPriceKurus).toBe(11100);
    expect(offerAfterSecondRun.pickupEndAt.getTime()).toBe(customPastEnd.getTime());

    const customersAfter = await prisma.user.count({ where: { role: 'CUSTOMER' } });
    expect(customersAfter).toBe(customersBefore); // zero fake customers created
  });
});
