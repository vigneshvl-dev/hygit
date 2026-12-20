import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { HygitProvider } from './context/HygitContext';
import type { NavSection } from './types/hygit';
import { AgentPage } from './pages/AgentPage';
import { CodeChangesPage } from './pages/CodeChangesPage';
import { ErrorsPage } from './pages/ErrorsPage';
import { GitPage } from './pages/GitPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { LoginPage } from './pages/LoginPage';
import { LogsPage } from './pages/LogsPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { RepairQueuePage } from './pages/RepairQueuePage';
import { SettingsPage } from './pages/SettingsPage';
import { SystemHealthPage } from './pages/SystemHealthPage';
import { VerificationPage } from './pages/VerificationPage';

const AUTH_KEY = 'hygit.operator_email.v1';

function DashboardRouter({
  operatorEmail,
  onLogout,
}: {
  operatorEmail: string;
  onLogout: () => void;
}) {
  const [active, setActive] = useState<NavSection>('overview');

  const page = (() => {
    switch (active) {
      case 'overview':
        return <OverviewPage onNavigate={setActive} />;
      case 'projects':
        return <ProjectsPage />;
      case 'errors':
        return <ErrorsPage />;
      case 'incidents':
        return <IncidentsPage />;
      case 'agent':
        return <AgentPage />;
      case 'queue':
        return <RepairQueuePage />;
      case 'changes':
        return <CodeChangesPage />;
      case 'verification':
        return <VerificationPage />;
      case 'git':
        return <GitPage />;
      case 'health':
        return <SystemHealthPage />;
      case 'logs':
        return <LogsPage />;
      case 'settings':
        return <SettingsPage />;
    }
  })();

  return (
    <AppShell
      active={active}
      onNavigate={setActive}
      operatorEmail={operatorEmail}
      onLogout={onLogout}
    >
      {page}
    </AppShell>
  );
}

export default function App() {
  const [operatorEmail, setOperatorEmail] = useState<string | null>(() => {
    try {
      return (
        window.localStorage.getItem(AUTH_KEY) ||
        window.sessionStorage.getItem(AUTH_KEY)
      );
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || !hash.includes('access_token=')) return;
    const params = new URLSearchParams(hash.slice(1));
    const token = params.get('access_token');
    if (!token) return;

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    const userInfoUrl = supabaseUrl
      ? `${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`
      : 'https://www.googleapis.com/oauth2/v3/userinfo';

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (supabaseUrl && supabaseKey) {
      headers.apikey = supabaseKey;
    }

    fetch(userInfoUrl, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((profile: { email?: string } | null) => {
        if (profile?.email) {
          handleLogin(profile.email, true);
        }
        window.history.replaceState(null, '', window.location.pathname);
      })
      .catch(() => {
        window.history.replaceState(null, '', window.location.pathname);
      });
  }, []);

  const handleLogin = (email: string, remember: boolean) => {
    try {
      if (remember) {
        window.localStorage.setItem(AUTH_KEY, email);
        window.sessionStorage.removeItem(AUTH_KEY);
      } else {
        window.sessionStorage.setItem(AUTH_KEY, email);
        window.localStorage.removeItem(AUTH_KEY);
      }
    } catch {
      // Ignore storage failures
    }
    setOperatorEmail(email);
  };

  const handleLogout = () => {
    try {
      window.localStorage.removeItem(AUTH_KEY);
      window.sessionStorage.removeItem(AUTH_KEY);
    } catch {
      // Ignore storage failures
    }
    setOperatorEmail(null);
  };

  return (
    <ErrorBoundary>
      {!operatorEmail ? (
        <LoginPage onLogin={handleLogin} />
      ) : (
        <HygitProvider>
          <DashboardRouter
            operatorEmail={operatorEmail}
            onLogout={handleLogout}
          />
        </HygitProvider>
      )}
    </ErrorBoundary>
  );
}
