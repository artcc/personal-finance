import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode, RefCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Button } from './button';

const LoadingRequests = createContext<RefCallback<HTMLDivElement> | null>(null);

export function LoadingProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common');
  const [requests, setRequests] = useState<{ dialog: HTMLDialogElement | null }[]>([]);
  const register = useCallback<RefCallback<HTMLDivElement>>((element) => {
    if (!element) return;
    const request = { dialog: element.closest('dialog') };
    setRequests((current) => [...current, request]);
    return () => setRequests((current) => current.filter((item) => item !== request));
  }, []);
  // A native modal is above the document and makes outside status messages inaccessible.
  const dialog = requests.findLast((request) => request.dialog)?.dialog;
  return (
    <LoadingRequests.Provider value={register}>
      {children}
      {requests.length > 0 &&
        createPortal(
          <div className="app-loading" role="status">
            <span className="loading-indicator" aria-hidden="true" />
            <p>{t('loading')}</p>
          </div>,
          dialog ?? document.body,
        )}
    </LoadingRequests.Provider>
  );
}

export function LoadingState() {
  const register = useContext(LoadingRequests);
  return <div ref={register} className="loading-request" aria-hidden="true" />;
}

export function ConnectionError({
  retry,
  inline = false,
}: {
  retry: () => void;
  inline?: boolean;
}) {
  const { t } = useTranslation('common');
  return (
    <div className={inline ? 'feedback-banner feedback-banner--connection' : 'page-feedback'}>
      <p role="alert">{t('connectionError')}</p>
      <Button onClick={retry}>{t('retry')}</Button>
    </div>
  );
}
