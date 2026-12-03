import { useQuery } from '@tanstack/react-query';
import { activeLanguage } from '../../i18n/preferences';
import { api } from '../../lib/api';
import { ApiError, requireData, requireSuccess } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';

export function useRecoverySettings() {
  return useQuery({
    queryKey: ['auth', 'recovery'],
    queryFn: async ({ signal }) => requireData(await api.GET('/api/v1/auth/recovery', { signal })),
  });
}

export async function requestReset(email: string) {
  requireSuccess(
    await api.POST('/api/v1/auth/forgot-password', { body: { email, locale: activeLanguage() } }),
  );
}

export async function submitReset(token: string, password: string) {
  requireSuccess(await api.POST('/api/v1/auth/reset-password', { body: { token, password } }));
}

export async function requestVerification() {
  requireSuccess(
    await api.POST('/api/v1/auth/request-verification', {
      body: { locale: activeLanguage() },
      params: { header: csrfHeaders() },
    }),
  );
}

export async function confirmVerification(token: string) {
  requireSuccess(
    await api.POST('/api/v1/auth/verify-email', {
      body: { token },
      params: { header: csrfHeaders() },
    }),
  );
}

export function recoveryError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_AUTH_INPUT') return 'errors.invalidInput';
    if (error.code === 'INVALID_MAIL_TOKEN') return 'invalidToken';
    if (error.code === 'RECOVERY_DISABLED') return 'recoveryHelp';
    if (error.code === 'AUTH_RATE_LIMITED') return 'errors.rateLimited';
    if (error.code === 'AUTH_BUSY') return 'errors.busy';
  }
  return 'errors.unexpected';
}
