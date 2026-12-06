import { QueryObserver } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '../src/app/query-client';
import { clearSession, replaceSession, sessionKey } from '../src/features/auth/session';
import type { Session } from '../src/features/auth/session';
import { api } from '../src/lib/api';
import { saveProfile } from '../src/features/auth/auth-api';

const session: Session = {
  user: {
    currency: 'EUR',
    emailVerified: false,
    photo: null,
    id: 'user-a',
    email: 'user-a@example.test',
    displayName: 'Example user',
  },
  sessionId: 'session-a',
  csrfToken: 'example-csrf-token',
  expiresAt: '2026-09-21T12:00:00.000Z',
  idleExpiresAt: '2026-09-15T00:00:00.000Z',
};

afterEach(() => {
  queryClient.clear();
});

describe('Observable authentication cache transitions', () => {
  it('keeps a confirmed profile edit and concurrent changes when session revalidation fails', async () => {
    const current = { ...session, user: { ...session.user, photo: 'updated-in-another-tab' } };
    queryClient.setQueryData(sessionKey, current);
    const observer = new QueryObserver(queryClient, {
      queryKey: sessionKey,
      queryFn: async () => {
        throw new Error('Offline');
      },
    });
    const unsubscribe = observer.subscribe(() => {});
    try {
      vi.spyOn(api, 'PATCH').mockResolvedValue({
        data: undefined,
        response: new Response(null, { status: 204 }),
      });
      const updated = await saveProfile(session, { displayName: 'New name' });
      await vi.waitFor(() => expect(observer.getCurrentResult().isRefetchError).toBe(true));
      expect(updated).toEqual({ ...current.user, displayName: 'New name' });
      expect(queryClient.getQueryData(sessionKey)).toEqual({ ...current, user: updated });
    } finally {
      unsubscribe();
    }
  });

  it('does not apply a confirmed profile edit to a replacement session', async () => {
    await replaceSession(session);
    const next = { ...session, sessionId: 'session-b', user: { ...session.user, id: 'user-b' } };
    vi.spyOn(api, 'PATCH').mockImplementation(async () => {
      await replaceSession(next);
      return { data: undefined, response: new Response(null, { status: 204 }) };
    });
    expect(await saveProfile(session, { displayName: 'Old session edit' })).toBeUndefined();
    expect(queryClient.getQueryData(sessionKey)).toEqual(next);
  });
  it('ignores a late 401 after another session has replaced the requesting session', async () => {
    await replaceSession(session);
    const next = { ...session, sessionId: 'session-b' };
    const response = await api.GET('/api/v1/auth/sessions', {
      baseUrl: 'http://localhost',
      fetch: async () => {
        await replaceSession(next);
        return new Response(null, { status: 401 });
      },
    });
    expect(response.response.status).toBe(401);
    expect(queryClient.getQueryData(sessionKey)).toEqual(next);
    await api.GET('/api/v1/auth/sessions', {
      baseUrl: 'http://localhost',
      fetch: async () => new Response(null, { status: 401 }),
    });
    expect(queryClient.getQueryData(sessionKey)).toBeNull();
  });
  it('notifies an already mounted guard of logout while discarding private cached data', async () => {
    queryClient.setQueryData<Session | null>(sessionKey, session);
    queryClient.setQueryData(['accounts', session.user.id], [{ name: 'Private account' }]);
    queryClient.setQueryData(['auth', 'sessions'], [{ id: session.sessionId }]);
    const mutations = queryClient.getMutationCache();
    await mutations
      .build(queryClient, { mutationFn: async () => ({ privateResult: true }) })
      .execute(undefined);
    const observer = new QueryObserver<Session | null>(queryClient, {
      queryKey: sessionKey,
      enabled: false,
    });
    const observed: Array<Session | null | undefined> = [];
    const unsubscribe = observer.subscribe((result) => observed.push(result.data));
    try {
      await clearSession();
      expect(observer.getCurrentResult().data).toBeNull();
      expect(observed.at(-1)).toBeNull();
      expect(queryClient.getQueryData(['accounts', session.user.id])).toBeUndefined();
      expect(queryClient.getQueryData(['auth', 'sessions'])).toBeUndefined();
      expect(mutations.getAll()).toHaveLength(0);
    } finally {
      unsubscribe();
      observer.destroy();
    }
  });

  it('notifies an existing signed-out observer when a user signs in', async () => {
    queryClient.setQueryData<Session | null>(sessionKey, null);
    const observer = new QueryObserver<Session | null>(queryClient, {
      queryKey: sessionKey,
      enabled: false,
    });
    const observed: Array<Session | null | undefined> = [];
    const unsubscribe = observer.subscribe((result) => observed.push(result.data));
    try {
      await replaceSession(session);
      expect(observer.getCurrentResult().data).toEqual(session);
      expect(observed.at(-1)).toEqual(session);
    } finally {
      unsubscribe();
      observer.destroy();
    }
  });
});
