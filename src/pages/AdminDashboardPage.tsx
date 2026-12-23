import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  ListTodo,
  PlusCircle,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { format, subDays } from 'date-fns';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/StatCard';
import { RoleBadge, UserAvatar } from '../components/Badges';
import { MemberDetailModal } from '../components/MemberDetailModal';
import {
  computeMemberStats,
  formatDateTime,
  isTaskOverdue,
  safeParseDate,
} from '../utils/dateUtils';
import { generateHacktrackReportPDF } from '../services/pdfService';
import { MemberStats, TaskItem } from '../types';
import { staggerContainer, staggerItem } from '../animations/variants';

interface AdminDashboardPageProps {
  onNavigate: (page: string) => void;
  onOpenCreateTask: () => void;
  onEditTask: (task: TaskItem) => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  onNavigate,
  onOpenCreateTask,
}) => {
  const {
    currentUser,
    users,
    tasks,
    reflections,
    activities,
    attachments,
    logReportExport,
  } = useApp();

  const [selectedMember, setSelectedMember] = useState<MemberStats | null>(null);

  const memberStats = useMemo(
    () => computeMemberStats(users, tasks, reflections, attachments),
    [users, tasks, reflections, attachments]
  );

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
  const pendingTasks = totalTasks - completedTasks;
  const overdueTasks = tasks.filter((t) => isTaskOverdue(t)).length;
  const overallPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Real 7-day trend computed directly from task timestamps
  const trendData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const day = subDays(new Date(), 6 - i);
      const dayKey = format(day, 'yyyy-MM-dd');
      const created = tasks.filter((t) => (t.startDate || t.createdAt.slice(0, 10)) === dayKey).length;
      const done = tasks.filter((t) => {
        if (!t.completedAt) return false;
        const d = safeParseDate(t.completedAt);
        return d ? format(d, 'yyyy-MM-dd') === dayKey : false;
      }).length;
      return {
        label: format(day, 'EEE'),
        Completed: done,
        Scheduled: created,
      };
    });
  }, [tasks]);

  const handleTeamPdf = () => {
    if (!currentUser) return;
    generateHacktrackReportPDF({
      reportType: 'daily',
      scopeLabel: 'Complete Team',
      users,
      tasks,
      reflections,
      activities,
      generatedBy: currentUser,
    });
    logReportExport('Complete Team Daily Report');
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      {/* Hero Banner */}
      <motion.section
        variants={staggerItem}
        className="gradient-border-card relative overflow-hidden p-5 sm:p-6"
      >
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-violet-100/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#241b35] backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_8px_#6ee7b7] animate-pulse" />
              Admin Command Center
            </p>
            <h1 className="mt-3 font-display text-2xl font-bold text-[#241b35] sm:text-3xl">
              Welcome, <span className="gradient-text">{currentUser?.displayName}</span>
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#4a3f5e]">
              {totalTasks === 0
                ? 'Your workspace is completely fresh. Start by assigning the first task — progress percentages and charts will update automatically as team members complete checklists.'
                : 'Monitor tasks, real-time completions, overdue deadlines, daily reflections, and audit activity across your team.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button onClick={handleTeamPdf} className="btn-secondary">
              <Download className="h-4 w-4" />
              Export Team PDF
            </button>
            <button onClick={onOpenCreateTask} className="btn-primary">
              <PlusCircle className="h-4 w-4" />
              Assign Task
            </button>
          </div>
        </div>
      </motion.section>

      {/* 6 Animated Overview Statistics */}
      <motion.section
        variants={staggerItem}
        className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-6"
      >
        <StatCard
          label="Team Members"
          value={users.length}
          hint="Registered accounts"
          icon={Users}
          tone="cyan"
          onClick={() => onNavigate('team-members')}
        />
        <StatCard
          label="Total Tasks"
          value={totalTasks}
          hint="All sprint items"
          icon={ListTodo}
          tone="blue"
          onClick={() => onNavigate('tasks')}
        />
        <StatCard
          label="Completed"
          value={completedTasks}
          hint="Finished deliverables"
          icon={CheckCircle2}
          tone="emerald"
          onClick={() => onNavigate('tasks')}
        />
        <StatCard
          label="Pending"
          value={pendingTasks}
          hint="To do & in progress"
          icon={Clock}
          tone="amber"
          onClick={() => onNavigate('tasks')}
        />
        <StatCard
          label="Overdue"
          value={overdueTasks}
          hint="Past original due date"
          icon={AlertTriangle}
          tone="rose"
          onClick={() => onNavigate('overdue')}
        />
        <StatCard
          label="Completion"
          value={overallPct}
          suffix="%"
          hint="Overall team progress"
          icon={TrendingUp}
          tone="violet"
          onClick={() => onNavigate('analytics')}
        />
      </motion.section>

      {/* Team Performance Cards */}
      <motion.section variants={staggerItem} className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#241b35]">Team Performance</h2>
            <p className="text-xs text-[#6d5f80]">
              Click any member card to inspect full tasks, reflections, and login vs task activity timestamps.
            </p>
          </div>
          <button
            onClick={() => onNavigate('leaderboard')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-amber-900"
          >
            View Leaderboard <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {memberStats.map((ms) => (
            <motion.button
              key={ms.user.uid}
              type="button"
              whileHover={{ y: -3 }}
              onClick={() => setSelectedMember(ms)}
              className="gradient-border-card group p-4 text-left transition-all hover:shadow-glow"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <UserAvatar user={ms.user} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#241b35] group-hover:text-violet-700">
                      {ms.user.displayName}
                    </p>
                    <div className="mt-0.5">
                      <RoleBadge role={ms.user.role} />
                    </div>
                  </div>
                </div>
                <span className="font-display text-lg font-bold text-violet-700">
                  {ms.completionRate}%
                </span>
              </div>

              {/* Progress Bar */}
              <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-violet-100/70">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 via-fuchsia-400 to-violet-400 transition-all duration-500"
                  style={{ width: `${ms.completionRate}%` }}
                />
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px]">
                <div className="rounded-lg bg-white/70 py-1.5">
                  <p className="font-bold text-[#241b35]">{ms.assigned}</p>
                  <p className="text-[10px] text-[#6d5f80]">Total</p>
                </div>
                <div className="rounded-lg bg-emerald-500/10 py-1.5">
                  <p className="font-bold text-emerald-700">{ms.completed}</p>
                  <p className="text-[10px] text-emerald-700">Done</p>
                </div>
                <div className="rounded-lg bg-amber-500/10 py-1.5">
                  <p className="font-bold text-amber-700">{ms.pending}</p>
                  <p className="text-[10px] text-violet-700/70">Pend</p>
                </div>
                <div className="rounded-lg bg-rose-500/10 py-1.5">
                  <p className="font-bold text-rose-700">{ms.overdue}</p>
                  <p className="text-[10px] text-rose-700">Late</p>
                </div>
              </div>

              <div className="mt-3 space-y-0.5 border-t border-amber-200/60 pt-2.5 text-[10.5px] text-[#6d5f80]">
                <p>Last login: <span className="text-[#4a3f5e]">{formatDateTime(ms.user.lastLoginAt)}</span></p>
                <p>Last activity: <span className="text-violet-700">{formatDateTime(ms.user.lastActiveAt)}</span></p>
              </div>
            </motion.button>
          ))}
        </div>
      </motion.section>

      {/* Trend Chart + Live Monitoring Feed */}
      <motion.section variants={staggerItem} className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* 7-Day Velocity Chart */}
        <div className="glass-panel p-5 xl:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#241b35]">7-Day Team Activity Trend</h2>
              <p className="text-xs text-[#6d5f80]">Calculated directly from task records</p>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-xs font-semibold text-violet-700 hover:text-amber-900"
            >
              Full Analytics →
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="areaComp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="areaSched" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(124,58,237,0.12)" />
                <XAxis dataKey="label" stroke="#6d5f80" fontSize={11} />
                <YAxis stroke="#6d5f80" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#fffdf9',
                    border: '1px solid rgba(148,163,184,0.2)',
                    borderRadius: 12,
                    fontSize: 12,
                    color: '#fff',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="Completed"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#areaComp)"
                />
                <Area
                  type="monotone"
                  dataKey="Scheduled"
                  stroke="#a78bfa"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#areaSched)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live Admin Monitoring Feed */}
        <div className="glass-panel flex flex-col p-5 xl:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-violet-600" />
              <h2 className="font-display text-base font-bold text-[#241b35]">Live Activity Monitor</h2>
            </div>
            <button
              onClick={() => onNavigate('activity')}
              className="text-xs font-semibold text-violet-700 hover:text-amber-900"
            >
              All Logs →
            </button>
          </div>
          <div className="space-y-2.5 overflow-y-auto pr-1" style={{ maxHeight: 256 }}>
            {activities.length === 0 ? (
              <div className="glass-subtle flex flex-col items-center justify-center py-10 text-center">
                <Activity className="h-7 w-7 text-amber-900/70 empty-state-glow" />
                <p className="mt-2 text-xs font-medium text-[#241b35]">No activity logged yet</p>
                <p className="mt-0.5 text-[11px] text-[#54466b]">
                  Logins, task creations, completions, and reflections appear here in real time.
                </p>
              </div>
            ) : (
              activities.slice(0, 8).map((a) => (
                <div key={a.activityId} className="glass-subtle flex items-start gap-2.5 p-2.5">
                  <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gradient-to-r from-sky-300 to-violet-300" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-snug text-[#241b35]">
                      <span className="font-semibold">{a.displayName}</span>{' '}
                      <span className="text-[#4a3f5e]">{a.details}</span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#6d5f80]">
                      {a.action.replace(/_/g, ' ')} · {formatDateTime(a.timestamp)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </motion.section>

      {/* Member Detail Modal */}
      <MemberDetailModal
        memberStat={selectedMember}
        tasks={selectedMember ? tasks.filter((t) => t.assignedTo === selectedMember.user.uid) : []}
        reflections={selectedMember ? reflections.filter((r) => r.userId === selectedMember.user.uid) : []}
        activities={selectedMember ? activities.filter((a) => a.userId === selectedMember.user.uid) : []}
        onClose={() => setSelectedMember(null)}
        onExportPdf={() => {
          if (!selectedMember || !currentUser) return;
          generateHacktrackReportPDF({
            reportType: 'daily',
            scopeLabel: selectedMember.user.displayName,
            targetUser: selectedMember.user,
            users,
            tasks: tasks.filter((t) => t.assignedTo === selectedMember.user.uid),
            reflections: reflections.filter((r) => r.userId === selectedMember.user.uid),
            activities: activities.filter((a) => a.userId === selectedMember.user.uid),
            generatedBy: currentUser,
          });
          logReportExport(`${selectedMember.user.displayName} Report`);
        }}
      />
    </motion.div>
  );
};
