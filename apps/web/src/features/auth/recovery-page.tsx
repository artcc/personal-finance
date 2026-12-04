import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { AccessLayout } from './access-layout';
import { Input } from '../../components/ui/input';
import { PasswordInput } from '../../components/ui/password-input';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { revalidateAfterPasswordReset } from '../../app/query-client';
import { recoveryError, requestReset, submitReset, useRecoverySettings } from './recovery-api';

export function RecoveryPage({ reset }: { reset: boolean }) {
  const { hash } = useLocation();
  return <RecoveryForm key={hash} token={reset ? hash.slice(1) : undefined} />;
}

function RecoveryForm({ token }: { token: string | undefined }) {
  const reset = token !== undefined;
  const { t } = useTranslation('auth');
  const settings = useRecoverySettings();
  useEffect(() => {
    if (reset && window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, [reset]);
  const form = useForm({ defaultValues: { email: '', password: '', confirmation: '' } });
  const mutation = useMutation({
    mutationFn: async () => {
      if (reset) {
        await submitReset(token, form.getValues('password'));
        await revalidateAfterPasswordReset();
      } else {
        await requestReset(form.getValues('email'));
      }
      form.reset();
    },
  });
  const invalid = reset && !/^[A-Za-z0-9_-]{43}$/.test(token);
  return (
    <AccessLayout title={t(reset ? 'resetTitle' : 'recoveryTitle')}>
      {settings.isPending ? (
        <LoadingState />
      ) : settings.isError ? (
        <ConnectionError retry={() => void settings.refetch()} />
      ) : !settings.data.enabled ? (
        <p>{t('recoveryHelp')}</p>
      ) : mutation.isSuccess ? (
        <>
          <p role="status">{t(reset ? 'resetComplete' : 'requestComplete')}</p>
          {!reset && (
            <Button className="access-submit" variant="outline" onClick={() => mutation.reset()}>
              {t('requestAnotherLink')}
            </Button>
          )}
        </>
      ) : invalid ? (
        <p role="alert">{t('invalidToken')}</p>
      ) : (
        <form onSubmit={form.handleSubmit(() => mutation.mutate())} aria-busy={mutation.isPending}>
          <fieldset disabled={mutation.isPending}>
            {reset ? (
              <>
                <div className="form-field">
                  <label htmlFor="password">{t('newPassword')}</label>
                  <PasswordInput
                    id="password"
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={128}
                    aria-describedby="password-hint"
                    {...form.register('password')}
                  />
                  <p className="field-hint" id="password-hint">
                    {t('passwordHint')}
                  </p>
                </div>
                <div className="form-field">
                  <label htmlFor="confirmation">{t('confirmation')}</label>
                  <PasswordInput
                    id="confirmation"
                    autoComplete="new-password"
                    required
                    maxLength={128}
                    aria-invalid={Boolean(form.formState.errors.confirmation)}
                    aria-describedby={
                      form.formState.errors.confirmation ? 'confirmation-error' : undefined
                    }
                    {...form.register('confirmation', {
                      validate: (value) => value === form.getValues('password'),
                    })}
                  />
                  {form.formState.errors.confirmation && (
                    <p id="confirmation-error" className="field-error" role="alert">
                      {t('validation.passwordMismatch')}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <>
                <p id="request-hint">{t('requestHint')}</p>
                <div className="form-field">
                  <label htmlFor="email">{t('email')}</label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    aria-describedby="request-hint"
                    {...form.register('email')}
                  />
                </div>
              </>
            )}
            {mutation.isError && (
              <p className="feedback-banner feedback-banner--error" role="alert">
                {t(recoveryError(mutation.error))}
              </p>
            )}
            <Button type="submit" className="access-submit">
              {t(mutation.isPending ? 'submitting' : reset ? 'resetAction' : 'requestAction')}
            </Button>
          </fieldset>
        </form>
      )}
      {reset && !mutation.isSuccess && settings.data?.enabled && (
        <p>
          <Link className="access-link" to="/forgot-password">
            {t('requestAnotherLink')}
          </Link>
        </p>
      )}
    </AccessLayout>
  );
}
