export type IdentityErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'INCORRECT_PASSWORD'
  | 'REGISTRATION_FAILED'
  | 'AUTH_REQUIRED'
  | 'CSRF_REJECTED'
  | 'AUTH_BUSY'
  | 'INVALID_MAIL_TOKEN'
  | 'RECOVERY_DISABLED'
  | 'SESSION_NOT_FOUND';

export class IdentityError extends Error {
  constructor(readonly code: IdentityErrorCode) {
    super(code);
    this.name = 'IdentityError';
  }
}
