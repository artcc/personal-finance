import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import {
  maxThumbnailLength,
  thumbnailWriteBodyLimit,
} from '../../../shared/application/thumbnail.js';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
  ApiConflictResponse,
  ApiOperation,
  ApiHeader,
} from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { ENVIRONMENT } from '../../../shared/environment.js';
import type { Environment } from '../../../shared/environment.js';
import { HttpErrorDto } from '../../../shared/http-error.dto.js';
import { IdentityService } from '../application/identity.service.js';
import { RecoveryService } from '../application/recovery.service.js';
import {
  mailLocales,
  type SessionRecord,
  type UserProfile,
} from '../application/identity.ports.js';
import { CurrentSession, Public } from './access.js';
import {
  ActiveSessionDto,
  CurrentSessionDto,
  LoginDto,
  DeleteAccountDto,
  RegisterDto,
  ForgotPasswordDto,
  MailLanguageDto,
  MailTokenDto,
  RecoverySettingsDto,
  ResetPasswordDto,
} from './auth.dto.js';
import {
  emailSchema,
  passwordSchema,
  displayNamePattern,
  loginSchema,
  parseAuthInput,
  registerSchema,
  profileSchema,
} from './auth.validation.js';
import { clearSessionCookie, writeSessionCookie } from './session-cookie.js';

const mailLanguage = z.strictObject({ locale: z.enum(mailLocales) });
const mailToken = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

function currentSessionDto(session: SessionRecord, profile: UserProfile): CurrentSessionDto {
  return {
    user: {
      currency: session.user.currency,
      id: session.user.id,
      email: session.user.email,
      emailVerified: session.user.emailVerified,
      displayName: profile.displayName,
      photo: profile.photo,
    },
    sessionId: session.id,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt.toISOString(),
    idleExpiresAt: session.idleExpiresAt.toISOString(),
  };
}

