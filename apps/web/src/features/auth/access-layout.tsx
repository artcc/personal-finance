import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Brand } from '../../components/ui/brand';

export function AccessLayout({
  title,
  showRegistration = false,
  children,
}: {
  title: string;
  showRegistration?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation('auth');
  return (
    <main className="access-layout">
      <aside className="access-story">
        <Brand to="/login" />
        <div className="access-story-content">
          <p>{t('plannerTitle')}</p>
          <div className="access-illustration" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <span>↗</span>
          </div>
        </div>
      </aside>
      <section className="access-form-card" aria-labelledby="access-heading">
        <h1 id="access-heading">{title}</h1>
        {children}
        <footer className="access-footer">
          {showRegistration ? (
            <Link to="/register">{t('registerAction')}</Link>
          ) : (
            <Link to="/login">{t('backToLogin')}</Link>
          )}
        </footer>
      </section>
    </main>
  );
}
