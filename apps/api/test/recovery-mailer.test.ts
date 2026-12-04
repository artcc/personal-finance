import { describe, expect, it, vi } from 'vitest';
import nodemailer from 'nodemailer';
import { readEnvironment } from '../src/shared/environment.js';
import { RecoveryMailer } from '../src/modules/identity/infrastructure/recovery-mailer.js';

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn().mockResolvedValue({}) }));
vi.mock('nodemailer', () => ({ default: { createTransport: vi.fn(() => ({ sendMail })) } }));

describe('SMTP recovery messages', () => {
  const env = readEnvironment({
    DATABASE_URL: 'postgresql://localhost/test',
    APP_ORIGIN: 'https://planner.example.test',
    EMAIL_ENABLED: 'true',
    SMTP_FROM: 'planner@example.test',
    SMTP_HOST: 'mail.example.test',
  });
  const recipient = 'user@example.test';
  const token = 'a'.repeat(43);

  it.each([
    ['de-DE', 'Zugang und Sitzungen', 'Neues Passwort wählen'],
    ['en-GB', 'Access and sessions', 'Choose a new password'],
    ['en-US', 'Access and sessions', 'Choose a new password'],
    ['es-ES', 'Acceso y sesiones', 'Elegir una contraseña nueva'],
    ['fr-FR', 'Accès et sessions', 'Choisir un nouveau mot de passe'],
    ['it-IT', 'Accesso e sessioni', 'Scegli una nuova password'],
    ['nl-NL', 'Toegang en sessies', 'Nieuw wachtwoord kiezen'],
    ['pl-PL', 'Dostęp i sesje', 'Ustaw nowe hasło'],
    ['pt-PT', 'Acesso e sessões', 'Escolher nova palavra-passe'],
    ['sv-SE', 'Åtkomst och sessioner', 'Välj ett nytt lösenord'],
  ] as const)('renders both messages in %s', async (locale, settings, resetAction) => {
    const mailer = new RecoveryMailer(env);
    for (const [purpose, localizedText] of [
      ['verify', settings],
      ['reset', resetAction],
    ] as const) {
      await mailer.send(recipient, purpose, token, locale);
      expect(sendMail).toHaveBeenLastCalledWith(
        expect.objectContaining({
          text: expect.stringContaining(localizedText),
          html: expect.stringContaining(localizedText),
        }),
      );
      expect(sendMail).toHaveBeenLastCalledWith(
        expect.objectContaining({ html: expect.stringContaining(`<html lang="${locale}">`) }),
      );
    }
  });

  it('requires STARTTLS and sends a reset link on the configured origin', async () => {
    await new RecoveryMailer(env).send(recipient, 'reset', token, 'es-ES');
    expect(nodemailer.createTransport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        host: env.SMTP_HOST,
        port: 587,
        secure: false,
        requireTLS: true,
      }),
    );
    expect(sendMail).toHaveBeenLastCalledWith(
      expect.objectContaining({
        to: recipient,
        from: env.SMTP_FROM,
        text: expect.stringContaining(`${env.APP_ORIGIN}/reset-password#${token}`),
        html: expect.stringContaining(`href="${env.APP_ORIGIN}/reset-password#${token}"`),
      }),
    );
  });

  it('uses implicit TLS when configured and sends a verification code rather than a reset link', async () => {
    await new RecoveryMailer({ ...env, SMTP_PORT: 465, SMTP_SECURE: true }).send(
      recipient,
      'verify',
      token,
      'en-GB',
    );
    expect(nodemailer.createTransport).toHaveBeenLastCalledWith(
      expect.objectContaining({ port: 465, secure: true }),
    );
    expect(sendMail).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: expect.stringContaining(token),
        html: expect.stringContaining(`>${token}</code>`),
      }),
    );
    expect(sendMail).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: expect.not.stringContaining('/reset-password'),
        html: expect.not.stringContaining('/reset-password'),
      }),
    );
  });

  it('escapes code content only in the HTML alternative', async () => {
    await new RecoveryMailer(env).send(recipient, 'verify', '<code>&', 'es-ES');
    expect(sendMail).toHaveBeenLastCalledWith(
      expect.objectContaining({
        subject: 'Verifica tu correo de Personal Finance',
        html: expect.stringContaining('&lt;code&gt;&amp;</code>'),
        text: expect.stringContaining('<code>&'),
      }),
    );
  });
});
