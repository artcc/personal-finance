import { Inject, Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { renderEmail } from '../../../shared/email/template.js';
import { ENVIRONMENT, type Environment } from '../../../shared/environment.js';

import type { MailDelivery, MailLocale, MailPurpose } from '../application/identity.ports.js';

const copy = {
  'en-GB': {
    verify: {
      subject: 'Verify your Personal Finance email',
      instruction: 'Copy this code into Security settings within one hour.',
    },
    reset: {
      subject: 'Reset your Personal Finance password',
      instruction: 'Use the link below to choose a new password. It expires in one hour.',
      label: 'Choose a new password',
      fallback: 'If the button doesn’t work, copy this link into your browser:',
    },
    ignore: 'If you did not request this, you can ignore this email.',
  },
  'es-ES': {
    verify: {
      subject: 'Verifica tu correo de Personal Finance',
      instruction: 'Copia este código en los ajustes de seguridad antes de que pase una hora.',
    },
    reset: {
      subject: 'Restablece tu contraseña de Personal Finance',
      instruction: 'Usa el enlace para elegir una contraseña nueva. Caduca en una hora.',
      label: 'Elegir una contraseña nueva',
      fallback: 'Si el botón no funciona, copia este enlace en tu navegador:',
    },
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
    const message = copy[locale];
    await this.transport.sendMail({
      from: this.env.SMTP_FROM,
      to: email,
      ...renderEmail({
        locale,
        subject: message[purpose].subject,
        instruction: message[purpose].instruction,
        action:
          purpose === 'verify'
            ? { kind: 'code', value: token }
            : {
                kind: 'link',
                url: new URL(`/reset-password#${token}`, this.env.APP_ORIGIN),
                label: message.reset.label,
                fallback: message.reset.fallback,
              },
        footer: message.ignore,
      }),
    });
  }
}
