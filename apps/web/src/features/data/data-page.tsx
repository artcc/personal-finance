import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { components } from '@personal-finance/api-client';
import { api } from '../../lib/api';
import { ApiError, requireData, requireSuccess } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';
import { clearPrivateQueries, queryClient } from '../../app/query-client';
import { sessionKey } from '../auth/session';
import type { Session } from '../auth/session';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { Field, FinanceError, ResourceDialog } from '../finance/shared';

const maximumBytes = 32 * 1024 * 1024;
type Preview = components['schemas']['ImportPreviewDto'];
function jsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function DataPage() {
  const { t } = useTranslation('data');
  const session = useOutletContext<Session>();
  const [document, setDocument] = useState<Record<string, unknown> | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState<unknown>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [deletionVersion, setDeletionVersion] = useState<string | null>(null);
  const [imported, setImported] = useState<number | null>(null);
  const selection = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const sameUser = () =>
    queryClient.getQueryData<Session | null>(sessionKey)?.user.id === session.user.id;
  const download = useMutation({
    gcTime: 0,
    mutationFn: async () => requireData(await api.GET('/api/v1/data/export', { parseAs: 'blob' })),
    onSuccess: (blob) => {
      if (!sameUser()) return;
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = 'personal-finance.json';
      window.document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  const review = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      if (!document) throw new ApiError('INVALID_DATA_FILE');
      return requireData(
        await api.POST('/api/v1/data/import-preview', {
          params: { header: csrfHeaders() },
          body: document,
        }),
      );
    },
    onSuccess: (value) => {
      if (sameUser()) setPreview(value);
    },
  });
  const restore = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      if (!document || !preview || !confirmed) throw new ApiError('INVALID_DATA_FILE');
      return requireData(
        await api.POST('/api/v1/data/import', {
          params: { header: csrfHeaders() },
          body: { document, fingerprint: preview.fingerprint },
        }),
      );
    },
    onSuccess: (result) => {
      if (!sameUser()) return;
      clearPrivateQueries();
      setImported(result.totalRecords);
      setDocument(null);
      setPreview(null);
      setConfirmed(false);
      setFileName('');
      if (input.current) input.current.value = '';
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'IMPORT_PREVIEW_CHANGED') {
        setPreview(null);
        setConfirmed(false);
      }
    },
  });
  const prepareDeletion = useMutation({
    mutationFn: async () => requireData(await api.GET('/api/v1/data/deletion-preview')),
    onSuccess: ({ version }) => {
      if (sameUser()) setDeletionVersion(version);
    },
  });
  const remove = useMutation({
    gcTime: 0,
    mutationFn: async (version: string) =>
      requireSuccess(
        await api.DELETE('/api/v1/data', {
          params: { header: csrfHeaders() },
          body: { version },
        }),
      ),
    onSuccess: () => {
      if (!sameUser()) return;
      clearPrivateQueries();
      setDeletionVersion(null);
      void chooseFile(undefined);
      if (input.current) input.current.value = '';
    },
  });
  const busy =
    review.isPending ||
    restore.isPending ||
    loadingFile ||
    prepareDeletion.isPending ||
    remove.isPending;
  async function chooseFile(file: File | undefined): Promise<void> {
    const generation = ++selection.current;
    setFileError(null);
    setDocument(null);
    setPreview(null);
    setConfirmed(false);
    setImported(null);
    review.reset();
    restore.reset();
    setFileName(file?.name ?? '');
    if (!file) return;
    if (file.size > maximumBytes) {
      setFileError(new ApiError('DATA_FILE_TOO_LARGE'));
      return;
    }
    setLoadingFile(true);
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!jsonObject(parsed)) throw new ApiError('INVALID_DATA_FILE');
      if (selection.current === generation) setDocument(parsed);
    } catch (error) {
      if (selection.current === generation)
        setFileError(error instanceof ApiError ? error : new ApiError('INVALID_DATA_FILE'));
    } finally {
      if (selection.current === generation) setLoadingFile(false);
    }
  }
  return (
    <>
      <header className="private-page-heading">
        <h1>{t('title')}</h1>
        <p>{t('description')}</p>
      </header>
      <div className="data-transfer-grid">
        <section className="planning-panel">
          <span className="account-emblem">
            <Icon name="data" />
          </span>
          <h2>{t('exportTitle')}</h2>
          <p className="form-intro">{t('exportHint')}</p>
          <Button disabled={download.isPending || busy} onClick={() => download.mutate()}>
            {t(download.isPending ? 'exporting' : 'exportAction')}
          </Button>
          {download.isError && <FinanceError error={download.error} />}
          <p className="field-hint data-transfer-note">{t('credentialsExcluded')}</p>
        </section>
        <section className="planning-panel">
          <span className="account-emblem">
            <Icon name="income" />
          </span>
          <h2>{t('importTitle')}</h2>
          <p className="form-intro">{t('importHint')}</p>
          <Field id="json-file" label={t('file')} hint={t('fileLimit')}>
            <input
              ref={input}
              id="json-file"
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(event) => {
                remove.reset();
                void chooseFile(event.target.files?.[0]);
              }}
            />
          </Field>
          {fileName && <p className="field-hint">{fileName}</p>}
          {loadingFile && <p role="status">{t('reading')}</p>}
          {fileError !== null && <FinanceError error={fileError} />}
          {review.isError && <FinanceError error={review.error} />}
          {restore.isError && <FinanceError error={restore.error} />}
          {document && !preview && (
            <Button disabled={busy} onClick={() => review.mutate()}>
              {t(review.isPending ? 'reviewing' : 'reviewAction')}
            </Button>
          )}
          {preview && (
            <section className="import-review">
              <h3>{t('reviewTitle', { count: preview.totalRecords })}</h3>
              <dl>
                {Object.entries(preview.counts)
                  .filter(([, count]) => count > 0)
                  .map(([key, count]) => (
                    <div key={key}>
                      <dt>{t(`collections.${key}`, { defaultValue: t('otherRecords') })}</dt>
                      <dd>{count}</dd>
                    </div>
                  ))}
              </dl>
              {!preview.canImport ? (
                <p className="feedback-banner feedback-banner--error" role="alert">
                  {t('workspaceNotEmpty')}
                </p>
              ) : preview.totalRecords === 0 ? (
                <p className="field-hint">{t('emptyFile')}</p>
              ) : (
                <>
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      disabled={restore.isPending}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    />
                    {t('confirmImport')}
                  </label>
                  <Button disabled={!confirmed || busy} onClick={() => restore.mutate()}>
                    {t(restore.isPending ? 'importing' : 'importAction')}
                  </Button>
                </>
              )}
            </section>
          )}
          {imported !== null && (
            <p className="data-import-success" role="status">
              {t('importSuccess', { count: imported })}
            </p>
          )}
        </section>
        <section className="planning-panel deletion-panel">
          <h2>{t('resetWorkspaceTitle')}</h2>
          <p className="form-intro">{t('deleteHint')}</p>
          <Button
            variant="danger"
            disabled={busy || download.isPending}
            onClick={() => {
              remove.reset();
              prepareDeletion.mutate();
            }}
          >
            {t('deleteAction')}
          </Button>
          {prepareDeletion.isError && <FinanceError error={prepareDeletion.error} />}
          {remove.isSuccess && (
            <p className="data-import-success" role="status">
              {t('deleteSuccess')}
            </p>
          )}
        </section>
      </div>
      {deletionVersion && (
        <ResourceDialog
          title={t('deleteTitle')}
          busy={remove.isPending}
          onClose={() => setDeletionVersion(null)}
        >
          <p>{t('deleteHint')}</p>
          {remove.isError && <FinanceError error={remove.error} />}
          <div className="dialog-actions">
            <Button
              variant="outline"
              disabled={remove.isPending}
              onClick={() => setDeletionVersion(null)}
            >
              {t('finance:cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={
                remove.isPending ||
                (remove.error instanceof ApiError && remove.error.code === 'VERSION_CONFLICT')
              }
              onClick={() => remove.mutate(deletionVersion)}
            >
              {t('deleteAction')}
            </Button>
          </div>
        </ResourceDialog>
      )}
    </>
  );
}
