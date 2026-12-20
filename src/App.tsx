import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { HygitProvider } from './context/HygitContext';
import type { NavSection } from './types/hygit';
import { AgentPage } from './pages/AgentPage';
import { CodeChangesPage } from './pages/CodeChangesPage';
import { ErrorsPage } from './pages/ErrorsPage';
import { GitPage } from './pages/GitPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { LogsPage } from './pages/LogsPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { RepairQueuePage } from './pages/RepairQueuePage';
import { SettingsPage } from './pages/SettingsPage';
import { SystemHealthPage } from './pages/SystemHealthPage';
import { VerificationPage } from './pages/VerificationPage';

function DashboardRouter() {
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
    <AppShell active={active} onNavigate={setActive}>
      {page}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HygitProvider>
        <DashboardRouter />
      </HygitProvider>
    </ErrorBoundary>
  );
}
