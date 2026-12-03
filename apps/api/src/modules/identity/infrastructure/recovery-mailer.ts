import { Inject, Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { ENVIRONMENT, type Environment } from '../../../shared/environment.js';

import type { MailDelivery, MailLocale, MailPurpose } from '../application/identity.ports.js';

const copy = {
  'en-GB': {
    verify: [
      'Verify your Personal Finance email',
      'Enter this code in Security settings within one hour:',
    ],
    reset: [
      'Reset your Personal Finance password',
      'Choose a new password using this link within one hour:',
    ],
    ignore: 'If you did not request this, you can ignore this email.',
  },
  'es-ES': {
    verify: [
      'Verifica tu correo de Personal Finance',
      'Introduce este código en Ajustes de seguridad antes de una hora:',
    ],
    reset: [
      'Restablece tu contraseña de Personal Finance',
      'Elige una nueva contraseña con este enlace antes de una hora:',
    ],
    ignore: 'Si no lo has solicitado, puedes ignorar este correo.',
  },
} as const;

@Injectable()
export class RecoveryMailer implements MailDelivery {
  private readonly transport;

  constructor(@Inject(ENVIRONMENT) private readonly env: Environment) {
    this.transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      requireTLS: !env.SMTP_SECURE,
      ...(env.SMTP_USER && { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }

  async send(email: string, purpose: MailPurpose, token: string, locale: MailLocale) {
    const [subject, instruction] = copy[locale][purpose];
    const value = purpose === 'verify' ? token : `${this.env.APP_ORIGIN}/reset-password#${token}`;
    await this.transport.sendMail({
      from: this.env.SMTP_FROM,
      to: email,
      subject,
      text: `${instruction}\n\n${value}\n\n${copy[locale].ignore}`,
    });
  }
}
