import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  PlusCircle,
  RefreshCw,
  Settings,
  UserCircle2,
  Users,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import { format } from 'date-fns';
import { useApp } from '../context/AppContext';
import { BrandLogo } from '../components/BrandLogo';
import { RoleBadge, UserAvatar } from '../components/Badges';
import { AmbientBackdrop } from '../components/AmbientBackdrop';
import { isTaskOverdue } from '../utils/dateUtils';
import { PREDEFINED_ACCOUNTS } from '../utils/constants';

export interface NavItemConfig {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  badgeTone?: 'rose' | 'sky';
}

interface AppShellProps {
  activePage: string;
  onNavigate: (pageId: string) => void;
  onOpenCreateTask: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activePage,
  onNavigate,
  onOpenCreateTask,
  children,
}) => {
  const {
    currentUser,
    tasks,
    reflections,
    isPreviewMode,
    isFirebaseConnected,
    overdueAlertDismissed,
    dismissOverdueAlert,
    logout,
    switchPreviewUser,
  } = useApp();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(activePage !== 'meetings');
  const [clock, setClock] = useState(new Date());

  // Automatically collapse sidebar on Meetings for a clean full-screen view; reopen on other pages
  useEffect(() => {
    setDesktopSidebarOpen(activePage !== 'meetings');
  }, [activePage]);

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  if (!currentUser) return null;

  const isAdmin = currentUser.role === 'ADMIN';
  const myOverdueCount = tasks.filter(
    (t) => (isAdmin ? true : t.assignedTo === currentUser.uid) && isTaskOverdue(t)
  ).length;
  const personalOverdueCount = tasks.filter(
    (t) => t.assignedTo === currentUser.uid && isTaskOverdue(t)
  ).length;

  const pendingReflectionsCount = reflections.filter((r) => r.status === 'Pending Review').length;
  const memberChangesRequestedCount = reflections.filter(
    (r) => r.userId === currentUser.uid && r.status === 'Changes Requested'
  ).length;

  const adminNav: NavItemConfig[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'team-members', label: 'Team Members', icon: Users },
    { id: 'tasks', label: 'All Tasks', icon: ListTodo },
    { id: 'create-task', label: 'Create Task', icon: PlusCircle },
    { id: 'meetings', label: 'Meetings', icon: Video },
    {
      id: 'overdue',
      label: 'Overdue Tasks',
      icon: AlertTriangle,
      badge: myOverdueCount || undefined,
      badgeTone: 'rose',
    },
    {
      id: 'reflection',
      label: 'Daily Reflections',
      icon: BookOpen,
      badge: pendingReflectionsCount || undefined,
      badgeTone: 'sky',
    },
    { id: 'activity', label: 'Activity History', icon: Activity },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ];

  const memberNav: NavItemConfig[] = [
    { id: 'dashboard', label: 'My Dashboard', icon: LayoutDashboard },
    { id: 'todo', label: 'My Tasks', icon: ListTodo },
    { id: 'create-task', label: 'Create Task', icon: PlusCircle },
    { id: 'meetings', label: 'Meetings', icon: Video },
    {
      id: 'overdue',
      label: 'Overdue Tasks',
      icon: AlertTriangle,
      badge: personalOverdueCount || undefined,
      badgeTone: 'rose',
    },
    {
      id: 'reflection',
      label: 'Daily Reflection',
      icon: BookOpen,
      badge: memberChangesRequestedCount || undefined,
      badgeTone: 'rose',
    },
    { id: 'profile', label: 'Profile & Settings', icon: UserCircle2 },
  ];

  const navItems = isAdmin ? adminNav : memberNav;

  const handleNavClick = (id: string) => {
    setMobileOpen(false);
    if (id === 'create-task') {
      onOpenCreateTask();
      return;
    }
    onNavigate(id);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex items-center justify-between border-b border-amber-200/65 px-5 py-4">
        <div>
          <BrandLogo size="sm" />
          <p className="mt-1 text-[10px] font-medium uppercase tracking-widest text-amber-800">
            IIT Madras Hackathon
          </p>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-[#6d5f80] hover:bg-violet-100/75 hover:text-[#241b35] lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* User Mini Card */}
      <div className="mx-3 mt-4 rounded-xl border border-amber-200/65 bg-white/70 p-3">
        <div className="flex items-center gap-2.5">
          <UserAvatar user={currentUser} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#241b35]">{currentUser.displayName}</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <RoleBadge role={currentUser.role} />
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Items */}
      <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              className={`group relative flex w-full items-center justify-between overflow-hidden rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition-colors duration-150 ${
                active ? 'text-white' : 'text-[#3f3354] hover:bg-violet-100/75 hover:text-[#241b35]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="sidebarActivePill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 -z-0 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 ring-1 ring-amber-200/45 shadow-[0_8px_22px_-6px_rgba(245,158,11,0.35)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-2.5 truncate">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                    active ? 'text-white' : 'text-violet-600 group-hover:text-violet-700'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`relative z-10 ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    item.badgeTone === 'rose'
                      ? 'bg-rose-600 text-white ring-1 ring-rose-200/60'
                      : 'bg-amber-500 text-white ring-1 ring-amber-200/60'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Logout Footer */}
      <div className="border-t border-amber-200/65 p-3">
        <button
          onClick={logout}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium text-rose-700 transition hover:bg-rose-500/15 hover:text-rose-700"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative flex min-h-screen overflow-x-hidden">
      {/* Persistent Full-Website Supplied Artwork & Live Animations */}
      <AmbientBackdrop variant="workspace" />

      {/* Desktop Fixed Warm Ivory Frosted Glass Sidebar (auto-collapses on Meetings) */}
      <AnimatePresence initial={false}>
        {desktopSidebarOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 256, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="sticky top-0 z-20 hidden h-screen shrink-0 overflow-hidden border-r border-violet-200/75 bg-gradient-to-b from-[#fffdf9]/90 via-[#fff7ed]/90 to-[#f8f0ff]/90 backdrop-blur-2xl lg:block"
          >
            <div className="h-full w-64">{renderSidebarContent()}</div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile Animated Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-[60] lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="absolute inset-0 bg-[#3a264d]/30 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="relative z-10 h-full w-72 border-r border-violet-200/80 bg-gradient-to-b from-[#fffdf9]/95 via-[#fff7ed]/95 to-[#f8f0ff]/95 shadow-2xl backdrop-blur-2xl"
            >
              {renderSidebarContent()}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Local Preview Banner (shown ONLY when Firebase is not yet configured) */}
        {isPreviewMode && !isFirebaseConnected && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/25 bg-gradient-to-r from-[#fff8eb]/95 via-[#fff1e6]/90 to-[#f6ecff]/95 px-4 py-2 text-xs backdrop-blur-xl sm:px-6">
            <div className="flex items-center gap-2 text-amber-900">
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-violet-700" />
              <span>
                <strong>Local Preview</strong> — Starts completely blank. Connect Firebase in{' '}
                <code className="rounded bg-violet-100/80 px-1 font-mono">.env</code> to save data permanently.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="hidden items-center gap-1 text-[11px] text-[#4a3f5e] sm:inline-flex">
                <RefreshCw className="h-3 w-3" /> Switch:
              </span>
              {PREDEFINED_ACCOUNTS.map((acc) => {
                const isCur = currentUser.username.toLowerCase() === acc.normalizedUsername;
                return (
                  <button
                    key={acc.username}
                    onClick={() => switchPreviewUser(acc.username)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                      isCur
                        ? 'bg-amber-300/25 text-amber-900 ring-1 ring-amber-200/60'
                        : 'bg-violet-100/70 text-[#3b2e52] hover:bg-white hover:text-[#241b35]'
                    }`}
                  >
                    {acc.username}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Top Frosted Glass Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-violet-200/75 bg-[#fffaf4]/90 px-4 py-3 backdrop-blur-2xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-amber-200/65 bg-white/80 p-2 text-[#3f3354] hover:bg-violet-100/75 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={() => setDesktopSidebarOpen((o) => !o)}
              className="hidden rounded-xl border border-amber-200/65 bg-white/80 p-2 text-[#3f3354] transition hover:border-violet-300 hover:bg-violet-100/75 lg:inline-flex"
              aria-label={desktopSidebarOpen ? 'Close sidebar' : 'Open sidebar'}
              title={desktopSidebarOpen ? 'Close sidebar' : 'Open sidebar'}
            >
              {desktopSidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-[#241b35] sm:text-base">
                {navItems.find((i) => i.id === activePage)?.label || 'HACKTRACK'}
              </p>
              <p className="hidden text-xs text-[#6d5f80] sm:block">
                {format(clock, 'EEEE, MMMM d, yyyy · h:mm a')}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              onClick={onOpenCreateTask}
              className="btn-primary !px-3 !py-2 text-xs sm:!px-4"
            >
              <PlusCircle className="h-4 w-4" />
              <span className="hidden sm:inline">New Task</span>
            </button>

            <button
              onClick={() => onNavigate(isAdmin ? 'settings' : 'profile')}
              className="flex items-center gap-2 rounded-xl border border-amber-200/65 bg-white/70 p-1 pr-2.5 transition hover:border-violet-300"
            >
              <UserAvatar user={currentUser} size="xs" />
              <span className="hidden text-xs font-medium text-[#241b35] md:inline">
                {currentUser.displayName}
              </span>
            </button>
          </div>
        </header>

        {/* Prominent Overdue Warning Banner */}
        {!overdueAlertDismissed && personalOverdueCount > 0 && activePage !== 'overdue' && (
          <div className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-gradient-to-r from-rose-50/95 via-amber-50/95 to-violet-50/95 px-4 py-3 shadow-sm backdrop-blur-md sm:mx-6">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <p className="text-xs text-rose-800 sm:text-sm">
                <strong>
                  You have {personalOverdueCount} incomplete task
                  {personalOverdueCount > 1 ? 's' : ''} from previous days.
                </strong>{' '}
                Complete them to stay on track.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onNavigate('overdue')}
                className="rounded-lg border border-rose-300/40 bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500/35"
              >
                View Overdue
              </button>
              <button
                onClick={dismissOverdueAlert}
                className="rounded-lg p-1 text-rose-700 hover:bg-violet-100/75 hover:text-[#241b35]"
                aria-label="Dismiss overdue alert"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active Page Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-24 sm:px-6 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Frosted Glass Quick Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-violet-200/80 bg-[#fffaf4]/95 px-2 py-2 backdrop-blur-2xl lg:hidden">
        {[
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: isAdmin ? 'tasks' : 'todo', label: 'Tasks', icon: ListTodo },
          { id: 'overdue', label: 'Overdue', icon: AlertTriangle, dot: (isAdmin ? myOverdueCount : personalOverdueCount) > 0 },
          { id: 'reflection', label: 'Reflect', icon: BookOpen, dot: (isAdmin ? pendingReflectionsCount : memberChangesRequestedCount) > 0 },
          { id: isAdmin ? 'team-members' : 'profile', label: isAdmin ? 'Team' : 'Profile', icon: isAdmin ? Users : UserCircle2 },
        ].map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-medium transition ${
                active ? 'text-violet-700' : 'text-[#6d5f80]'
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.dot && (
                <span className="absolute right-2.5 top-1 h-2 w-2 rounded-full bg-rose-500" />
              )}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
