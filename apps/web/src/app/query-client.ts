import { QueryClient } from '@tanstack/react-query';
import type { components } from '@personal-finance/api-client';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: false } },
});
export const sessionKey = ['auth', 'session'] as const;
export function currentSessionId(): string | undefined {
  return queryClient.getQueryData<components['schemas']['CurrentSessionDto'] | null>(sessionKey)
    ?.sessionId;
}

export function clearPrivateQueries(): void {
  queryClient.removeQueries({
    predicate: (query) => !(query.queryKey[0] === 'auth' && query.queryKey[1] === 'session'),
  });
}

export function clearPrivateSessionData(): void {
  clearPrivateQueries();
  queryClient.getMutationCache().clear();
}

const channel =
  typeof window !== 'undefined' && 'BroadcastChannel' in window
    ? new BroadcastChannel('personal-finance-auth')
    : null;
if (channel)
  channel.onmessage = (event: MessageEvent<unknown>) => {
    if (event.data === 'revalidate') {
      void queryClient.invalidateQueries({ queryKey: sessionKey, exact: true });
      return;
    }
    if (event.data !== 'changed') return;
    clearPrivateSessionData();
    void queryClient.resetQueries({ queryKey: ['auth', 'session'], exact: true });
  };

export function notifySessionChanged(): void {
  channel?.postMessage('changed');
}

// A reset link may belong to a different account than this browser's session.
export function revalidateAfterPasswordReset() {
  channel?.postMessage('revalidate');
  return queryClient.invalidateQueries({ queryKey: sessionKey, exact: true, refetchType: 'all' });
}
