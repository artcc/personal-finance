import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENVIRONMENT, type Environment } from '../../../shared/environment.js';
import { IdentityError } from '../domain/identity-error.js';
import {
  IDENTITY_CLOCK,
  IDENTITY_STORE,
  PASSWORD_HASHER,
  TOKEN_CODEC,
  RECOVERY_MAILER,
  type MailLocale,
  type MailDelivery,
  type IdentityStore,
  type PasswordHasher,
  type SessionRecord,
  type TokenCodec,
} from './identity.ports.js';

const TOKEN_LIFETIME = 3_600_000;
const RESEND_DELAY = 300_000;

@Injectable()
export class RecoveryService {
  private readonly logger = new Logger(RecoveryService.name);
  private pending = 0;
  constructor(
    @Inject(ENVIRONMENT) private readonly env: Environment,
    @Inject(IDENTITY_STORE) private readonly store: IdentityStore,
    @Inject(TOKEN_CODEC) private readonly tokens: TokenCodec,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
    @Inject(IDENTITY_CLOCK) private readonly clock: () => Date,
    @Inject(RECOVERY_MAILER) private readonly mailer: MailDelivery,
  ) {}

  private requireEnabled() {
    if (!this.env.EMAIL_ENABLED) throw new IdentityError('RECOVERY_DISABLED');
  }

  async request(target: string | SessionRecord, locale: MailLocale) {
    this.requireEnabled();
    if (this.pending >= 8) throw new IdentityError('AUTH_BUSY');
    const verifying = typeof target !== 'string';
    const email = verifying ? target.user.email : target;
    const token = this.tokens.create();
    const expiresAt = new Date(this.clock().getTime() + TOKEN_LIFETIME);
    const issuance = this.store.issueMailToken(
      email,
      !verifying,
      this.tokens.hash(token),
      expiresAt,
      new Date(expiresAt.getTime() - RESEND_DELAY),
      verifying ? target.credentialVersion : undefined,
    );
    this.pending++;
    const delivery = issuance
      .then(async (issued) => {
        if (issued) await this.mailer.send(email, verifying ? 'verify' : 'reset', token, locale);
      })
      .finally(() => {
        this.pending--;
      });
    if (verifying) return delivery;
    // Surface database failures, but do not reveal mailbox existence through SMTP latency/errors.
    void delivery.catch(() => this.logger.error('Password recovery delivery failed'));
    await issuance;
  }

  async verify(session: SessionRecord, token: string) {
    this.requireEnabled();
    if (
      !(await this.store.verifyMailbox(
        session.user.id,
        session.credentialVersion,
        this.tokens.hash(token),
        this.clock(),
      ))
    )
      throw new IdentityError('INVALID_MAIL_TOKEN');
  }

  async reset(token: string, password: string) {
    this.requireEnabled();
    const hash = this.tokens.hash(token);
    const email = await this.store.findResetAccount(hash, this.clock());
    if (!email) throw new IdentityError('INVALID_MAIL_TOKEN');
    const passwordHash = await this.passwords.hash(password);
    if (!(await this.store.resetPassword(email, passwordHash, this.clock(), hash)))
      throw new IdentityError('INVALID_MAIL_TOKEN');
  }
}
