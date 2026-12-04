import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { sessionKey } from '../../app/query-client';
import {
  confirmVerification,
  recoveryError,
  requestVerification,
  useRecoverySettings,
} from './recovery-api';

export function MailVerification({ verified }: { verified: boolean }) {
  const { t } = useTranslation('auth');
  const settings = useRecoverySettings();
  const client = useQueryClient();
  const form = useForm({ defaultValues: { code: '' } });
  const request = useMutation({ mutationFn: requestVerification });
  const confirm = useMutation({
    mutationFn: () => confirmVerification(form.getValues('code').trim()),
    onSuccess: async () => {
      form.reset();
      await client.invalidateQueries({ queryKey: sessionKey });
    },
  });
  if (settings.isPending) return <LoadingState />;
  if (settings.isError) return <ConnectionError retry={() => void settings.refetch()} />;
  if (!settings.data.enabled) return <p className="field-hint">{t('recoveryHelp')}</p>;
  if (verified) return <p role="status">{t('verified')}</p>;
  return (
    <div>
      <p>{t('verificationHint')}</p>
      <Button variant="outline" disabled={request.isPending} onClick={() => request.mutate()}>
        {t('sendCode')}
      </Button>
      {request.isSuccess && <p role="status">{t('codeSent')}</p>}
      {request.isError && (
        <p className="feedback-banner feedback-banner--error" role="alert">
          {t(recoveryError(request.error))}
        </p>
      )}
      <form onSubmit={form.handleSubmit(() => confirm.mutate())}>
        <div className="form-field">
          <label htmlFor="mail-code">{t('mailCode')}</label>
          <Input
            id="mail-code"
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            required
            {...form.register('code')}
          />
        </div>
        {confirm.isError && (
          <p className="feedback-banner feedback-banner--error" role="alert">
            {t(recoveryError(confirm.error))}
          </p>
        )}
        <Button type="submit" disabled={confirm.isPending}>
          {t('verifyAction')}
        </Button>
      </form>
    </div>
  );
}
