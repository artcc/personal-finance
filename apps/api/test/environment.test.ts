import { describe, expect, it } from 'vitest';
import { readEnvironment } from '../src/shared/environment.js';

describe('API environment boundary', () => {
  it('keeps SMTP optional and requires a sender, host and paired credentials when enabled', () => {
    const base = { DATABASE_URL: 'postgresql://localhost/test' };
    expect(readEnvironment(base).EMAIL_ENABLED).toBe(false);
    const smtp = {
      ...base,
      EMAIL_ENABLED: 'true',
      SMTP_HOST: 'mail.example.test',
      SMTP_FROM: 'finance@example.test',
    };
    expect(readEnvironment(smtp)).toMatchObject({
      EMAIL_ENABLED: true,
      SMTP_SECURE: false,
      SMTP_PORT: 587,
    });
    expect(readEnvironment({ ...smtp, SMTP_SECURE: 'true', SMTP_PORT: '465' }).SMTP_SECURE).toBe(
      true,
    );
    for (const invalid of [
      { SMTP_FROM: 'invalid' },
      { SMTP_HOST: '' },
      { SMTP_USER: 'sender' },
      { SMTP_PASSWORD: 'secret' },
    ]) {
      expect(() => readEnvironment({ ...smtp, ...invalid })).toThrow('SMTP');
    }
  });
  it('keeps the CoinMarketCap API key optional and trims configured values', () => {
    const base = { DATABASE_URL: 'postgresql://localhost/test' };
    expect(readEnvironment(base).COINMARKETCAP_API_KEY).toBe('');
    expect(
      readEnvironment({ ...base, COINMARKETCAP_API_KEY: '  test-api-key  ' })
        .COINMARKETCAP_API_KEY,
    ).toBe('test-api-key');
  });
  it('rejects insecure production origins and trust-all proxy configuration', () => {
    expect(() =>
      readEnvironment({
        DATABASE_URL: 'postgresql://localhost/test',
        NODE_ENV: 'production',
        APP_ORIGIN: 'http://127.0.0.1:5173',
      }),
    ).toThrow('APP_ORIGIN');
    expect(() =>
      readEnvironment({ DATABASE_URL: 'postgresql://localhost/test', TRUST_PROXY: 'true' }),
    ).toThrow('TRUST_PROXY');
    expect(() =>
      readEnvironment({
        DATABASE_URL: 'postgresql://localhost/test',
        APP_ORIGIN: 'https://example.com/path',
      }),
    ).toThrow('APP_ORIGIN');
  });
  it('rejects missing database configuration without exposing other environment values', () => {
    expect(() => readEnvironment({ PRIVATE_KEY: 'sensitive-value' })).toThrow(
      'Invalid environment configuration: DATABASE_URL',
    );
  });

  it('rejects a non-PostgreSQL URL', () => {
    expect(() => readEnvironment({ DATABASE_URL: 'https://example.com/database' })).toThrow(
      'DATABASE_URL',
    );
  });

  it('rejects ports outside the TCP port range', () => {
    expect(() =>
      readEnvironment({ DATABASE_URL: 'postgresql://localhost/test', PORT: '65536' }),
    ).toThrow('PORT');
  });

  it('parses a valid explicit port without changing its database URL', () => {
    const environment = readEnvironment({
      DATABASE_URL: 'postgresql://localhost/test',
      PORT: '3010',
    });
    expect(environment.PORT).toBe(3010);
    expect(environment.DATABASE_URL).toBe('postgresql://localhost/test');
  });
});
