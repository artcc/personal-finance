import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { sortByLabel } from '../../i18n/options';

type Props = Omit<ComponentProps<'select'>, 'children'> & {
  options: readonly { value: string | number; label: string; disabled?: boolean }[];
  placeholder?: string;
};

export function Select({ options, placeholder, ...props }: Props) {
  const { i18n } = useTranslation();
  return (
    <select className="form-input" {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {sortByLabel(options, i18n.language).map(({ value, label, disabled }) => (
        <option key={value} value={value} disabled={disabled}>
          {label}
        </option>
      ))}
    </select>
  );
}
