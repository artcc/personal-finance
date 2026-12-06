import { useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { RecordImageField } from '../finance/record-image';
import { saveProfile } from './auth-api';
import type { Session } from './session';

const profileSchema = z.object({
  displayName: z.string().trim().min(1, 'nameRequired').max(80, 'nameLength'),
  photo: z.string().nullable(),
});

export function ProfilePage() {
  const { t } = useTranslation(['security', 'shell', 'finance', 'auth']);
  const session = useOutletContext<Session>();
  const { user } = session;
  const [imageBusy, setImageBusy] = useState(false);
  const form = useForm({
    resolver: zodResolver(profileSchema),
    values: { displayName: user.displayName, photo: user.photo },
    resetOptions: { keepDirtyValues: true },
  });
  const { dirtyFields, isDirty, errors } = form.formState;
  const { field: photo } = useController({ control: form.control, name: 'photo' });
  const save = useMutation({
    mutationFn: async (values: z.infer<typeof profileSchema>) => {
      const saved = await saveProfile(session, {
        ...(dirtyFields.displayName && { displayName: values.displayName }),
        ...(dirtyFields.photo && { photo: values.photo }),
      });
      if (saved)
        form.reset(
          { displayName: saved.displayName, photo: saved.photo },
          { keepDirtyValues: false },
        );
    },
  });

  return (
    <>
      <header className="private-page-heading">
        <h1>{t('shell:profile')}</h1>
      </header>
      <form
        className="planning-panel settings-panel"
        noValidate
        onSubmit={form.handleSubmit((values) => {
          if (isDirty && !imageBusy && !save.isPending) save.mutate(values);
        })}
      >
        <fieldset disabled={save.isPending || imageBusy}>
          <div className="form-field">
            <label htmlFor="profile-name">{t('name')}</label>
            <Input
              id="profile-name"
              autoComplete="name"
              required
              maxLength={80}
              aria-invalid={Boolean(errors.displayName)}
              aria-describedby={errors.displayName ? 'profile-name-error' : undefined}
              {...form.register('displayName')}
            />
            {errors.displayName && (
              <p id="profile-name-error" className="field-error">
                {t(`auth:validation.${errors.displayName.message}`)}
              </p>
            )}
          </div>
          <RecordImageField
            icon="profile"
            label={t('photo')}
            image={photo.value}
            onBusy={setImageBusy}
            onChange={photo.onChange}
          />
          <div className="form-field">
            <label htmlFor="profile-email">{t('email')}</label>
            <Input
              id="profile-email"
              readOnly
              value={user.email}
              aria-describedby="profile-email-hint"
            />
            <p id="profile-email-hint" className="field-hint">
              {t('emailReadOnlyHint')}
            </p>
          </div>
          {save.isError && (
            <p role="alert" className="feedback-banner feedback-banner--error">
              {t('actionError')}
            </p>
          )}
          {save.isSuccess && !isDirty && <p role="status">{t('profileSaved')}</p>}
          <Button type="submit" disabled={!isDirty}>
            {t(save.isPending ? 'finance:saving' : 'finance:save')}
          </Button>
        </fieldset>
      </form>
    </>
  );
}
