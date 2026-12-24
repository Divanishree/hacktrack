import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  ListTodo,
  PlusCircle,
} from 'lucide-react';
import { format, isWithinInterval, startOfDay, endOfDay, subDays } from 'date-fns';
import { useApp } from '../context/AppContext';
import { ProgressRing } from '../components/ProgressRing';
import { StatCard } from '../components/StatCard';
import { TaskCard } from '../components/TaskCard';
import { ConfirmModal } from '../components/ConfirmModal';
import { HomepageMeetingCard } from '../components/HomepageMeetingCard';
import { JitsiRoomModal } from '../components/JitsiRoomModal';
import {
  callEndMeetingForEveryone,
  callStartMeeting,
  subscribeMeetings,
} from '../services/meetingService';
import { useToast } from '../context/ToastContext';
import {
  formatShortDate,
  getGreeting,
  getProgressMessage,
  isDueSoon,
  isDueToday,
  isTaskOverdue,
  safeParseDate,
} from '../utils/dateUtils';
import { generateHacktrackReportPDF } from '../services/pdfService';
import { MeetingRecord, TaskItem } from '../types';
import { staggerContainer, staggerItem } from '../animations/variants';

interface MemberDashboardPageProps {
  onNavigate: (page: string) => void;
  onOpenCreateTask: () => void;
  onEditTask: (task: TaskItem) => void;
}

