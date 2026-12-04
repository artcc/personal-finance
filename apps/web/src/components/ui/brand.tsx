import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export function Brand({ to, onClick }: { to: string; onClick?: () => void }) {
  const { t } = useTranslation('common');
  return (
    <Link className="brand" to={to} onClick={onClick}>
      <span className="brand-mark" aria-hidden="true" />
      {t('appName')}
    </Link>
  );
}
