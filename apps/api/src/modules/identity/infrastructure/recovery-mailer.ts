import { Inject, Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { renderEmail } from '../../../shared/email/template.js';
import { ENVIRONMENT, type Environment } from '../../../shared/environment.js';

import type { MailDelivery, MailLocale, MailPurpose } from '../application/identity.ports.js';

const english = {
  verify: {
    subject: 'Verify your Personal Finance email',
    instruction: 'Go to Access and sessions and enter this code. It expires in one hour.',
  },
  reset: {
    subject: 'Reset your Personal Finance password',
    instruction:
      'Choose a new password using the link in this email. The link expires in one hour.',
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
      instruction:
        'Öffnen Sie „Zugang und Sitzungen“ und geben Sie diesen Code ein. Er ist eine Stunde gültig.',
    },
    reset: {
      subject: 'Passwort für Personal Finance zurücksetzen',
      instruction:
        'Wählen Sie über den Link in dieser E-Mail ein neues Passwort. Der Link ist eine Stunde gültig.',
      label: 'Neues Passwort wählen',
      fallback:
        'Falls die Schaltfläche nicht funktioniert, kopieren Sie diesen Link in Ihren Browser:',
    },
    ignore: 'Wenn Sie dies nicht angefordert haben, können Sie diese E-Mail ignorieren.',
  },
  'es-ES': {
    verify: {
      subject: 'Verifica tu correo de Personal Finance',
      instruction: 'Ve a «Acceso y sesiones» e introduce este código. Caduca en una hora.',
    },
    reset: {
      subject: 'Restablece tu contraseña de Personal Finance',
      instruction:
        'Elige una nueva contraseña con el enlace de este correo. El enlace caduca en una hora.',
      label: 'Elegir nueva contraseña',
      fallback: 'Si el botón no funciona, copia este enlace en tu navegador:',
    },
    ignore: 'Si no lo has solicitado, puedes ignorar este correo.',
  },
  'fr-FR': {
    verify: {
      subject: 'Confirmez votre adresse e-mail pour Personal Finance',
      instruction: 'Ouvrez « Accès et sessions » et saisissez ce code. Il expire dans une heure.',
    },
    reset: {
      subject: 'Réinitialisez votre mot de passe Personal Finance',
      instruction:
        'Choisissez un nouveau mot de passe à l’aide du lien dans cet e-mail. Le lien expire dans une heure.',
      label: 'Choisir un nouveau mot de passe',
      fallback: 'Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :',
    },
    ignore: 'Si vous n’êtes pas à l’origine de cette demande, vous pouvez ignorer cet e-mail.',
  },
  'it-IT': {
    verify: {
      subject: 'Verifica il tuo indirizzo email per Personal Finance',
      instruction: 'Apri «Accesso e sessioni» e inserisci questo codice. Scade tra un’ora.',
    },
    reset: {
      subject: 'Reimposta la password di Personal Finance',
      instruction:
        'Scegli una nuova password tramite il link in questa email. Il link scade tra un’ora.',
      label: 'Scegli una nuova password',
      fallback: 'Se il pulsante non funziona, copia questo link nel browser:',
    },
    ignore: 'Se non hai effettuato questa richiesta, puoi ignorare questa email.',
  },
  'nl-NL': {
    verify: {
      subject: 'Verifieer je e-mailadres voor Personal Finance',
      instruction:
        'Ga naar ‘Toegang en sessies’ en vul deze code in. De code verloopt over een uur.',
    },
    reset: {
      subject: 'Stel je wachtwoord voor Personal Finance opnieuw in',
      instruction:
        'Kies een nieuw wachtwoord via de link in deze e-mail. De link verloopt over een uur.',
      label: 'Nieuw wachtwoord kiezen',
      fallback: 'Werkt de knop niet? Kopieer dan deze link naar je browser:',
    },
    ignore: 'Heb je dit niet aangevraagd? Dan kun je deze e-mail negeren.',
  },
  'pl-PL': {
    verify: {
      subject: 'Potwierdź adres e-mail w Personal Finance',
      instruction: 'Otwórz sekcję „Dostęp i sesje” i wpisz ten kod. Kod wygaśnie za godzinę.',
    },
    reset: {
      subject: 'Zresetuj hasło do Personal Finance',
      instruction: 'Ustaw nowe hasło za pomocą linku w tej wiadomości. Link wygaśnie za godzinę.',
      label: 'Ustaw nowe hasło',
      fallback: 'Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:',
    },
    ignore: 'Jeśli to nie Ty wysłałeś prośbę, możesz zignorować tę wiadomość.',
  },
  'pt-PT': {
    verify: {
      subject: 'Verifique o seu endereço de e-mail no Personal Finance',
      instruction:
        'Abra «Acesso e sessões» e introduza este código. O código expira dentro de uma hora.',
    },
    reset: {
      subject: 'Reponha a sua palavra-passe do Personal Finance',
      instruction:
        'Escolha uma nova palavra-passe através da ligação nesta mensagem. A ligação expira dentro de uma hora.',
      label: 'Escolher nova palavra-passe',
      fallback: 'Se o botão não funcionar, copie esta ligação para o seu navegador:',
    },
    ignore: 'Se não fez este pedido, pode ignorar este e-mail.',
  },
  'sv-SE': {
    verify: {
      subject: 'Verifiera din e-postadress för Personal Finance',
      instruction: 'Öppna ”Åtkomst och sessioner” och ange koden. Den är giltig i en timme.',
    },
    reset: {
      subject: 'Återställ ditt lösenord för Personal Finance',
      instruction:
        'Välj ett nytt lösenord via länken i det här mejlet. Länken är giltig i en timme.',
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
