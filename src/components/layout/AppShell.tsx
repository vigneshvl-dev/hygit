import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderGit2,
  GitBranch,
  GitPullRequest,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { useHygit } from '../../context/HygitContext';
import type { NavSection } from '../../types/hygit';
import { DisconnectedBanner, StatusBadge } from '../ui/Primitives';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'GENERAL',
    items: [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    label: 'OPERATIONS',
    items: [
      { id: 'projects', label: 'Projects', icon: FolderGit2 },
      { id: 'errors', label: 'Error Monitoring', icon: AlertTriangle },
      { id: 'incidents', label: 'Incidents', icon: ShieldAlert },
      { id: 'agent', label: 'AI Repair Agent', icon: Bot },
      { id: 'queue', label: 'Repair Queue', icon: ListChecks },
    ],
  },
  {
    label: 'MANAGEMENT',
    items: [
      { id: 'changes', label: 'Code Changes', icon: GitPullRequest },
      { id: 'verification', label: 'Verification', icon: CheckCircle2 },
      { id: 'git', label: 'Git Integration', icon: GitBranch },
      { id: 'health', label: 'System Health', icon: Activity },
      { id: 'logs', label: 'Activity Logs', icon: ScrollText },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function AppShell({
  active,
  onNavigate,
  operatorEmail,
  onLogout,
  children,
}: {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  operatorEmail?: string;
  onLogout?: () => void;
  children: React.ReactNode;
}) {
  const { connection, agent, logs, refreshBackend } = useHygit();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const agentBadge = (() => {
    switch (agent.connection) {
      case 'CONNECTED':
        return { label: 'Agent Connected', tone: 'success' as const };
      case 'BUSY':
        return { label: 'Agent Busy', tone: 'primary' as const };
      case 'CONNECTING':
        return { label: 'Agent Connecting', tone: 'warning' as const };
      case 'AUTHENTICATION_ERROR':
        return { label: 'Auth Error', tone: 'critical' as const };
      case 'SDK_MISSING':
        return { label: 'SDK Missing', tone: 'critical' as const };
      case 'NOT_CONFIGURED':
        return { label: 'Not Configured', tone: 'warning' as const };
      case 'CONNECTION_ERROR':
        return { label: 'Connection Error', tone: 'critical' as const };
      case 'DISCONNECTED':
      case 'OFFLINE':
        return { label: 'Agent Disconnected', tone: 'warning' as const };
      default:
        return { label: 'Integration Not Available', tone: 'neutral' as const };
    }
  })();

  const systemBadge = connection.connected
    ? { label: 'System Online', tone: 'success' as const }
    : { label: 'Backend Offline', tone: 'critical' as const };

  const recentNotifs = logs.slice(0, 5);

  const renderNav = (onSelect?: () => void) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          {!collapsed && (
            <div className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.06em] text-hygit-muted/80">
              {group.label}
            </div>
          )}
          <div className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    onSelect?.();
                  }}
                  title={collapsed ? item.label : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors ${
                    isActive
                      ? 'bg-[#ECEEFD] font-bold text-[#3B4BDC] shadow-[inset_0_0_0_1px_rgba(59,75,220,0.12)]'
                      : 'font-medium text-[#4A5272] hover:bg-[#F1F4F9] hover:text-hygit-text'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex h-screen gap-5 overflow-hidden bg-hygit-bg p-5 text-hygit-text">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col rounded-3xl bg-hygit-sidebar shadow-card transition-all duration-150 md:flex ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-4">
          {!collapsed && (
            <div className="flex items-center gap-3">
              <img
                src="/hygit-logo.jpg"
                alt="HYGIT Logo"
                className="h-[42px] w-[42px] rounded-[14px] object-cover shadow-sm"
              />
              <div className="leading-tight">
                <div className="text-[17px] font-bold tracking-wide text-hygit-text">
                  HYGIT
                </div>
                <div className="text-[12px] text-hygit-muted">Self-Healing Engine</div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-hygit-muted hover:bg-hygit-elevated hover:text-hygit-text"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>
        {renderNav()}
        {!collapsed && (
          <div className="mx-3 border-t border-hygit-border px-2 py-3.5 text-[12px] text-hygit-muted">
            Detect. Diagnose. Repair. Verify. Recover.
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative flex w-64 flex-col border-r border-hygit-border bg-hygit-sidebar">
            <div className="flex h-14 items-center justify-between border-b border-hygit-border px-4">
              <span className="text-sm font-semibold tracking-wider">HYGIT</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded p-1 text-hygit-muted hover:text-hygit-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        {/* Top bar */}
        <header className="flex h-[62px] shrink-0 items-center justify-between gap-4 rounded-[20px] bg-hygit-sidebar px-5 shadow-card">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded p-1.5 text-hygit-muted hover:bg-hygit-elevated hover:text-hygit-text md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold tracking-wider md:hidden">
              HYGIT
            </span>
            <div className="hidden items-center gap-2 sm:flex">
              <StatusBadge label={systemBadge.label} tone={systemBadge.tone} dot />
              <StatusBadge label={agentBadge.label} tone={agentBadge.tone} dot />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => void refreshBackend()}
              title="Refresh backend status"
              className="rounded border border-hygit-border bg-hygit-card p-1.5 text-hygit-muted hover:border-hygit-primary/50 hover:text-hygit-text"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${connection.checking ? 'animate-spin' : ''}`}
              />
            </button>

            <span className="hidden rounded border border-hygit-border bg-hygit-elevated px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-hygit-muted sm:inline-block">
              {connection.environment}
            </span>

            {/* Notification center */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative rounded border border-hygit-border bg-hygit-card p-1.5 text-hygit-muted hover:text-hygit-text"
              >
                <Bell className="h-3.5 w-3.5" />
                {recentNotifs.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-hygit-primary" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 z-40 mt-2 w-72 rounded-lg border border-hygit-border bg-hygit-card shadow-xl">
                  <div className="flex items-center justify-between border-b border-hygit-border px-3 py-2">
                    <span className="text-xs font-semibold">Notifications</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] text-hygit-muted hover:text-hygit-text"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-64 divide-y divide-hygit-border overflow-y-auto">
                    {recentNotifs.length === 0 ? (
                      <div className="px-3 py-6 text-center text-xs text-hygit-muted">
                        No recent events.
                      </div>
                    ) : (
                      recentNotifs.map((n) => (
                        <div key={n.id} className="px-3 py-2.5 text-xs">
                          <div className="font-medium text-hygit-text">
                            {n.eventType.replaceAll('_', ' ')}
                          </div>
                          <div className="mt-0.5 text-hygit-muted">{n.details}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 border-l border-hygit-border pl-2 sm:pl-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-full border border-hygit-border bg-hygit-elevated text-hygit-muted">
                <User className="h-3.5 w-3.5" />
              </div>
              <span className="hidden text-xs font-medium text-hygit-text lg:inline">
                {operatorEmail || 'Operator'}
              </span>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="ml-1 rounded border border-hygit-border bg-hygit-card p-1.5 text-hygit-muted hover:text-hygit-critical"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">
            {!connection.connected && (
              <DisconnectedBanner
                apiBaseUrl={connection.apiBaseUrl}
                onRetry={() => void refreshBackend()}
                checking={connection.checking}
              />
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
