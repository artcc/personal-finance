import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatTimestamp } from '../../i18n/dates';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { api } from '../../lib/api';
import { ApiError, requireData } from '../../lib/api-error';
import { PasswordInput } from '../../components/ui/password-input';
import { Field, ResourceDialog } from '../finance/shared';
import type { Session } from './session';
import { deleteAccount, logout, revokeSession } from './auth-api';
import { MailVerification } from './mail-verification';

export function SecurityPage() {
  const { t } = useTranslation('security');
  const session = useOutletContext<Session>();
  const confirmation = useRef<HTMLDialogElement>(null);
  const [deleting, setDeleting] = useState(false);
  const sessions = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: async ({ signal }) => requireData(await api.GET('/api/v1/auth/sessions', { signal })),
  });
  const revoke = useMutation({ mutationFn: revokeSession });
  const logoutAll = useMutation({ mutationFn: () => logout(true) });
  const date = (value: string) => formatTimestamp(value, true);
  return (
    <>
      <header className="private-page-heading">
        <h1>{t('title')}</h1>
        <p>{t('description')}</p>
      </header>
      <section className="security-profile" aria-labelledby="identity-heading">
        <h2 id="identity-heading">{t('identityTitle')}</h2>
        <dl>
          <div>
            <dt>{t('name')}</dt>
            <dd>{session.user.displayName}</dd>
          </div>
          <div>
            <dt>{t('email')}</dt>
            <dd>{session.user.email}</dd>
          </div>
        </dl>
        <section className="mail-verification">
          <h3>{t('verificationTitle')}</h3>
          <MailVerification key={session.sessionId} verified={session.user.emailVerified} />
        </section>
      </section>
      <section className="sessions-panel" aria-labelledby="sessions-heading">
        <div className="section-heading">
          <div>
            <h2 id="sessions-heading">{t('sessionsTitle')}</h2>
            <p>{t('sessionsDescription')}</p>
          </div>
          <Button variant="outline" onClick={() => confirmation.current?.showModal()}>
            {t('logoutAll')}
          </Button>
        </div>
        {(revoke.isError || logoutAll.isError) && (
          <p className="feedback-banner feedback-banner--error" role="alert">
            {t('actionError')}
          </p>
        )}
        {sessions.isPending ? (
          <LoadingState />
        ) : sessions.isError ? (
          <ConnectionError retry={() => void sessions.refetch()} />
        ) : (
          <ul className="session-list">
            {sessions.data.map((item) => (
              <li key={item.id}>
                <div className="session-item-main">
                  <span className="session-icon" aria-hidden="true">
                    <Icon name="security" />
                  </span>
                  <div>
                    <h3>{t(item.current ? 'currentSession' : 'otherSession')}</h3>
                    <p>{t('created', { date: date(item.createdAt) })}</p>
                    <p>{t('lastSeen', { date: date(item.lastSeenAt) })}</p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(item.id)}
                  aria-label={t('revokeLabel', { date: date(item.createdAt) })}
                >
                  {t('revoke')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="security-profile" aria-labelledby="delete-account-heading">
        <h2 id="delete-account-heading">{t('deleteAction')}</h2>
        <p className="form-intro">{t('deleteHint')}</p>
        <Button variant="danger" onClick={() => setDeleting(true)}>
          {t('deleteAction')}
        </Button>
      </section>
      {deleting && <DeleteAccountDialog onClose={() => setDeleting(false)} />}
      <dialog
        className="confirmation-dialog"
        ref={confirmation}
        aria-labelledby="logout-all-heading"
      >
        <h2 id="logout-all-heading">{t('confirmTitle')}</h2>
        <p>{t('confirmDescription')}</p>
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => confirmation.current?.close()}>
            {t('cancel')}
          </Button>
          <Button
            onClick={() => {
              confirmation.current?.close();
              logoutAll.mutate();
            }}
          >
            {t('confirmAction')}
          </Button>
        </div>
      </dialog>
    </>
  );
}

function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('security');
  const [password, setPassword] = useState('');
  const remove = useMutation({ gcTime: 0, mutationFn: () => deleteAccount(password) });
  return (
    <ResourceDialog title={t('deleteTitle')} onClose={onClose} busy={remove.isPending}>
      <p className="form-intro">{t('deleteHint')}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!remove.isPending && password) remove.mutate();
        }}
      >
        <Field id="delete-account-password" label={t('currentPassword')}>
          <PasswordInput
            id="delete-account-password"
            autoComplete="current-password"
            required
            maxLength={128}
            value={password}
            disabled={remove.isPending}
            onChange={(event) => {
              setPassword(event.target.value);
              remove.reset();
            }}
          />
        </Field>
        {remove.isError && (
          <p role="alert" className="feedback-banner feedback-banner--error">
            {t(
              remove.error instanceof ApiError &&
                ['INCORRECT_PASSWORD', 'INVALID_AUTH_INPUT'].includes(remove.error.code)
                ? 'incorrectPassword'
                : 'actionError',
            )}
          </p>
        )}
        <div className="dialog-actions">
          <Button variant="outline" disabled={remove.isPending} onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="danger" disabled={!password || remove.isPending}>
            {t('deleteAction')}
          </Button>
        </div>
      </form>
    </ResourceDialog>
  );
}
