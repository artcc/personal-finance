import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { sortByLabel } from '../../i18n/options';
import { Icon } from './icon';

type Props = Omit<ComponentProps<'select'>, 'children'> & {
  options: readonly { value: string | number; label: string; disabled?: boolean }[];
  placeholder?: string;
  preserveOrder?: boolean;
  leadingIcon?: ComponentProps<typeof Icon>['name'];
};

export function Select({
  options,
  placeholder,
  preserveOrder = false,
  leadingIcon,
  ...props
}: Props) {
  const { i18n } = useTranslation();
  const choices = preserveOrder ? options : sortByLabel(options, i18n.language);
  const control = (
    <select className="form-input" {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {choices.map(({ value, label, disabled }) => (
        <option key={value} value={value} disabled={disabled}>
          {label}
        </option>
      ))}
    </select>
  );
  return leadingIcon ? (
    <span className="select-with-icon">
      {control}
      <Icon name={leadingIcon} />
    </span>
  ) : (
    control
  );
}