@ApiTags('identity')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ type: HttpErrorDto })
@ApiForbiddenResponse({ type: HttpErrorDto })
@ApiTooManyRequestsResponse({ type: HttpErrorDto })
@ApiUnprocessableEntityResponse({ type: HttpErrorDto })
@ApiBadRequestResponse({ type: HttpErrorDto })
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(RecoveryService) private readonly recovery: RecoveryService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  @Public()
  @Post('register')
  @ApiOperation({ operationId: 'registerAccount', security: [] })
  @ApiBody({ type: RegisterDto })
  @ApiCreatedResponse({ type: CurrentSessionDto })
  @ApiConflictResponse({ type: HttpErrorDto })
  async register(
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CurrentSessionDto> {
    const result = await this.identity.register(parseAuthInput(registerSchema, body));
    writeSessionCookie(reply, this.environment, result.token, result.session.expiresAt);
    return currentSessionDto(result.session, result.profile);
  }

  @Public()
  @Post('login')
  @ApiOperation({ operationId: 'login', security: [] })
  @HttpCode(200)
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ type: CurrentSessionDto })
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CurrentSessionDto> {
    const input = parseAuthInput(loginSchema, body);
    const result = await this.identity.login(input.email, input.password);
    writeSessionCookie(reply, this.environment, result.token, result.session.expiresAt);
    return currentSessionDto(result.session, result.profile);
  }

  @Public()
  @Get('recovery')
  @ApiOperation({ operationId: 'getRecoverySettings', security: [] })
  @ApiOkResponse({ type: RecoverySettingsDto })
  recoverySettings(): RecoverySettingsDto {
    return { enabled: this.environment.EMAIL_ENABLED };
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(204)
  @ApiOperation({ operationId: 'requestPasswordReset', security: [] })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiNoContentResponse()
  async forgotPassword(@Body() body: unknown) {
    const { email, locale } = parseAuthInput(mailLanguage.extend({ email: emailSchema }), body);
    await this.recovery.request(email, locale);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(204)
  @ApiOperation({ operationId: 'resetPasswordWithToken', security: [] })
  @ApiBody({ type: ResetPasswordDto })
  @ApiNoContentResponse()
  async resetPassword(@Body() body: unknown) {
    const { token, password } = parseAuthInput(
      mailToken.extend({ password: passwordSchema }),
      body,
    );
    await this.recovery.reset(token, password);
  }

  @Post('request-verification')
  @HttpCode(204)
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({ type: MailLanguageDto })
  @ApiNoContentResponse()
  async requestVerification(@CurrentSession() session: SessionRecord, @Body() body: unknown) {
    const { locale } = parseAuthInput(mailLanguage, body);
    await this.recovery.request(session, locale);
  }

  @Post('verify-email')
  @HttpCode(204)
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({ type: MailTokenDto })
  @ApiNoContentResponse()
  async verifyEmail(@CurrentSession() session: SessionRecord, @Body() body: unknown) {
    const { token } = parseAuthInput(mailToken, body);
    await this.recovery.verify(session, token);
  }

  @Get('session')
  @ApiOkResponse({ type: CurrentSessionDto })
  async session(@CurrentSession() session: SessionRecord): Promise<CurrentSessionDto> {
    return currentSessionDto(session, await this.identity.readProfile(session));
  }

  @Patch('profile')
  @HttpCode(204)
  @RouteConfig({ bodyLimit: thumbnailWriteBodyLimit })
  @ApiOperation({
    operationId: 'updateProfile',
    summary: 'Update the signed-in user’s name, photo or both.',
  })
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({
    schema: {
      type: 'object',
      minProperties: 1,
      additionalProperties: false,
      properties: {
        displayName: {
          type: 'string',
          minLength: 1,
          maxLength: 80,
          pattern: displayNamePattern,
          description: 'Display name after trimming surrounding whitespace.',
        },
        photo: {
          type: 'string',
          nullable: true,
          maxLength: maxThumbnailLength,
          description: 'Base64 PNG, up to 96 × 96 pixels. Send null to remove.',
        },
      },
    },
  })
  @ApiNoContentResponse()
  async updateProfile(@CurrentSession() session: SessionRecord, @Body() body: unknown) {
    await this.identity.updateProfile(session, parseAuthInput(profileSchema, body));
  }

  @Get('sessions')
  @ApiOkResponse({ type: ActiveSessionDto, isArray: true })
  async sessions(@CurrentSession() current: SessionRecord): Promise<ActiveSessionDto[]> {
    return (await this.identity.listSessions(current)).map((session) => ({
      id: session.id,
      current: session.id === current.id,
      createdAt: session.createdAt.toISOString(),
      lastSeenAt: session.lastSeenAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
    }));
  }

  @Delete('sessions/:id')
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: HttpErrorDto })
  async revoke(
    @CurrentSession() current: SessionRecord,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.identity.revokeSession(current, parseAuthInput(z.uuid(), id));
    if (id === current.id) clearSessionCookie(reply, this.environment);
  }

  @Post('delete-account')
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({ type: DeleteAccountDto })
  @HttpCode(204)
  @ApiNoContentResponse()
  async deleteAccount(
    @CurrentSession() session: SessionRecord,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    const { password } = parseAuthInput(z.strictObject({ password: passwordSchema }), body);
    await this.identity.deleteAccount(session, password);
    clearSessionCookie(reply, this.environment);
  }

  @Post('logout')
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({ schema: { type: 'object', additionalProperties: false } })
  @HttpCode(204)
  @ApiNoContentResponse()
  async logout(
    @CurrentSession() session: SessionRecord,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.identity.revokeSession(session, session.id);
    clearSessionCookie(reply, this.environment);
  }

  @Post('logout-all')
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({ schema: { type: 'object', additionalProperties: false } })
  @HttpCode(204)
  @ApiNoContentResponse()
  async logoutAll(
    @CurrentSession() session: SessionRecord,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.identity.logoutAll(session);
    clearSessionCookie(reply, this.environment);
  }
}
