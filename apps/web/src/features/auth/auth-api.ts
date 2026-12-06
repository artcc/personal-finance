import type { operations } from '@personal-finance/api-client';
import { api } from '../../lib/api';
import { requireData, requireSuccess } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';
import { currentSessionId, queryClient, revalidateSessionAcrossTabs } from '../../app/query-client';
import { clearSession, sessionKey } from './session';
import type { Session } from './session';

export async function login(input: { email: string; password: string }): Promise<Session> {
  return requireData(await api.POST('/api/v1/auth/login', { body: input }));
}

export async function register(input: {
  displayName: string;
  email: string;
  password: string;
}): Promise<Session> {
  return requireData(await api.POST('/api/v1/auth/register', { body: input }));
}

export async function saveProfile(
  session: Session,
  changes: operations['updateProfile']['requestBody']['content']['application/json'],
) {
  requireSuccess(
    await api.PATCH('/api/v1/auth/profile', {
      params: { header: { 'X-CSRF-Token': session.csrfToken } },
      body: changes,
    }),
  );
  const updated = queryClient.setQueryData<Session | null>(sessionKey, (current) =>
    current?.sessionId === session.sessionId
      ? { ...current, user: { ...current.user, ...changes } }
      : undefined,
  );
  if (updated) void revalidateSessionAcrossTabs();
  return updated?.user;
}

export async function logout(all = false): Promise<void> {
  const sessionId = currentSessionId();
  const result = all
    ? await api.POST('/api/v1/auth/logout-all', { body: {}, params: { header: csrfHeaders() } })
    : await api.POST('/api/v1/auth/logout', { body: {}, params: { header: csrfHeaders() } });
  if (result.response.status !== 401) requireSuccess(result);
  if (!currentSessionId() || sessionId === currentSessionId()) await clearSession();
}

export async function revokeSession(id: string): Promise<void> {
  const current = queryClient.getQueryData<Session | null>(sessionKey);
  requireSuccess(
    await api.DELETE('/api/v1/auth/sessions/{id}', {
      params: { path: { id }, header: csrfHeaders() },
    }),
  );
  if (current?.sessionId === id && currentSessionId() === id) await clearSession();
  else await queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
}

export async function deleteAccount(password: string): Promise<void> {
  const sessionId = currentSessionId();
  requireSuccess(
    await api.POST('/api/v1/auth/delete-account', {
      body: { password },
      params: { header: csrfHeaders() },
    }),
  );
  if (sessionId === currentSessionId()) await clearSession();
}
