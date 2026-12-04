import { Inject, Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { renderEmail } from '../../../shared/email/template.js';
import { ENVIRONMENT, type Environment } from '../../../shared/environment.js';

import type { MailDelivery, MailLocale, MailPurpose } from '../application/identity.ports.js';

const english = {
  verify: {
    subject: 'Verify your Personal Finance email',
    instruction: 'Enter this code under Access and sessions within one hour.',
  },
  reset: {
    subject: 'Reset your Personal Finance password',
    instruction: 'Use the link below to choose a new password. It expires in one hour.',
    label: 'Choose a new password',
    fallback: 'If the button doesn’t work, copy this link into your browser:',
  },
  ignore: 'If you did not request this, you can ignore this email.',
};

const copy = {
  'en-GB': english,
  'en-US': english,
  'de-DE': {
    verify: {
      subject: 'E-Mail-Adresse für Personal Finance bestätigen',
      instruction: 'Geben Sie diesen Code innerhalb einer Stunde unter „Zugang und Sitzungen“ ein.',
    },
    reset: {
      subject: 'Passwort für Personal Finance zurücksetzen',
      instruction:
        'Wählen Sie über den folgenden Link ein neues Passwort. Der Link gilt eine Stunde.',
      label: 'Neues Passwort wählen',
      fallback:
        'Falls die Schaltfläche nicht funktioniert, kopieren Sie diesen Link in Ihren Browser:',
    },
    ignore: 'Wenn Sie dies nicht angefordert haben, können Sie diese E-Mail ignorieren.',
  },
  'es-ES': {
    verify: {
      subject: 'Verifica tu correo de Personal Finance',
      instruction: 'Introduce este código en «Acceso y sesiones» antes de que pase una hora.',
    },
    reset: {
      subject: 'Restablece tu contraseña de Personal Finance',
      instruction: 'Usa el enlace para elegir una contraseña nueva. Caduca en una hora.',
      label: 'Elegir una contraseña nueva',
      fallback: 'Si el botón no funciona, copia este enlace en tu navegador:',
    },
    ignore: 'Si no lo has solicitado, puedes ignorar este correo.',
  },
  'fr-FR': {
    verify: {
      subject: 'Confirmez votre adresse e-mail pour Personal Finance',
      instruction: 'Saisissez ce code dans « Accès et sessions » dans l’heure qui suit.',
    },
    reset: {
      subject: 'Réinitialisez votre mot de passe Personal Finance',
      instruction:
        'Utilisez le lien ci-dessous pour choisir un nouveau mot de passe. Il est valable une heure.',
      label: 'Choisir un nouveau mot de passe',
      fallback: 'Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :',
    },
    ignore: 'Si vous n’êtes pas à l’origine de cette demande, vous pouvez ignorer cet e-mail.',
  },
  'it-IT': {
    verify: {
      subject: 'Verifica il tuo indirizzo email per Personal Finance',
      instruction: 'Inserisci questo codice in «Accesso e sessioni» entro un’ora.',
    },
    reset: {
      subject: 'Reimposta la password di Personal Finance',
      instruction:
        'Usa il link qui sotto per scegliere una nuova password. Il link è valido per un’ora.',
      label: 'Scegli una nuova password',
      fallback: 'Se il pulsante non funziona, copia questo link nel browser:',
    },
    ignore: 'Se non hai effettuato questa richiesta, puoi ignorare questa email.',
  },
  'nl-NL': {
    verify: {
      subject: 'Verifieer je e-mailadres voor Personal Finance',
      instruction: 'Vul deze code binnen een uur in onder ‘Toegang en sessies’.',
    },
    reset: {
      subject: 'Stel je wachtwoord voor Personal Finance opnieuw in',
      instruction: 'Kies een nieuw wachtwoord via de onderstaande link. De link is één uur geldig.',
      label: 'Nieuw wachtwoord kiezen',
      fallback: 'Werkt de knop niet? Kopieer dan deze link naar je browser:',
    },
    ignore: 'Heb je dit niet aangevraagd? Dan kun je deze e-mail negeren.',
  },
  'pl-PL': {
    verify: {
      subject: 'Potwierdź adres e-mail w Personal Finance',
      instruction: 'Wpisz ten kod w sekcji „Dostęp i sesje” w ciągu godziny.',
    },
    reset: {
      subject: 'Zresetuj hasło do Personal Finance',
      instruction: 'Użyj poniższego linku, aby ustawić nowe hasło. Link jest ważny przez godzinę.',
      label: 'Ustaw nowe hasło',
      fallback: 'Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:',
    },
    ignore: 'Jeśli to nie Ty wysłałeś prośbę, możesz zignorować tę wiadomość.',
  },
  'pt-PT': {
    verify: {
      subject: 'Verifique o seu endereço de e-mail no Personal Finance',
      instruction: 'Introduza este código em «Acesso e sessões» no prazo de uma hora.',
    },
    reset: {
      subject: 'Reponha a sua palavra-passe do Personal Finance',
      instruction:
        'Use a ligação abaixo para escolher uma nova palavra-passe. A ligação é válida durante uma hora.',
      label: 'Escolher nova palavra-passe',
      fallback: 'Se o botão não funcionar, copie esta ligação para o seu navegador:',
    },
    ignore: 'Se não fez este pedido, pode ignorar este e-mail.',
  },
  'sv-SE': {
    verify: {
      subject: 'Verifiera din e-postadress för Personal Finance',
      instruction: 'Ange koden under ”Åtkomst och sessioner” inom en timme.',
    },
    reset: {
      subject: 'Återställ ditt lösenord för Personal Finance',
      instruction: 'Välj ett nytt lösenord via länken nedan. Länken gäller i en timme.',
      label: 'Välj ett nytt lösenord',
      fallback: 'Om knappen inte fungerar kan du kopiera länken till webbläsaren:',
    },
    ignore: 'Om du inte har begärt detta kan du bortse från det här meddelandet.',
  },
} satisfies Record<MailLocale, typeof english>;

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
