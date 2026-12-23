import React, { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { ToastProvider } from './context/ToastContext';
import { AppProvider, useApp } from './context/AppContext';
import { AuthPage } from './pages/AuthPage';
import { AppShell } from './layouts/AppShell';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { MemberDashboardPage } from './pages/MemberDashboardPage';
import { TasksPage } from './pages/TasksPage';
import { ReflectionsPage } from './pages/ReflectionsPage';
import { ActivityHistoryPage } from './pages/ActivityHistoryPage';
import { CalendarPage } from './pages/CalendarPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { TeamMembersPage } from './pages/TeamMembersPage';
import { ReportsPage } from './pages/ReportsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsProfilePage } from './pages/SettingsProfilePage';
import { TaskModal } from './components/TaskModal';
import { BrandLogo } from './components/BrandLogo';
import { TaskItem } from './types';
import { pageTransition } from './animations/variants';

const WorkspaceRouter: React.FC = () => {
  const { currentUser, authLoading } = useApp();
  const [activePage, setActivePage] = useState<string>('dashboard');
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [defaultDueDate, setDefaultDueDate] = useState<string | undefined>(undefined);

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#fdf6ec]">
        <BrandLogo size="lg" />
        <Loader2 className="h-6 w-6 animate-spin text-violet-600" />
        <p className="text-xs text-[#6d5f80]">Connecting to HACKTRACK workspace...</p>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthPage />;
  }

  const isAdmin = currentUser.role === 'ADMIN';

  const openCreateTask = (dueDate?: string) => {
    setEditingTask(null);
    setDefaultDueDate(dueDate);
    setTaskModalOpen(true);
  };

  const openEditTask = (task: TaskItem) => {
    setEditingTask(task);
    setDefaultDueDate(undefined);
    setTaskModalOpen(true);
  };

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return isAdmin ? (
          <AdminDashboardPage
            onNavigate={setActivePage}
            onOpenCreateTask={() => openCreateTask()}
            onEditTask={openEditTask}
          />
        ) : (
          <MemberDashboardPage
            onNavigate={setActivePage}
            onOpenCreateTask={() => openCreateTask()}
            onEditTask={openEditTask}
          />
        );
      case 'team-overview':
      case 'team-members':
        return isAdmin ? <TeamMembersPage /> : <MemberDashboardPage onNavigate={setActivePage} onOpenCreateTask={() => openCreateTask()} onEditTask={openEditTask} />;
      case 'tasks':
        return <TasksPage mode={isAdmin ? 'all' : 'todo'} onOpenCreateTask={() => openCreateTask()} onEditTask={openEditTask} />;
      case 'today-tasks':
        return <TasksPage mode="today" onOpenCreateTask={() => openCreateTask()} onEditTask={openEditTask} />;
      case 'todo':
        return <TasksPage mode="todo" onOpenCreateTask={() => openCreateTask()} onEditTask={openEditTask} />;
      case 'overdue':
        return <TasksPage mode="overdue" onOpenCreateTask={() => openCreateTask()} onEditTask={openEditTask} />;
      case 'reflection':
        return <ReflectionsPage />;
      case 'activity':
        return <ActivityHistoryPage />;
      case 'calendar':
        return (
          <CalendarPage
            onEditTask={openEditTask}
            onCreateTaskForDate={(dateStr) => openCreateTask(dateStr)}
          />
        );
      case 'analytics':
        return <AnalyticsPage />;
      case 'leaderboard':
        return <LeaderboardPage />;
      case 'reports':
        return <ReportsPage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'settings':
      case 'profile':
        return <SettingsProfilePage />;
      default:
        return isAdmin ? (
          <AdminDashboardPage
            onNavigate={setActivePage}
            onOpenCreateTask={() => openCreateTask()}
            onEditTask={openEditTask}
          />
        ) : (
          <MemberDashboardPage
            onNavigate={setActivePage}
            onOpenCreateTask={() => openCreateTask()}
            onEditTask={openEditTask}
          />
        );
    }
  };

  return (
    <AppShell
      activePage={activePage}
      onNavigate={setActivePage}
      onOpenCreateTask={() => openCreateTask()}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={`${currentUser.uid}-${activePage}`}
          variants={pageTransition}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          {renderPage()}
        </motion.div>
      </AnimatePresence>

      <TaskModal
        open={taskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        editingTask={editingTask}
        defaultDueDate={defaultDueDate}
      />
    </AppShell>
  );
};

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppProvider>
          <WorkspaceRouter />
        </AppProvider>
      </ToastProvider>
    </MotionConfig>
  );
}

export default App;
