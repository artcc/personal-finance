import { useEffect, useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/ui/button';
import { Brand } from '../components/ui/brand';
import { Icon } from '../components/ui/icon';
import { ConnectionError, LoadingState } from '../components/ui/feedback';
import { logout } from '../features/auth/auth-api';
import { useSession } from '../features/auth/session';

export function AppShell() {
  const { t } = useTranslation(['shell', 'common']);
  const session = useSession();
  const drawer = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const planningMonth = /^\/planning\/(\d{4}-\d{2})(?:\/|$)/.exec(pathname)?.[1];
  const overviewPath = planningMonth ? `/planning/${planningMonth}` : '/';
  const allocationPath = planningMonth ? `/planning/${planningMonth}/allocation` : '/allocation';
  useEffect(() => {
    main.current?.focus();
  }, [pathname, session.data?.user.id]);
  const signOut = useMutation({ mutationFn: () => logout() });
  if (session.isPending) return <LoadingState />;
  if (session.isError) return <ConnectionError retry={() => void session.refetch()} />;
  if (!session.data) return <Navigate to="/login" replace />;
  const name = session.data.user.displayName;
  const navigation = (mobile = false) => (
    <>
      <Brand to="/" />
      <nav aria-label={t('navigation')} className="app-navigation">
        <p className="nav-section-label">{t('workspace')}</p>
        <NavLink to={overviewPath} end onClick={() => drawer.current?.close()}>
          <Icon name="overview" />
          {t('overview')}
        </NavLink>
        <NavLink to={allocationPath} onClick={() => drawer.current?.close()}>
          <Icon name="allocation" />
          {t('allocation')}
        </NavLink>
        {(['accounts', 'income', 'commitments', 'financing', 'investments'] as const).map(
          (item) => (
            <NavLink key={item} to={`/${item}`} onClick={() => drawer.current?.close()}>
              <Icon name={item} />
              {t(item)}
            </NavLink>
          ),
        )}
        <p className="nav-section-label nav-section-label--secondary">{t('account')}</p>
        <NavLink to="/settings/preferences" onClick={() => drawer.current?.close()}>
          <Icon name="preferences" />
          {t('preferences:title')}
        </NavLink>
        <NavLink to="/settings/security" onClick={() => drawer.current?.close()}>
          <Icon name="security" />
          {t('security')}
        </NavLink>
        <NavLink to="/settings/data" onClick={() => drawer.current?.close()}>
          <Icon name="data" />
          {t('data')}
        </NavLink>
      </nav>
      <div className="sidebar-footer">
        <p>{t('privateSpace')}</p>
        <Button
          variant="outline"
          disabled={signOut.isPending}
          onClick={() => {
            if (mobile) drawer.current?.close();
            signOut.mutate();
          }}
        >
          {t('logout')}
        </Button>
      </div>
    </>
  );

  return (
    <div className="authenticated-layout">
      <a href="#private-content" className="skip-link">
        {t('common:skipToContent')}
      </a>
      <aside className="desktop-sidebar">{navigation()}</aside>
      <dialog className="mobile-drawer" ref={drawer} aria-label={t('navigation')}>
        <Button
          className="drawer-close"
          variant="outline"
          onClick={() => drawer.current?.close()}
          aria-label={t('closeNavigation')}
        >
          <Icon name="close" />
        </Button>
        {navigation(true)}
      </dialog>
      <div className="workspace-content">
        <header className="workspace-header">
          <div className="workspace-header-inner">
            <Button
              className="mobile-menu"
              variant="outline"
              onClick={() => drawer.current?.showModal()}
              aria-label={t('openNavigation')}
            >
              <Icon name="menu" />
            </Button>
            <span className="workspace-breadcrumb">
              {t('workspace')} · {session.data.user.currency}
            </span>
            <NavLink
              to="/settings/security"
              className="profile-link"
              aria-label={t('openProfile', { name })}
            >
              <span className="profile-name">{name}</span>
              <span className="profile-avatar" aria-hidden="true">
                {name.slice(0, 1).toLocaleUpperCase()}
              </span>
            </NavLink>
          </div>
        </header>
        <main id="private-content" className="private-content" tabIndex={-1} ref={main}>
          {signOut.isError && (
            <p className="feedback-banner feedback-banner--error" role="alert">
              {t('logoutError')}
            </p>
          )}
          <Outlet
            key={`${session.data.user.id}:${session.data.user.currency}`}
            context={session.data}
          />
        </main>
      </div>
    </div>
  );
}
