import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export function Brand({ to }: { to: string }) {
  const { t } = useTranslation('common');
  return (
    <Link className="brand" to={to}>
      <span className="brand-mark" aria-hidden="true" />
      {t('appName')}
    </Link>
  );
}