export const MemberDashboardPage: React.FC<MemberDashboardPageProps> = ({
  onNavigate,
  onOpenCreateTask,
  onEditTask,
}) => {
  const {
    currentUser,
    users,
    tasks,
    reflections,
    activities,
    attachments,
    toggleTaskCompleted,
    deleteTask,
    logReportExport,
  } = useApp();

  const { showToast } = useToast();
  const [pendingDelete, setPendingDelete] = useState<TaskItem | null>(null);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [joinedMeeting, setJoinedMeeting] = useState<MeetingRecord | null>(null);
  const [confirmEndMeeting, setConfirmEndMeeting] = useState<MeetingRecord | null>(null);

  React.useEffect(() => {
    if (!currentUser) return;
    return subscribeMeetings(currentUser.teamId, setMeetings);
  }, [currentUser]);

  const myTasks = useMemo(
    () => tasks.filter((t) => t.assignedTo === currentUser?.uid),
    [tasks, currentUser]
  );

  const completed = myTasks.filter((t) => t.status === 'Completed').length;
  const pending = myTasks.length - completed;
  const overdue = myTasks.filter((t) => isTaskOverdue(t)).length;
  const pct = myTasks.length > 0 ? Math.round((completed / myTasks.length) * 100) : 0;

  const weeklyStats = useMemo(() => {
    const now = new Date();
    const start = startOfDay(subDays(now, 6));
    const weekly = myTasks.filter((t) => {
      const d = safeParseDate(t.dueDate);
      return d ? isWithinInterval(d, { start, end: endOfDay(now) }) : false;
    });
    const done = weekly.filter((t) => t.status === 'Completed').length;
    return {
      total: weekly.length,
      done,
      pct: weekly.length > 0 ? Math.round((done / weekly.length) * 100) : 0,
    };
  }, [myTasks]);

  const upcomingDeadlines = useMemo(
    () =>
      myTasks
        .filter((t) => t.status !== 'Completed' && isDueSoon(t))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 4),
    [myTasks]
  );

  const todayChecklist = useMemo(
    () => myTasks.filter((t) => isDueToday(t) || isTaskOverdue(t)).slice(0, 6),
    [myTasks]
  );

  if (!currentUser) return null;

  const handleExportMyPdf = () => {
    generateHacktrackReportPDF({
      reportType: 'daily',
      scopeLabel: currentUser.displayName,
      targetUser: currentUser,
      users,
      tasks: myTasks,
      reflections: reflections.filter((r) => r.userId === currentUser.uid),
      activities: activities.filter((a) => a.userId === currentUser.uid),
      generatedBy: currentUser,
    });
    logReportExport(`${currentUser.displayName} Personal Daily Report`);
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      {/* Personalized Greeting & Progress Ring Hero */}
      <motion.section
        variants={staggerItem}
        className="gradient-border-card relative overflow-hidden p-5 sm:p-6"
      >
        <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#4a3f5e]">
              {format(new Date(), 'EEEE, MMMM d, yyyy')}
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-bold text-[#241b35] sm:text-3xl">
              {getGreeting(currentUser.displayName)}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4a3f5e]">
              {myTasks.length === 0
                ? 'No tasks assigned yet. Add a personal task or wait for the Admin to assign your first task — your completion percentage will grow as you check off items.'
                : getProgressMessage(pct, overdue)}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button onClick={onOpenCreateTask} className="btn-primary">
                <PlusCircle className="h-4 w-4" />
                Create Task
              </button>
              <button onClick={() => onNavigate('reflection')} className="btn-secondary">
                <BookOpen className="h-4 w-4" />
                Daily Reflection
              </button>
            </div>
          </div>

          <div className="flex items-center gap-5 self-center md:self-auto">
            <ProgressRing
              percentage={pct}
              size={148}
              label="Overall"
              sublabel={`${completed}/${myTasks.length} tasks`}
            />
            <div className="hidden space-y-3 sm:block">
              <div className="glass-subtle px-4 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-[#6d5f80]">Weekly Rate</p>
                <p className="font-display text-xl font-bold text-violet-700">{weeklyStats.pct}%</p>
                <p className="text-[11px] text-[#6d5f80]">
                  {weeklyStats.done}/{weeklyStats.total} done this week
                </p>
              </div>
              <div className="glass-subtle px-4 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-[#6d5f80]">Reflections</p>
                <p className="font-display text-xl font-bold text-violet-700">
                  {reflections.filter((r) => r.userId === currentUser.uid).length}
                </p>
                <p className="text-[11px] text-[#6d5f80]">Logged entries</p>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Live Homepage Meeting Status */}
      <motion.section variants={staggerItem}>
        <HomepageMeetingCard
          meetings={meetings}
          onNavigateMeetings={() => onNavigate('meetings')}
          onJoinMeeting={(m) => setJoinedMeeting(m)}
          onStartMeeting={async (m) => {
            try {
              await callStartMeeting(m.meetingId);
              setJoinedMeeting({ ...m, status: 'Live' });
            } catch (err) {
              showToast('Cannot start meeting', 'error', (err as Error).message);
            }
          }}
        />
      </motion.section>

      {/* KPI Row */}
      <motion.section variants={staggerItem} className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <StatCard
          label="Assigned Tasks"
          value={myTasks.length}
          icon={ListTodo}
          tone="blue"
          onClick={() => onNavigate('todo')}
        />
        <StatCard
          label="Completed"
          value={completed}
          icon={CheckCircle2}
          tone="emerald"
          onClick={() => onNavigate('todo')}
        />
        <StatCard
          label="Pending"
          value={pending}
          icon={Clock}
          tone="amber"
          onClick={() => onNavigate('today-tasks')}
        />
        <StatCard
          label="Overdue"
          value={overdue}
          icon={AlertTriangle}
          tone="rose"
          onClick={() => onNavigate('overdue')}
        />
      </motion.section>

      {/* Today's Checklist + Upcoming Deadlines */}
      <motion.section variants={staggerItem} className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#241b35]">Focus Checklist</h2>
              <p className="text-xs text-[#6d5f80]">Due today & overdue items requiring action</p>
            </div>
            <button
              onClick={() => onNavigate('todo')}
              className="text-xs font-semibold text-violet-700 hover:text-amber-900"
            >
              View All Tasks →
            </button>
          </div>
          {todayChecklist.length === 0 ? (
            <div className="glass-panel flex flex-col items-center p-8 text-center">
              <div className="empty-state-glow flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 bg-violet-100/80">
                <ListTodo className="h-7 w-7 text-[#4a3f5e]" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#241b35]">
                {myTasks.length === 0 ? 'Your checklist is blank' : 'No urgent tasks due right now'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#4a3f5e]">
                {myTasks.length === 0
                  ? 'Click "Add Task" to create your first to-do item. Checking off a task updates your progress ring and notifies the Admin live.'
                  : 'Check your full to-do list or add a task for today.'}
              </p>
              <button onClick={onOpenCreateTask} className="btn-primary mt-4 !py-2 text-xs">
                <PlusCircle className="h-4 w-4" />
                Create First Task
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {todayChecklist.map((task) => (
                <TaskCard
                  key={task.taskId}
                  task={task}
                  assignee={currentUser}
                  attachmentCount={attachments.filter((a) => a.taskId === task.taskId).length}
                  canEdit
                  canDelete={task.createdBy === currentUser.uid}
                  showAssignee={false}
                  onToggleComplete={toggleTaskCompleted}
                  onEdit={onEditTask}
                  onDelete={(t) => setPendingDelete(t)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Deadlines */}
        <div className="glass-panel h-fit p-5 xl:col-span-4">
          <div className="mb-3 flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-violet-600" />
            <h2 className="font-display text-base font-bold text-[#241b35]">Upcoming Deadlines</h2>
          </div>
          {upcomingDeadlines.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#6d5f80]">
              No upcoming deadlines within the next 48 hours.
            </p>
          ) : (
            <div className="space-y-2.5">
              {upcomingDeadlines.map((t) => (
                <button
                  key={t.taskId}
                  onClick={() => onEditTask(t)}
                  className="glass-subtle block w-full p-3 text-left transition hover:border-sky-400/40"
                >
                  <p className="truncate text-sm font-medium text-[#241b35]">{t.title}</p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#6d5f80]">
                    <span>{t.category}</span>
                    <span className="font-semibold text-violet-700">{formatShortDate(t.dueDate)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </motion.section>

      <ConfirmModal
        open={!!pendingDelete}
        title="Delete Task"
        description={`Are you sure you want to permanently delete "${pendingDelete?.title}"?`}
        confirmLabel="Delete Task"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteTask(pendingDelete);
          setPendingDelete(null);
        }}
      />
      <JitsiRoomModal
        meeting={joinedMeeting}
        currentUser={currentUser}
        onClose={() => setJoinedMeeting(null)}
        onRequestEndForEveryone={(m) => setConfirmEndMeeting(m)}
      />

      <ConfirmModal
        open={!!confirmEndMeeting}
        title="End Meeting for Everyone?"
        description={`End "${confirmEndMeeting?.title}" globally and finalize attendance for all 4 members?`}
        confirmLabel="End for Everyone"
        onCancel={() => setConfirmEndMeeting(null)}
        onConfirm={async () => {
          if (!confirmEndMeeting) return;
          try {
            await callEndMeetingForEveryone(confirmEndMeeting.meetingId);
            setJoinedMeeting(null);
            showToast('Meeting ended for everyone', 'info');
          } catch (err) {
            showToast('End meeting failed', 'error', (err as Error).message);
          } finally {
            setConfirmEndMeeting(null);
          }
        }}
      />
    </motion.div>
  );
};
