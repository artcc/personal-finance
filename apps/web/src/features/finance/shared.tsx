import { cloneElement, useEffect, useRef } from 'react';
import type { AriaAttributes, ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { ApiError } from '../../lib/api-error';

export function FinanceError({ error }: { error: unknown }) {
  const { t } = useTranslation('finance');
  const codes: Record<string, string> = {
    VERSION_CONFLICT: 'conflict',
    CURRENCY_LOCKED: 'currencyLocked',
    ARCHIVE_PREVIEW_CONFLICT: 'conflict',
    RECORD_IN_USE: 'recordInUse',
    RECORD_NOT_FOUND: 'notFound',
    DESTINATION_IN_USE: 'destinationInUse',
    DESTINATION_UNAVAILABLE: 'destinationUnavailable',
    ACCOUNT_NOT_FOUND: 'notFound',
    SPACE_NOT_FOUND: 'notFound',
    INCOME_SOURCE_NOT_FOUND: 'notFound',
    COMMITMENT_NOT_FOUND: 'notFound',
    DESTINATION_NOT_FOUND: 'notFound',
    RESOURCE_ARCHIVED: 'archived',
    INVALID_AMOUNT: 'invalidMoney',
    INVALID_DECIMAL: 'invalidDecimal',
    INVALID_EFFECTIVE_PERIOD: 'invalidPeriod',
    INVALID_DUE_SCHEDULE: 'invalidSchedule',
    INSTALLMENT_TOTAL_MISMATCH: 'installmentTotal',
    INVALID_RECEIPT_AMOUNT: 'invalidReceipt',
    INVALID_FINANCIAL_INPUT: 'invalidInput',
    PLAN_NOT_FOUND: 'notFound',
    PLAN_LINE_NOT_FOUND: 'notFound',
    PLAN_READ_ONLY: 'planReadOnly',
    PLAN_VERSION_CONFLICT: 'planConflict',
    PLAN_REFRESH_CONFLICT: 'planRefreshConflict',
    INVALID_PLANNING_SOURCE: 'invalidPlanSource',
    INVALID_ALLOCATION_DESTINATION: 'invalidAllocationDestination',
    INVALID_PLAN_INPUT: 'invalidPlanInput',
    ALLOCATION_MISMATCH: 'allocationMismatch',
    SHORTFALL_ACKNOWLEDGEMENT_REQUIRED: 'acknowledgeShortfall',
    FINANCING_NOT_FOUND: 'notFound',
    INVESTMENT_NOT_FOUND: 'notFound',
    INVESTMENT_ENTRY_NOT_FOUND: 'notFound',
    INVALID_PLANNING_LINK: 'invalidPlanningLink',
    PLANNING_SOURCE_LINKED: 'sourceLinked',
    LINKED_SOURCE_KIND_MISMATCH: 'linkedSourceKind',
    FUTURE_RECORD_DATE: 'futureRecord',
    INVALID_INVESTMENT_INPUT: 'invalidMovement',
    INSUFFICIENT_UNITS: 'insufficientUnits',
    INVALID_OPENING_RECORD: 'invalidOpening',
    INVALID_DATA_FILE: 'invalidDataFile',
    DATA_CURRENCY_MISMATCH: 'dataCurrencyMismatch',
    INCOMPATIBLE_DATA_FILE: 'incompatibleDataFile',
    DATA_FILE_TOO_LARGE: 'dataFileTooLarge',
    IMPORT_REQUIRES_EMPTY_WORKSPACE: 'importChanged',
    IMPORT_PREVIEW_CHANGED: 'importChanged',
  };
  return (
    <p role="alert" className="feedback-banner feedback-banner--error">
      {t(
        `errors.${error instanceof ApiError ? (codes[error.code] ?? 'unexpected') : 'unexpected'}`,
      )}
    </p>
  );
}

export function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  children: ReactElement<AriaAttributes>;
}) {
  const { t } = useTranslation('finance');
  const known = [
    'required',
    'invalidMoney',
    'positiveMoney',
    'invalidDecimal',
    'invalidMonth',
    'invalidDate',
    'invalidRecordDate',
    'invalidDay',
    'invalidInput',
    'accountRequired',
  ];
  const describedBy = [
    children.props['aria-describedby'],
    hint && `${id}-hint`,
    error && `${id}-error`,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, {
        'aria-invalid': error ? true : children.props['aria-invalid'],
        'aria-describedby': describedBy || undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {t(`validation.${known.includes(error) ? error : 'invalidInput'}`)}
        </p>
      )}
    </div>
  );
}

export function ResourceDialog({
  title,
  onClose,
  busy = false,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  busy?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation('finance');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      className={`resource-dialog${wide ? ' resource-dialog--wide' : ''}`}
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!busy) onClose();
      }}
    >
      <header className="resource-dialog-heading">
        <h2>{title}</h2>
        <Button variant="outline" disabled={busy} onClick={onClose} aria-label={t('close')}>
          <Icon name="close" />
        </Button>
      </header>
      {children}
    </dialog>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const { t } = useTranslation('finance');
  const pages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (page > pages) onChange(pages);
  }, [page, pages, onChange]);
  return (
    <nav className="pagination" aria-label={t('pagination')}>
      <span>{t('pageInfo', { page, pages, total })}</span>
      <div>
        <Button variant="outline" disabled={page === 1} onClick={() => onChange(page - 1)}>
          {t('previous')}
        </Button>
        <Button
          variant="outline"
          disabled={page * pageSize >= total}
          onClick={() => onChange(page + 1)}
        >
          {t('next')}
        </Button>
      </div>
    </nav>
  );
}
