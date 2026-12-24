import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ListTodo,
  PlusCircle,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/StatCard';
import { RoleBadge, UserAvatar } from '../components/Badges';
import { MemberDetailModal } from '../components/MemberDetailModal';
import { HomepageMeetingCard } from '../components/HomepageMeetingCard';
import { JitsiRoomModal } from '../components/JitsiRoomModal';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  callEndMeetingForEveryone,
  callStartMeeting,
  subscribeMeetings,
} from '../services/meetingService';
import { useToast } from '../context/ToastContext';
import {
  computeMemberStats,
  formatDateTime,
  formatShortDate,
  isTaskOverdue,
} from '../utils/dateUtils';
import { generateHacktrackReportPDF } from '../services/pdfService';
import { MeetingRecord, MemberStats, TaskItem } from '../types';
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

  const { showToast } = useToast();
  const [selectedMember, setSelectedMember] = useState<MemberStats | null>(null);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [joinedMeeting, setJoinedMeeting] = useState<MeetingRecord | null>(null);
  const [confirmEndMeeting, setConfirmEndMeeting] = useState<MeetingRecord | null>(null);

  React.useEffect(() => {
    if (!currentUser) return;
    return subscribeMeetings(currentUser.teamId, setMeetings);
  }, [currentUser]);

  const memberStats = useMemo(
    () => computeMemberStats(users, tasks, reflections, attachments),
    [users, tasks, reflections, attachments]
  );

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
  const pendingTasks = totalTasks - completedTasks;
  const overdueTasks = tasks.filter((t) => isTaskOverdue(t)).length;
  const pendingReflections = reflections.filter((r) => r.status === 'Pending Review').length;
  const verifiedReflections = reflections.filter((r) => r.status === 'Verified').length;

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
            <p className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-100/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-violet-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Admin Command Center
            </p>
            <h1 className="mt-3 font-display text-2xl font-bold text-[#241b35] sm:text-3xl">
              Welcome, <span className="gradient-text">{currentUser?.displayName}</span>
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#4a3f5e]">
              {totalTasks === 0 && reflections.length === 0
                ? 'Manage team members, assign tasks, track checklists, and review & verify submitted daily reflections in real time.'
                : 'Monitor team tasks, overdue deadlines, submitted daily reflections, and audit activity live.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button onClick={() => onNavigate('reflection')} className="btn-secondary">
              <BookOpen className="h-4 w-4" />
              Review Reflections
            </button>
            <button onClick={onOpenCreateTask} className="btn-primary">
              <PlusCircle className="h-4 w-4" />
              Assign Task
            </button>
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

      {/* Essential Admin Overview Statistics */}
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
          label="All Tasks"
          value={totalTasks}
          hint="Created & assigned"
          icon={ListTodo}
          tone="blue"
          onClick={() => onNavigate('tasks')}
        />
        <StatCard
          label="Completed"
          value={completedTasks}
          hint="Checked off"
          icon={CheckCircle2}
          tone="emerald"
          onClick={() => onNavigate('tasks')}
        />
        <StatCard
          label="Overdue"
          value={overdueTasks}
          hint="Past original deadline"
          icon={AlertTriangle}
          tone="rose"
          onClick={() => onNavigate('overdue')}
        />
        <StatCard
          label="Pending Reviews"
          value={pendingReflections}
          hint="Awaiting verification"
          icon={Clock}
          tone="amber"
          onClick={() => onNavigate('reflection')}
        />
        <StatCard
          label="Verified Refl."
          value={verifiedReflections}
          hint={`${pendingTasks} tasks pending`}
          icon={BookOpen}
          tone="violet"
          onClick={() => onNavigate('reflection')}
        />
      </motion.section>

      {/* Team Members Monitoring Cards */}
      <motion.section variants={staggerItem} className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#241b35]">Team Members</h2>
            <p className="text-xs text-[#6d5f80]">
              Click any member card to inspect assigned tasks, submitted reflections, and activity history.
            </p>
          </div>
          <button
            onClick={() => onNavigate('team-members')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900"
          >
            Manage Members <ArrowUpRight className="h-3.5 w-3.5" />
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

              <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-violet-100/80">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-amber-500 transition-all duration-500"
                  style={{ width: `${ms.completionRate}%` }}
                />
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px]">
                <div className="rounded-lg bg-white/75 py-1.5">
                  <p className="font-bold text-[#241b35]">{ms.assigned}</p>
                  <p className="text-[10px] text-[#6d5f80]">Total</p>
                </div>
                <div className="rounded-lg bg-emerald-500/10 py-1.5">
                  <p className="font-bold text-emerald-700">{ms.completed}</p>
                  <p className="text-[10px] text-emerald-700">Done</p>
                </div>
                <div className="rounded-lg bg-amber-500/10 py-1.5">
                  <p className="font-bold text-amber-700">{ms.pending}</p>
                  <p className="text-[10px] text-amber-700">Pend</p>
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

      {/* Pending Reflections Review + Live Activity Feed */}
      <motion.section variants={staggerItem} className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="glass-panel flex flex-col p-5 xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-violet-600" />
              <h2 className="font-display text-base font-bold text-[#241b35]">
                Recent Daily Reflections
              </h2>
            </div>
            <button
              onClick={() => onNavigate('reflection')}
              className="text-xs font-semibold text-violet-700 hover:text-violet-900"
            >
              Open Review Queue →
            </button>
          </div>
          {reflections.length === 0 ? (
            <div className="glass-subtle flex flex-col items-center justify-center py-10 text-center">
              <BookOpen className="h-7 w-7 text-violet-600 empty-state-glow" />
              <p className="mt-2 text-xs font-semibold text-[#241b35]">No reflections submitted yet</p>
              <p className="mt-0.5 text-[11px] text-[#6d5f80]">
                Team member daily reflections appear here in real time for review & verification.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto pr-1" style={{ maxHeight: 260 }}>
              {reflections.slice(0, 6).map((r) => (
                <button
                  key={r.reflectionId}
                  onClick={() => onNavigate('reflection')}
                  className="glass-subtle flex w-full items-center justify-between gap-3 p-3 text-left transition hover:border-violet-300"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#241b35]">{r.title}</p>
                    <p className="text-[11px] text-[#6d5f80]">
                      {r.displayName} · {formatShortDate(r.reflectionDate)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                      r.status === 'Verified'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : r.status === 'Changes Requested'
                          ? 'border-rose-300 bg-rose-50 text-rose-700'
                          : 'border-amber-300 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {r.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel flex flex-col p-5 xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-violet-600" />
              <h2 className="font-display text-base font-bold text-[#241b35]">Live Activity Monitor</h2>
            </div>
            <button
              onClick={() => onNavigate('activity')}
              className="text-xs font-semibold text-violet-700 hover:text-violet-900"
            >
              All Logs →
            </button>
          </div>
          <div className="space-y-2.5 overflow-y-auto pr-1" style={{ maxHeight: 260 }}>
            {activities.length === 0 ? (
              <div className="glass-subtle flex flex-col items-center justify-center py-10 text-center">
                <Activity className="h-7 w-7 text-amber-700 empty-state-glow" />
                <p className="mt-2 text-xs font-semibold text-[#241b35]">No activity logged yet</p>
                <p className="mt-0.5 text-[11px] text-[#6d5f80]">
                  Logins, task updates, reflection submissions, and verifications stream here live.
                </p>
              </div>
            ) : (
              activities.slice(0, 8).map((a) => (
                <div key={a.activityId} className="glass-subtle flex items-start gap-2.5 p-2.5">
                  <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gradient-to-r from-violet-500 to-amber-500" />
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
      {currentUser && (
        <JitsiRoomModal
          meeting={joinedMeeting}
          currentUser={currentUser}
          onClose={() => setJoinedMeeting(null)}
          onRequestEndForEveryone={(m) => setConfirmEndMeeting(m)}
        />
      )}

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
