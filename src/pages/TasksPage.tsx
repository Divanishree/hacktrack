import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  Search,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TaskCard } from '../components/TaskCard';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  isDueThisWeek,
  isDueToday,
  isDueYesterday,
  isTaskOverdue,
} from '../utils/dateUtils';
import { TaskItem, TaskPriority } from '../types';

type TimeFilter = 'all' | 'today' | 'yesterday' | 'week' | 'overdue' | 'completed';

interface TasksPageProps {
  mode: 'all' | 'today' | 'todo' | 'overdue';
  onOpenCreateTask: () => void;
  onEditTask: (task: TaskItem) => void;
}

export const TasksPage: React.FC<TasksPageProps> = ({
  mode,
  onOpenCreateTask,
  onEditTask,
}) => {
  const { currentUser, users, tasks, attachments, toggleTaskCompleted, deleteTask } = useApp();
  const isAdmin = currentUser?.role === 'ADMIN';

  const defaultFilter: TimeFilter =
    mode === 'overdue' ? 'overdue' : mode === 'today' ? 'today' : 'all';

  const [filter, setFilter] = useState<TimeFilter>(defaultFilter);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [memberFilter, setMemberFilter] = useState<string>('ALL');
  const [pendingDelete, setPendingDelete] = useState<TaskItem | null>(null);

  // Sync default filter when route mode changes
  React.useEffect(() => {
    setFilter(mode === 'overdue' ? 'overdue' : mode === 'today' ? 'today' : 'all');
  }, [mode]);

  const userMap = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);

  const baseTasks = useMemo(() => {
    if (!currentUser) return [];
    return isAdmin ? tasks : tasks.filter((t) => t.assignedTo === currentUser.uid);
  }, [tasks, currentUser, isAdmin]);

  const filtered = useMemo(() => {
    return baseTasks
      .filter((t) => {
        if (filter === 'today') return isDueToday(t);
        if (filter === 'yesterday') return isDueYesterday(t);
        if (filter === 'week') return isDueThisWeek(t);
        if (filter === 'overdue') return isTaskOverdue(t);
        if (filter === 'completed') return t.status === 'Completed';
        return true;
      })
      .filter((t) => (priorityFilter === 'ALL' ? true : t.priority === priorityFilter))
      .filter((t) => (memberFilter === 'ALL' ? true : t.assignedTo === memberFilter))
      .filter((t) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ao = isTaskOverdue(a) ? 0 : a.status === 'Completed' ? 2 : 1;
        const bo = isTaskOverdue(b) ? 0 : b.status === 'Completed' ? 2 : 1;
        if (ao !== bo) return ao - bo;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [baseTasks, filter, priorityFilter, memberFilter, search]);

  const counts = useMemo(
    () => ({
      all: baseTasks.length,
      today: baseTasks.filter(isDueToday).length,
      yesterday: baseTasks.filter(isDueYesterday).length,
      week: baseTasks.filter((t) => isDueThisWeek(t)).length,
      overdue: baseTasks.filter((t) => isTaskOverdue(t)).length,
      completed: baseTasks.filter((t) => t.status === 'Completed').length,
    }),
    [baseTasks]
  );

  const pageMeta = {
    all: { title: 'All Team Tasks', sub: 'Assign, monitor, filter, and complete every hackathon deliverable.' },
    today: { title: "Today's Tasks", sub: 'Focus checklist scheduled for today.' },
    todo: { title: 'My To-Do List', sub: 'Manage your checklist, priorities, and attachments.' },
    overdue: {
      title: 'Overdue Tasks',
      sub: 'Incomplete tasks whose original deadline has passed. Linked to their original records — never duplicated.',
    },
  }[mode];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">{pageMeta.title}</h1>
          <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">{pageMeta.sub}</p>
        </div>
        <button onClick={onOpenCreateTask} className="btn-primary">
          <PlusCircle className="h-4 w-4" />
          Create Task
        </button>
      </div>

      {/* Overdue Notice when viewing Overdue */}
      {mode === 'overdue' && counts.overdue > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-400/35 bg-rose-50/90 p-4 text-sm text-rose-800">
          <AlertTriangle className="h-5 w-5 shrink-0 text-rose-700" />
          <span>
            <strong>{counts.overdue} overdue task{counts.overdue > 1 ? 's' : ''}</strong> detected automatically based on your local date. Check them off or update their deadline to keep progress accurate.
          </span>
        </div>
      )}

      {/* Filter Pills + Search Controls */}
      <div className="glass-panel space-y-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'today', label: `Today (${counts.today})` },
              { id: 'yesterday', label: `Yesterday (${counts.yesterday})` },
              { id: 'week', label: `This Week (${counts.week})` },
              { id: 'overdue', label: `Overdue (${counts.overdue})` },
              { id: 'completed', label: `Completed (${counts.completed})` },
            ] as { id: TimeFilter; label: string }[]
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? tab.id === 'overdue'
                      ? 'bg-rose-600 text-white ring-1 ring-rose-300/60'
                      : 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 text-white shadow'
                    : 'bg-violet-100/70 text-[#3b2e52] hover:bg-white hover:text-[#241b35]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6d5f80]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks by title, category, or description..."
              className="glass-input !py-2 pl-10 text-xs sm:text-sm"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | TaskPriority)}
            className="glass-select text-xs sm:text-sm"
          >
            <option value="ALL" className="bg-white">All Priorities</option>
            <option value="High" className="bg-white">High Priority</option>
            <option value="Medium" className="bg-white">Medium Priority</option>
            <option value="Low" className="bg-white">Low Priority</option>
          </select>

          {isAdmin && (
            <select
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              className="glass-select text-xs sm:text-sm"
            >
              <option value="ALL" className="bg-white">All Members</option>
              {users.map((u) => (
                <option key={u.uid} value={u.uid} className="bg-white">
                  {u.displayName}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Task Checklist */}
      <div className="space-y-3">
        <AnimatePresence mode="popLayout">
          {filtered.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-panel flex flex-col items-center justify-center px-6 py-14 text-center"
            >
              <div className="empty-state-glow flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 bg-violet-100/80 shadow-glow">
                <CheckCircle2 className="h-8 w-8 text-[#4a3f5e]" />
              </div>
              <p className="mt-4 text-base font-bold text-[#241b35]">
                {baseTasks.length === 0 ? 'No tasks created yet' : 'No matching tasks found'}
              </p>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#3f3354]">
                {baseTasks.length === 0
                  ? 'Here you can create daily tasks, set priority & deadlines, attach screenshots or PDFs, and check items off as you complete them. Progress percentages update automatically from 0%.'
                  : 'Try switching filters or create a new task to get started.'}
              </p>
              <button onClick={onOpenCreateTask} className="btn-primary mt-5">
                <PlusCircle className="h-4 w-4" />
                {isAdmin ? 'Assign First Task' : 'Add First Task'}
              </button>
            </motion.div>
          ) : (
            filtered.map((task) => {
              const canEdit = isAdmin || task.assignedTo === currentUser?.uid;
              const canDelete =
                isAdmin ||
                (task.createdBy === currentUser?.uid && task.assignedTo === currentUser?.uid);
              return (
                <TaskCard
                  key={task.taskId}
                  task={task}
                  assignee={userMap.get(task.assignedTo)}
                  attachmentCount={attachments.filter((a) => a.taskId === task.taskId).length}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  showAssignee={isAdmin}
                  onToggleComplete={toggleTaskCompleted}
                  onEdit={onEditTask}
                  onDelete={(t) => setPendingDelete(t)}
                />
              );
            })
          )}
        </AnimatePresence>
      </div>

      <ConfirmModal
        open={!!pendingDelete}
        title="Delete Task"
        description={`Are you sure you want to delete "${pendingDelete?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Task"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteTask(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </div>
  );
};
