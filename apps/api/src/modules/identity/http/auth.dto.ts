import { ApiProperty } from '@nestjs/swagger';
import { currencies, type Currency } from '../../../shared/domain/currency.js';
import { mailLocales, type MailLocale } from '../application/identity.ports.js';
import { displayNamePattern } from './auth.validation.js';

export class LoginDto {
  @ApiProperty({ type: String, format: 'email', maxLength: 254 })
  email!: string;
  @ApiProperty({ type: String, minLength: 12, maxLength: 128, writeOnly: true })
  password!: string;
}

export class DeleteAccountDto {
  @ApiProperty({ type: String, minLength: 12, maxLength: 128, writeOnly: true })
  password!: string;
}

export class RegisterDto extends LoginDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 80, pattern: displayNamePattern })
  displayName!: string;
}

export class UserIdentityDto {
  @ApiProperty({ type: String, nullable: true, description: 'Base64 PNG profile thumbnail.' })
  photo!: string | null;
  @ApiProperty({ type: Boolean }) emailVerified!: boolean;
  @ApiProperty({ type: String, enum: [...currencies] }) currency!: Currency;
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;
  @ApiProperty({ type: String, format: 'email' })
  email!: string;
  @ApiProperty({ type: String })
  displayName!: string;
}

export class CurrentSessionDto {
  @ApiProperty({ type: () => UserIdentityDto })
  user!: UserIdentityDto;
  @ApiProperty({ type: String, format: 'uuid' })
  sessionId!: string;
  @ApiProperty({ type: String })
  csrfToken!: string;
  @ApiProperty({ type: String, format: 'date-time' })
  expiresAt!: string;
  @ApiProperty({ type: String, format: 'date-time' })
  idleExpiresAt!: string;
}

export class ActiveSessionDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;
  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time' })
  lastSeenAt!: string;
  @ApiProperty({ type: String, format: 'date-time' })
  expiresAt!: string;
  @ApiProperty({ type: Boolean })
  current!: boolean;
}

export class RecoverySettingsDto {
  @ApiProperty({ type: Boolean }) enabled!: boolean;
}

export class MailLanguageDto {
  @ApiProperty({ type: String, enum: [...mailLocales] }) locale!: MailLocale;
}

export class ForgotPasswordDto extends MailLanguageDto {
  @ApiProperty({ type: String, format: 'email', maxLength: 254 }) email!: string;
}

export class MailTokenDto {
  @ApiProperty({ type: String, pattern: '^[A-Za-z0-9_-]{43}$', writeOnly: true }) token!: string;
}

export class ResetPasswordDto extends MailTokenDto {
  @ApiProperty({ type: String, minLength: 12, maxLength: 128, writeOnly: true }) password!: string;
}
