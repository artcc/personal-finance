import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './icon';
import { Input } from './input';

type PasswordInputProps = Omit<ComponentProps<'input'>, 'type' | 'id'> & { id: string };

export function PasswordInput({ id, disabled, ...props }: PasswordInputProps) {
  const { t } = useTranslation('auth');
  const [visible, setVisible] = useState(false);
  const action = t(visible ? 'hidePassword' : 'showPassword');
  return (
    <div className="password-input">
      <Input
        {...props}
        id={id}
        disabled={disabled}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        spellCheck={false}
        autoCorrect="off"
      />
      <button
        type="button"
        disabled={disabled}
        aria-controls={id}
        aria-label={action}
        title={action}
        onClick={() => setVisible((previous) => !previous)}
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} />
      </button>
    </div>
  );
}
