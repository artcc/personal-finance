import { sortByLabel } from '../i18n/options';
import { useEffect, useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  useLocation,
  useMatch,
  useNavigate,
} from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/ui/button';
import { Brand } from '../components/ui/brand';
import { Icon } from '../components/ui/icon';
import { ConnectionError, LoadingState } from '../components/ui/feedback';
import { logout } from '../features/auth/auth-api';
import { useSession } from '../features/auth/session';
import { OnboardingGuide } from './onboarding-guide';
import { version } from '../../../../package.json';
import { monthPattern, useWorkspaceMonth, withMonth } from '../features/finance/workspace-month';

const workspaceGroups = [
  { label: 'planSetup', items: ['accounts', 'income', 'commitments', 'expenses'] },
  { label: 'financialTracking', items: ['financing', 'investments'] },
] as const;

const initials = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : undefined;

export function AppShell() {
  const { t, i18n } = useTranslation(['shell', 'common', 'preferences', 'planning']);
  const session = useSession();
  const drawer = useRef<HTMLDialogElement>(null);
  const drawerOpenedOn = useRef('');
  const main = useRef<HTMLElement>(null);
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const showGuide =
    pathname === '/' && !!session.data && state?.welcomeSessionId === session.data.sessionId;
  const { month } = useWorkspaceMonth();
  const planRoute = useMatch('/planning/:month/*');
  const allocationRoute = useMatch('/allocation');
  const routeMonth = planRoute?.params.month ?? '';
  const planningMonth = monthPattern.test(routeMonth) ? routeMonth : month;
  const inMonthlyPlan = pathname === '/' || Boolean(planRoute || allocationRoute);
  const overviewPath = planningMonth ? `/planning/${planningMonth}` : '/';
  useEffect(() => {
    if (!showGuide) main.current?.focus();
  }, [pathname, session.data?.user.id, showGuide]);
  useEffect(() => {
    const narrowScreen = window.matchMedia('(max-width: 1000px)');
    function dismissOnDesktop() {
      if (!narrowScreen.matches && drawer.current?.open) {
        drawer.current.close();
        main.current?.focus({ preventScroll: true });
      }
    }
    narrowScreen.addEventListener('change', dismissOnDesktop);
    return () => narrowScreen.removeEventListener('change', dismissOnDesktop);
  }, []);
  const signOut = useMutation({ mutationFn: () => logout() });
  async function closeDrawer() {
    const dialog = drawer.current;
    if (!dialog?.open || dialog.hasAttribute('data-closing')) return;
    dialog.setAttribute('data-closing', '');
    const transitions = dialog.getAnimations();
    if (transitions.length) {
      await Promise.allSettled(transitions.map((transition) => transition.finished));
    }
    dialog.close();
    dialog.removeAttribute('data-closing');
  }
  if (session.isPending) return <LoadingState />;
  if (session.isError && !session.data)
    return <ConnectionError retry={() => void session.refetch()} />;
  if (!session.data) return <Navigate to="/login" replace />;
  const name = session.data.user.displayName;
  const accountLinks = (['preferences', 'profile', 'security', 'data', 'integrations'] as const)
    .map((item) => ({
      item,
      title: t(item === 'preferences' || item === 'integrations' ? `${item}:title` : item),
    }))
    .sort((a, b) => a.title.localeCompare(b.title, i18n.resolvedLanguage));
  const navigation = (mobile = false) => (
    <>
      <Brand to={overviewPath} onClick={closeDrawer} />
      <nav aria-label={t('navigation')} className="app-navigation">
        <p className="nav-section-label">{t('workspace')}</p>
        <Link
          to={overviewPath}
          aria-current={inMonthlyPlan ? 'location' : undefined}
          onClick={closeDrawer}
        >
          <Icon name="overview" />
          {t('planning:title')}
        </Link>
        {workspaceGroups.map(({ label, items }) => (
          <div className="workspace-nav-group" role="group" aria-label={t(label)} key={label}>
            <p className="nav-section-label">{t(label)}</p>
            {sortByLabel(
              items.map((item) => ({
                item,
                label: t(item === 'accounts' ? 'accounts:title' : item),
              })),
              i18n.language,
            ).map(({ item, label }) => (
              <NavLink key={item} to={withMonth(`/${item}`, planningMonth)} onClick={closeDrawer}>
                <Icon name={item} />
                {label}
              </NavLink>
            ))}
          </div>
        ))}
        <p className="nav-section-label nav-section-label--secondary">{t('account')}</p>
        {accountLinks.map(({ item, title }) => (
          <NavLink
            key={item}
            to={withMonth(`/settings/${item}`, planningMonth)}
            onClick={closeDrawer}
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
            if (mobile) void closeDrawer();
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
      <dialog
        className="mobile-drawer"
        ref={drawer}
        aria-label={t('navigation')}
        onCancel={(event) => {
          event.preventDefault();
          void closeDrawer();
        }}
        onClose={() => {
          if (drawerOpenedOn.current !== pathname) main.current?.focus();
        }}
      >
        <Button
          className="drawer-close"
          variant="outline"
          onClick={closeDrawer}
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
              onClick={() => {
                drawerOpenedOn.current = pathname;
                drawer.current?.showModal();
              }}
              aria-label={t('openNavigation')}
            >
              <Icon name="menu" />
            </Button>
            <NavLink
              to={withMonth('/settings/profile', planningMonth)}
              className="profile-link"
              aria-label={t('openProfile', { name })}
            >
              <span className="profile-name">{name}</span>
              <span className="profile-avatar" aria-hidden="true">
                {session.data.user.photo ? (
                  <img src={`data:image/png;base64,${session.data.user.photo}`} alt="" />
                ) : (
                  (initials
                    ?.segment(name)
                    .containing(0)
                    ?.segment.toLocaleUpperCase(i18n.language) ?? <Icon name="profile" />)
                )}
              </span>
            </NavLink>
          </div>
        </header>
        <main id="private-content" className="private-content" tabIndex={-1} ref={main}>
          {session.isRefetchError && (
            <ConnectionError inline retry={() => void session.refetch()} />
          )}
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
      {showGuide && (
        <OnboardingGuide
          key={session.data.sessionId}
          currency={session.data.user.currency}
          onDismiss={() => void navigate('/', { replace: true, state: null })}
        />
      )}
    </div>
  );
}
