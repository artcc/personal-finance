import type { Currency } from '../../../shared/domain/currency.js';

export const IDENTITY_STORE = Symbol('IDENTITY_STORE');
export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');
export const TOKEN_CODEC = Symbol('TOKEN_CODEC');
export const IDENTITY_CLOCK = Symbol('IDENTITY_CLOCK');
export const RECOVERY_MAILER = Symbol('RECOVERY_MAILER');
export const mailLocales = [
  'de-DE',
  'en-GB',
  'en-US',
  'es-ES',
  'fr-FR',
  'it-IT',
  'nl-NL',
  'pl-PL',
  'pt-PT',
  'sv-SE',
] as const;
export type MailLocale = (typeof mailLocales)[number];
export type MailPurpose = 'verify' | 'reset';
export interface MailDelivery {
  send(email: string, purpose: MailPurpose, token: string, locale: MailLocale): Promise<void>;
}

export interface UserIdentity {
  currency: Currency;
  id: string;
  email: string;
  displayName: string;
  credentialVersion: number;
  emailVerified: boolean;
}

export interface CredentialRecord extends UserIdentity {
  passwordHash: string;
}

export interface SessionRecord {
  id: string;
  user: UserIdentity;
  tokenHash: string;
  csrfToken: string;
  credentialVersion: number;
  createdAt: Date;
  lastSeenAt: Date;
  idleExpiresAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface SessionInput {
  userId: string;
  credentialVersion: number;
  tokenHash: string;
  csrfToken: string;
  createdAt: Date;
  lastSeenAt: Date;
  idleExpiresAt: Date;
  expiresAt: Date;
}

export interface IdentityStore {
  readProfile(userId: string): Promise<UserProfile>;
  updateProfile(userId: string, version: number, changes: ProfileChanges): Promise<boolean>;
  deleteAccount(userId: string, credentialVersion: number): Promise<void>;
  register(input: {
    email: string;
    displayName: string;
    passwordHash: string;
  }): Promise<UserIdentity>;
  findCredential(email: string): Promise<CredentialRecord | null>;
  createSession(input: SessionInput): Promise<{ session: SessionRecord; profile: UserProfile }>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  touchSession(session: SessionRecord, now: Date, idleExpiresAt: Date): Promise<boolean>;
  listSessions(userId: string, credentialVersion: number, now: Date): Promise<SessionRecord[]>;
  revokeSession(userId: string, sessionId: string, now: Date): Promise<boolean>;
  revokeAllSessions(userId: string, now: Date): Promise<void>;
  issueMailToken(
    email: string,
    verified: boolean,
    hash: string,
    expiresAt: Date,
    resendBefore: Date,
    version?: number,
  ): Promise<boolean>;
  verifyMailbox(userId: string, version: number, hash: string, now: Date): Promise<boolean>;
  findResetAccount(hash: string, now: Date): Promise<string | null>;
  resetPassword(
    email: string,
    passwordHash: string,
    now: Date,
    mailTokenHash?: string,
  ): Promise<boolean>;
  pruneSessions(now: Date): Promise<number>;
}

export interface UserProfile {
  displayName: string;
  photo: string | null;
}

export interface ProfileChanges {
  displayName?: string | undefined;
  photo?: string | null | undefined;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, encoded: string | null): Promise<boolean>;
}

export interface TokenCodec {
  create(): string;
  hash(token: string): string;
  matches(left: string, right: string): boolean;
}
