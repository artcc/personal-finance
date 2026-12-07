import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { requireSuccess } from '../../lib/api-error';
import { csrfHeaders } from '../../lib/csrf';
import { Button } from '../../components/ui/button';
import { ResourceDialog, FinanceError } from './shared';
import { MonthPicker } from './month-picker';
import { ActionMenu, type MenuAction } from '../../components/ui/action-menu';

type Props = {
  id: string;
  version: number;
  name: string;
  userId: string;
  onEdit: (() => void) | undefined;
  editLabel?: string;
  additionalActions?: MenuAction[];
} & (
  | { kind: 'account' | 'space' | 'commitment' | 'income'; onArchive: (() => void) | undefined }
  | {
      kind: 'financing' | 'investment';
      month: string;
      archived: boolean;
      planningVersion: number | null;
    }
);

export function RecordActions(props: Props) {
  const { t } = useTranslation('finance');
  const client = useQueryClient();
  const [confirmation, setConfirmation] = useState<{
    action: 'delete' | 'archive';
    record: Props;
  } | null>(null);
  const [month, setMonth] = useState('');
  const asset = 'planningVersion' in props;
  const mutation = useMutation({
    mutationFn: async ({ action, record }: NonNullable<typeof confirmation>) => {
      const { id, kind, version: expectedVersion } = record;
      const header = csrfHeaders();
      if (action === 'archive' && 'planningVersion' in record)
        requireSuccess(
          await api.POST('/api/v1/records/{kind}/{id}/archive', {
            params: { path: { id, kind: record.kind }, header },
            body: {
              expectedVersion,
              archivedFromMonth: month,
              planningVersion: record.planningVersion,
            },
          }),
        );
      else if (action === 'delete')
        requireSuccess(
          await api.DELETE('/api/v1/records/{kind}/{id}', {
            params: { path: { id, kind }, header },
            body: { expectedVersion },
          }),
        );
    },
    onSuccess: async () => {
      setConfirmation(null);
      await client.invalidateQueries({ predicate: (query) => query.queryKey[1] === props.userId });
    },
  });
  const open = (next: 'delete' | 'archive') => {
    mutation.reset();
    if (asset) setMonth(props.month);
    setConfirmation({ action: next, record: props });
  };
  return (
    <>
      <ActionMenu
        name={props.name}
        actions={[
          { id: 'edit', label: props.editLabel ?? t('edit'), run: props.onEdit },
          {
            id: 'archive',
            label: t('archive'),
            run: asset ? (props.archived ? undefined : () => open('archive')) : props.onArchive,
          },
          { id: 'delete', label: t('delete'), run: () => open('delete') },
          ...(props.additionalActions ?? []),
        ]}
      />
      {confirmation && (
        <ResourceDialog
          title={`${t(confirmation.action)} · ${confirmation.record.name}`}
          busy={mutation.isPending}
          onClose={() => setConfirmation(null)}
        >
          {confirmation.action === 'archive' ? (
            <>
              {asset && props.planningVersion !== null && <p>{t('archiveAssetHint')}</p>}
              <MonthPicker
                month={month}
                onChange={setMonth}
                fieldLabel={t('effectiveMonth')}
                disabled={mutation.isPending}
              />
            </>
          ) : (
            <p>{t(asset && props.planningVersion !== null ? 'deleteLinkedHint' : 'deleteHint')}</p>
          )}
          {mutation.isError && <FinanceError error={mutation.error} />}
          <div className="dialog-actions">
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => setConfirmation(null)}
            >
              {t('cancel')}
            </Button>
            <Button disabled={mutation.isPending} onClick={() => mutation.mutate(confirmation)}>
              {t(confirmation.action)}
            </Button>
          </div>
        </ResourceDialog>
      )}
    </>
  );
}
