import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApplication } from '../dist/bootstrap.js';
import { DatabaseService } from '../dist/shared/database.service.js';
import { readEnvironment } from '../dist/shared/environment.js';
import { IdentityService } from '../dist/modules/identity/application/identity.service.js';

let running: Awaited<ReturnType<typeof createApplication>> | undefined;

async function application() {
  running = await createApplication(
    readEnvironment({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://unused:unused@127.0.0.1:1/unused',
    }),
  );
  return running.app;
}

afterEach(async () => {
  await running?.app.close();
  running = undefined;
});

describe('Health HTTP contract', () => {
  it('isolates concurrent financial previews by authenticated workspace currency', async () => {
    const app = await application();
    const now = new Date();
    vi.spyOn(app.get(IdentityService), 'authenticate').mockImplementation(async (token) => ({
      user: {
        id: 'user',
        currency: token === 'usd' ? 'USD' : 'EUR',
        email: 'user@example.test',
        displayName: 'Test',
        emailVerified: false,
        credentialVersion: 1,
      },
      id: 'session',
      tokenHash: 'test',
      csrfToken: 'test',
      credentialVersion: 1,
      createdAt: now,
      lastSeenAt: now,
      idleExpiresAt: now,
      expiresAt: now,
      revokedAt: null,
    }));
    const preview = (token: string, currency: string) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/income/preview',
        headers: {
          origin: 'http://127.0.0.1:5173',
          cookie: `pf_session=${token}`,
          'x-csrf-token': 'test',
        },
        payload: {
          input: {
            name: 'Salary',
            kind: 'salary',
            effectiveFromMonth: '2026-12',
            startsOn: '2026-12-01',
            endsOn: null,
            destination: { accountId: '3114b7f5-e7b4-4a2d-b3c8-7b6fc11fa2bb', spaceId: null },
            netSalary: { currency, minorUnits: '12345' },
            base: null,
            hours: null,
            hourlyRate: null,
            vatRate: '0',
            withholdingRate: '0',
            commissionRate: '0',
          },
        },
      });
    const [usd, eur, mixed] = await Promise.all([
      preview('usd', 'USD'),
      preview('eur', 'EUR'),
      preview('usd', 'EUR'),
    ]);
    expect(usd.statusCode).toBe(200);
    expect(usd.json().expectedCash).toEqual({ currency: 'USD', minorUnits: '12345' });
    expect(eur.json().expectedCash).toEqual({ currency: 'EUR', minorUnits: '12345' });
    expect(mixed.statusCode).toBe(422);
    const salaryMaximum = await app.inject({
      method: 'POST',
      url: '/api/v1/income/salary-terms/preview',
      headers: {
        origin: 'http://127.0.0.1:5173',
        cookie: 'pf_session=usd',
        'x-csrf-token': 'test',
      },
      payload: {
        annualGrossSalary: { currency: 'USD', minorUnits: '4000005' },
        maximumBonusRate: '0.1',
      },
    });
    expect(salaryMaximum.statusCode).toBe(200);
    expect(salaryMaximum.json()).toEqual({
      maximumBonus: { currency: 'USD', minorUnits: '400001' },
      maximumAnnualGross: { currency: 'USD', minorUnits: '4400006' },
    });
  });
  it('reports liveness without querying PostgreSQL', async () => {
    const ping = vi.spyOn(DatabaseService.prototype, 'ping');
    const app = await application();
    const response = await app.inject({ method: 'GET', url: '/api/v1/health/live' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
    expect(ping).not.toHaveBeenCalled();
  });

  it('reports readiness only after a successful database check', async () => {
    const ping = vi.spyOn(DatabaseService.prototype, 'ping').mockResolvedValue();
    const app = await application();
    const response = await app.inject({ method: 'GET', url: '/api/v1/health/ready' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', database: 'available' });
    expect(ping).toHaveBeenCalledOnce();
  });

  it('returns a safe error code and request ID when PostgreSQL fails', async () => {
    vi.spyOn(DatabaseService.prototype, 'ping').mockRejectedValue(
      new Error('password=private-value'),
    );
    const app = await application();
    const response = await app.inject({ method: 'GET', url: '/api/v1/health/ready' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: { code: 'DATABASE_UNAVAILABLE', requestId: expect.any(String) },
    });
    expect(response.body).not.toContain('private-value');
  });
});
