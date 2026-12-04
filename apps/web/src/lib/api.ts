import { createApiClient } from '@personal-finance/api-client';
import {
  clearPrivateSessionData,
  currentSessionId,
  queryClient,
  sessionKey,
} from '../app/query-client';

export const api = createApiClient();
const requestSessions = new WeakMap<Request, string | undefined>();

api.use({
  onRequest({ request }) {
    requestSessions.set(request, currentSessionId());
  },
  onResponse({ request, response, schemaPath }) {
    if (
      response.status === 401 &&
      schemaPath !== '/api/v1/auth/login' &&
      !request.signal.aborted &&
      requestSessions.get(request) === currentSessionId()
    ) {
      if (schemaPath !== '/api/v1/auth/session')
        void queryClient.cancelQueries({ queryKey: sessionKey });
      clearPrivateSessionData();
      queryClient.setQueryData(sessionKey, null);
    }
  },
});
