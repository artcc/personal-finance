import { storedCurrency } from '../../../shared/domain/currency.js';
import { disabledMcpAccess } from './mcp-access.js';
import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../shared/database.service.js';
import { clearWorkspace } from '../../../shared/infrastructure/clear-workspace.js';
import type { Credential, Session } from '../../../generated/prisma/client.js';
import type {
  IdentityStore,
  ProfileChanges,
  SessionInput,
  SessionRecord,
  UserIdentity,
} from '../application/identity.ports.js';
import { IdentityError } from '../domain/identity-error.js';

type WorkspaceCredential = Omit<Credential, 'photo'> & { user: { currency: string } };
const credentialDetails = {
  include: { user: { select: { currency: true } } },
  omit: { photo: true },
} as const;
function identity(credential: WorkspaceCredential): UserIdentity {
  return {
    id: credential.userId,
    currency: storedCurrency(credential.user.currency),
    email: credential.email,
    displayName: credential.displayName,
    credentialVersion: credential.version,
    emailVerified: credential.emailVerified,
  };
}

function sessionRecord(session: Session & { credential: WorkspaceCredential }): SessionRecord {
  return {
    id: session.id,
    user: identity(session.credential),
    tokenHash: session.tokenHash,
    csrfToken: session.csrfToken,
    credentialVersion: session.credentialVersion,
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    idleExpiresAt: session.idleExpiresAt,
    expiresAt: session.expiresAt,
    revokedAt: session.revokedAt,
  };
}

@Injectable()
export class PrismaIdentityStore implements IdentityStore {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async readProfile(userId: string) {
    const record = await this.database.client.credential.findUnique({
      where: { userId },
      select: { displayName: true, photo: true },
    });
    if (!record) throw new IdentityError('AUTH_REQUIRED');
    return record;
  }

  async updateProfile(userId: string, version: number, changes: ProfileChanges) {
    const result = await this.database.client.credential.updateMany({
      where: { userId, version },
      data: {
        ...(changes.displayName !== undefined && { displayName: changes.displayName }),
        ...(changes.photo !== undefined && { photo: changes.photo }),
      },
    });
    return result.count === 1;
  }

  async deleteAccount(userId: string, version: number): Promise<void> {
    await this.database.client.$transaction(
      async (transaction) => {
        await transaction.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
        const credential = await transaction.credential.deleteMany({ where: { userId, version } });
        if (!credential.count) throw new IdentityError('AUTH_REQUIRED');
        await clearWorkspace(transaction, userId);
        await transaction.user.delete({ where: { id: userId } });
      },
      { timeout: 60_000 },
    );
  }

  async register(input: {
    email: string;
    displayName: string;
    passwordHash: string;
  }): Promise<UserIdentity> {
    try {
      const user = await this.database.client.user.create({
        data: { credential: { create: input } },
        include: { credential: credentialDetails },
      });
      if (!user.credential) throw new Error('Missing newly created credential');
      return identity(user.credential);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new IdentityError('REGISTRATION_FAILED');
      }
      throw error;
    }
  }

  async findCredential(email: string) {
    const credential = await this.database.client.credential.findUnique({
      where: { email },
      ...credentialDetails,
    });
    return credential ? { ...identity(credential), passwordHash: credential.passwordHash } : null;
  }

  async createSession(input: SessionInput) {
    const session = await this.database.client.session.create({
      data: input,
      include: { credential: { include: credentialDetails.include } },
    });
    const { displayName, photo } = session.credential;
    return { session: sessionRecord(session), profile: { displayName, photo } };
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const session = await this.database.client.session.findUnique({
      where: { tokenHash },
      include: { credential: credentialDetails },
    });
    return session ? sessionRecord(session) : null;
  }

  async touchSession(session: SessionRecord, now: Date, idleExpiresAt: Date): Promise<boolean> {
    const result = await this.database.client.session.updateMany({
      where: {
        id: session.id,
        userId: session.user.id,
        revokedAt: null,
        expiresAt: { gt: now },
        idleExpiresAt: { gt: now },
        credential: { version: session.credentialVersion },
      },
      data: { lastSeenAt: now, idleExpiresAt },
    });
    return result.count === 1;
  }

  async listSessions(
    userId: string,
    credentialVersion: number,
    now: Date,
  ): Promise<SessionRecord[]> {
    const sessions = await this.database.client.session.findMany({
      where: {
        userId,
        credentialVersion,
        revokedAt: null,
        expiresAt: { gt: now },
        idleExpiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { credential: credentialDetails },
    });
    return sessions.map(sessionRecord);
  }

  async revokeSession(userId: string, sessionId: string, now: Date): Promise<boolean> {
    const result = await this.database.client.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: now },
    });
    return result.count === 1;
  }

  async revokeAllSessions(userId: string, now: Date): Promise<void> {
    await this.database.client.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  async issueMailToken(
    email: string,
    verified: boolean,
    hash: string,
    expiresAt: Date,
    resendBefore: Date,
    version?: number,
  ) {
    const result = await this.database.client.credential.updateMany({
      where: {
        email,
        emailVerified: verified,
        ...(version !== undefined && { version }),
        OR: [{ mailTokenExpiresAt: null }, { mailTokenExpiresAt: { lte: resendBefore } }],
      },
      data: { mailTokenHash: hash, mailTokenExpiresAt: expiresAt },
    });
    return result.count === 1;
  }

  async verifyMailbox(userId: string, version: number, hash: string, now: Date) {
    const result = await this.database.client.credential.updateMany({
      where: {
        userId,
        version,
        emailVerified: false,
        mailTokenHash: hash,
        mailTokenExpiresAt: { gt: now },
      },
      data: { emailVerified: true, mailTokenHash: null, mailTokenExpiresAt: null },
    });
    return result.count === 1;
  }

  async findResetAccount(hash: string, now: Date) {
    const account = await this.database.client.credential.findFirst({
      where: { mailTokenHash: hash, emailVerified: true, mailTokenExpiresAt: { gt: now } },
      select: { email: true },
    });
    return account?.email ?? null;
  }

  async resetPassword(
    email: string,
    passwordHash: string,
    now: Date,
    mailTokenHash?: string,
  ): Promise<boolean> {
    return this.database.client.$transaction(async (transaction) => {
      const [existing] = await transaction.credential.updateManyAndReturn({
        where: {
          email,
          ...(mailTokenHash !== undefined && {
            mailTokenHash,
            emailVerified: true,
            mailTokenExpiresAt: { gt: now },
          }),
        },
        data: {
          passwordHash,
          version: { increment: 1 },
          ...disabledMcpAccess,
          mailTokenHash: null,
          mailTokenExpiresAt: null,
        },
        select: { userId: true },
      });
      if (!existing) return false;
      await transaction.session.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      return true;
    });
  }

  async pruneSessions(now: Date): Promise<number> {
    const result = await this.database.client.session.deleteMany({
      where: {
        OR: [
          { revokedAt: { not: null } },
          { expiresAt: { lte: now } },
          { idleExpiresAt: { lte: now } },
        ],
      },
    });
    return result.count;
  }
}
