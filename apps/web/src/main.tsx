import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { ErrorPage } from './app/error-page';
import { LoadingProvider } from './components/ui/feedback';
import { PlanningPage } from './features/planning/planning-page';
import { AssetsPage } from './features/assets/assets-page';
import {
  InvestmentMovementsPage,
  FinancingReportsPage,
} from './features/assets/investment-movements';
import { AppShell } from './app/app-shell';
import { AccessPage } from './features/auth/access-page';
import { RecoveryPage } from './features/auth/recovery-page';
import { SecurityPage } from './features/auth/security-page';
import { ProfilePage } from './features/auth/profile-page';
import { IntegrationsPage } from './features/auth/integrations-page';
import { AccountsPage } from './features/accounts/accounts-page';
import { DataPage } from './features/data/data-page';
import { PreferencesPage } from './features/preferences/preferences-page';
import { SourcesPage } from './features/finance/sources-page';
import { ExpensesPage } from './features/expenses/expenses-page';
import { queryClient } from './app/query-client';
import i18n from './i18n';
import { applyTheme } from './i18n/preferences';
import './styles.css';

function updateDocumentLanguage() {
  document.documentElement.lang = i18n.resolvedLanguage ?? 'en-GB';
  document.title = i18n.t('documentTitle');
}
updateDocumentLanguage();
applyTheme();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
i18n.on('languageChanged', updateDocumentLanguage);

const router = createBrowserRouter([
  {
    path: '/forgot-password',
    element: <RecoveryPage key="request" reset={false} />,
    errorElement: <ErrorPage />,
  },
  {
    path: '/reset-password',
    element: <RecoveryPage key="reset" reset />,
    errorElement: <ErrorPage />,
  },
  { path: '/login', element: <AccessPage key="login" mode="login" />, errorElement: <ErrorPage /> },
  {
    path: '/register',
    element: <AccessPage key="register" mode="register" />,
    errorElement: <ErrorPage />,
  },
  {
    path: '/',
    element: <AppShell />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <PlanningPage /> },
      { path: 'planning/:month', element: <PlanningPage /> },
      { path: 'planning/:month/allocation', element: <PlanningPage /> },
      { path: 'planning/:month/history', element: <PlanningPage view="history" /> },
      { path: 'allocation', element: <PlanningPage /> },
      { path: 'accounts', element: <AccountsPage /> },
      { path: 'expenses', element: <ExpensesPage /> },
      { path: 'income', element: <SourcesPage key="income" kind="income" /> },
      { path: 'commitments', element: <SourcesPage key="commitments" kind="commitments" /> },
      { path: 'settings/security', element: <SecurityPage /> },
      { path: 'settings/profile', element: <ProfilePage /> },
      { path: 'settings/integrations', element: <IntegrationsPage /> },
      { path: 'settings/data', element: <DataPage /> },
      { path: 'settings/preferences', element: <PreferencesPage /> },
      { path: 'financing', element: <AssetsPage key="financing" kind="financing" /> },
      { path: 'financing/:id', element: <FinancingReportsPage /> },
      { path: 'investments', element: <AssetsPage key="investments" kind="investments" /> },
      { path: 'investments/:id', element: <InvestmentMovementsPage /> },
    ],
  },
]);
const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LoadingProvider>
        <RouterProvider router={router} />
      </LoadingProvider>
    </QueryClientProvider>
  </StrictMode>,
);
