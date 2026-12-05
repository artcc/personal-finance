import { Select } from '../../components/ui/select';
import { useId } from 'react';
import { sortByLabel } from '../../i18n/options';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import type { RecordView } from '../../i18n/preferences';
import type { sourceOrders } from './use-record-view';

type ViewProps = {
  view: RecordView;
  changeView: (next: RecordView) => void;
};

export function RecordViewSwitch({ view, changeView }: ViewProps) {
  const { t, i18n } = useTranslation('finance');
  return (
    <div className="view-switch" role="group" aria-label={t('display.view')}>
      {sortByLabel(
        (['list', 'cards'] as const).map((value) => ({ value, label: t(`display.${value}`) })),
        i18n.language,
      ).map(({ value, label }) => (
        <Button
          key={value}
          variant={view === value ? 'default' : 'outline'}
          aria-pressed={view === value}
          onClick={() => changeView(value)}
        >
          <Icon name={value} />
          {label}
        </Button>
      ))}
    </div>
  );
}

export function RecordDisplay<T extends (typeof sourceOrders)[number]>({
  view,
  changeView,
  orders,
  order,
  onOrder,
}: ViewProps & {
  orders: readonly T[];
  order: T;
  onOrder: (next: T) => void;
}) {
  const { t } = useTranslation('finance');
  const id = useId();
  return (
    <div className="record-display">
      <RecordViewSwitch view={view} changeView={changeView} />
      <div className="record-order">
        <label htmlFor={id}>{t('display.order')}</label>
        <Select
          id={id}
          value={order}
          onChange={(event) => {
            const next = orders.find((value) => value === event.target.value);
            if (next) onOrder(next);
          }}
          options={orders.map((value) => ({ value, label: t(`display.${value}`) }))}
        />
      </div>
    </div>
  );
}
