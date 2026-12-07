import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../shared/database.service.js';
import { storedCurrency } from '../../../shared/domain/currency.js';
import { TOKEN_CODEC, type TokenCodec, type SessionRecord } from '../application/identity.ports.js';
import { IdentityError } from '../domain/identity-error.js';

export const disabledMcpAccess = {
  mcpId: null,
  mcpTokenHash: null,
  mcpWrite: false,
  mcpCreatedAt: null,
  mcpLastUsedAt: null,
};

@Injectable()
export class McpAccess {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(TOKEN_CODEC) private readonly tokens: TokenCodec,
  ) {}

  async status(session: SessionRecord) {
    const row = await this.database.client.credential.findFirst({
      where: { userId: session.user.id, version: session.credentialVersion },
      select: { mcpId: true, mcpWrite: true, mcpCreatedAt: true, mcpLastUsedAt: true },
    });
    if (!row) throw new IdentityError('AUTH_REQUIRED');
    return {
      id: row.mcpId,
      write: row.mcpWrite,
      createdAt: row.mcpCreatedAt?.toISOString() ?? null,
      lastUsedAt: row.mcpLastUsedAt?.toISOString() ?? null,
    };
  }

  async activate(session: SessionRecord, write: boolean) {
    const token = `pf_mcp_${this.tokens.create()}`;
    const id = randomUUID();
    const result = await this.database.client.credential.updateMany({
      where: { userId: session.user.id, version: session.credentialVersion, mcpTokenHash: null },
      data: {
        mcpTokenHash: this.tokens.hash(token),
        mcpId: id,
        mcpWrite: write,
        mcpCreatedAt: new Date(),
      },
    });
    if (!result.count) throw new ConflictException({ code: 'MCP_ACCESS_CHANGED' });
    return { id, token };
  }

  async deactivate(session: SessionRecord, id: string) {
    const result = await this.database.client.credential.updateMany({
      where: { userId: session.user.id, version: session.credentialVersion, mcpId: id },
      data: disabledMcpAccess,
    });
    if (!result.count) throw new ConflictException({ code: 'MCP_ACCESS_CHANGED' });
  }

  async authenticate(header?: string) {
    const token = /^Bearer (pf_mcp_[A-Za-z0-9_-]{43})$/i.exec(header ?? '')?.[1];
    if (!token) throw new IdentityError('AUTH_REQUIRED');
    const [credential] = await this.database.client.credential.updateManyAndReturn({
      where: { mcpTokenHash: this.tokens.hash(token) },
      data: { mcpLastUsedAt: new Date() },
      select: { userId: true, mcpWrite: true, user: { select: { currency: true } } },
    });
    if (!credential) throw new IdentityError('AUTH_REQUIRED');
    return {
      userId: credential.userId,
      write: credential.mcpWrite,
      currency: storedCurrency(credential.user.currency),
    };
  }
}
