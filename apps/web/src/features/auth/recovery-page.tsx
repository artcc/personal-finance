import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { Brand } from '../../components/ui/brand';
import { Input } from '../../components/ui/input';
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
    <main className="access-form-area recovery-page">
      <section className="access-form-card">
        <Brand to="/login" />
        <h1>{t(reset ? 'resetTitle' : 'forgotPassword')}</h1>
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
              <Button variant="outline" onClick={() => mutation.reset()}>
                {t('requestAction')}
              </Button>
            )}
          </>
        ) : invalid ? (
          <p role="alert">{t('invalidToken')}</p>
        ) : (
          <form onSubmit={form.handleSubmit(() => mutation.mutate())}>
            <fieldset disabled={mutation.isPending}>
              {reset ? (
                <>
                  <div className="form-field">
                    <label htmlFor="password">{t('newPassword')}</label>
                    <Input
                      id="password"
                      type="password"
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
                    <Input
                      id="confirmation"
                      type="password"
                      autoComplete="new-password"
                      required
                      maxLength={128}
                      aria-invalid={Boolean(form.formState.errors.confirmation)}
                      {...form.register('confirmation', {
                        validate: (value) => value === form.getValues('password'),
                      })}
                    />
                    {form.formState.errors.confirmation && (
                      <p role="alert">{t('validation.passwordMismatch')}</p>
                    )}
                  </div>
                </>
              ) : (
                <div className="form-field">
                  <p>{t('requestHint')}</p>
                  <label htmlFor="email">{t('email')}</label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    {...form.register('email')}
                  />
                </div>
              )}
              {mutation.isError && <p role="alert">{t(recoveryError(mutation.error))}</p>}
              <Button type="submit">{t(reset ? 'resetAction' : 'requestAction')}</Button>
            </fieldset>
          </form>
        )}
        {reset && !mutation.isSuccess && settings.data?.enabled && (
          <p>
            <Link to="/forgot-password">{t('requestAction')}</Link>
          </p>
        )}
        <p>
          <Link to="/login">{t('loginAction')}</Link>
        </p>
      </section>
    </main>
  );
}
