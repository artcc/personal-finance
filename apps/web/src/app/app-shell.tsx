import { useEffect, useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link, NavLink, Navigate, Outlet, useLocation, useMatch } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/ui/button';
import { Brand } from '../components/ui/brand';
import { Icon } from '../components/ui/icon';
import { ConnectionError, LoadingState } from '../components/ui/feedback';
import { logout } from '../features/auth/auth-api';
import { useSession } from '../features/auth/session';
import { version } from '../../../../package.json';
import { monthPattern, useWorkspaceMonth, withMonth } from '../features/finance/workspace-month';

const workspaceGroups = [
  { label: 'planSetup', items: ['accounts', 'income', 'commitments'] },
  { label: 'financialTracking', items: ['financing', 'investments'] },
] as const;

export function AppShell() {
  const { t, i18n } = useTranslation(['shell', 'common', 'preferences']);
  const session = useSession();
  const drawer = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const { month } = useWorkspaceMonth();
  const planRoute = useMatch('/planning/:month/*');
  const allocationRoute = useMatch('/allocation');
  const routeMonth = planRoute?.params.month ?? '';
  const planningMonth = monthPattern.test(routeMonth) ? routeMonth : month;
  const inMonthlyPlan = pathname === '/' || Boolean(planRoute || allocationRoute);
  const overviewPath = planningMonth ? `/planning/${planningMonth}` : '/';
  useEffect(() => {
    main.current?.focus();
  }, [pathname, session.data?.user.id]);
  const signOut = useMutation({ mutationFn: () => logout() });
  if (session.isPending) return <LoadingState />;
  if (session.isError) return <ConnectionError retry={() => void session.refetch()} />;
  if (!session.data) return <Navigate to="/login" replace />;
  const name = session.data.user.displayName;
  const accountLinks = (['preferences', 'security', 'data'] as const)
    .map((item) => ({ item, title: t(item === 'preferences' ? 'preferences:title' : item) }))
    .sort((a, b) => a.title.localeCompare(b.title, i18n.resolvedLanguage));
  const navigation = (mobile = false) => (
    <>
      <Brand to={overviewPath} onClick={() => drawer.current?.close()} />
      <nav aria-label={t('navigation')} className="app-navigation">
        <p className="nav-section-label">{t('workspace')}</p>
        <Link
          to={overviewPath}
          aria-current={inMonthlyPlan ? 'location' : undefined}
          onClick={() => drawer.current?.close()}
        >
          <Icon name="overview" />
          {t('monthlyPlan')}
        </Link>
        {workspaceGroups.map(({ label, items }) => (
          <div className="workspace-nav-group" role="group" aria-label={t(label)} key={label}>
            <p className="nav-section-label">{t(label)}</p>
            {items.map((item) => (
              <NavLink
                key={item}
                to={withMonth(`/${item}`, planningMonth)}
                onClick={() => drawer.current?.close()}
              >
                <Icon name={item} />
                {t(item === 'accounts' ? 'accounts:title' : item)}
              </NavLink>
            ))}
          </div>
        ))}
        <p className="nav-section-label nav-section-label--secondary">{t('account')}</p>
        {accountLinks.map(({ item, title }) => (
          <NavLink
            key={item}
            to={withMonth(`/settings/${item}`, planningMonth)}
            onClick={() => drawer.current?.close()}
          >
            <Icon name={item} />
            {title}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-footer">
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
        <small className="sidebar-version">{t('version', { version })}</small>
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
              {t(pathname.startsWith('/settings/') ? 'account' : 'workspace')} ·{' '}
              {session.data.user.currency}
            </span>
            <NavLink
              to={withMonth('/settings/security', planningMonth)}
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
