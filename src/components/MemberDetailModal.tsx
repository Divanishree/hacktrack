import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, BookOpen, Download, Star, X } from 'lucide-react';
import { ActivityLog, DailyReflection, MemberStats, TaskItem } from '../types';
import { formatDateTime, formatShortDate, isTaskOverdue } from '../utils/dateUtils';
import { RoleBadge, StatusBadge, UserAvatar } from './Badges';
import { modalBackdrop, modalPanel } from '../animations/variants';

interface MemberDetailModalProps {
  memberStat: MemberStats | null;
  tasks: TaskItem[];
  reflections: DailyReflection[];
  activities: ActivityLog[];
  onClose: () => void;
  onExportPdf: () => void;
}

export const MemberDetailModal: React.FC<MemberDetailModalProps> = ({
  memberStat,
  tasks,
  reflections,
  activities,
  onClose,
  onExportPdf,
}) => {
  return (
    <AnimatePresence>
      {memberStat && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5">
          <motion.div
            variants={modalBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onClose}
            className="absolute inset-0 bg-[#3a264d]/30 backdrop-blur-sm"
          />
          <motion.div
            variants={modalPanel}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="gradient-border-card relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/65 p-5">
              <div className="flex items-center gap-3.5">
                <UserAvatar user={memberStat.user} size="lg" />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-[#241b35]">
                      {memberStat.user.displayName}
                    </h2>
                    <RoleBadge role={memberStat.user.role} />
                  </div>
                  <p className="text-xs text-[#4a3f5e]">
                    {memberStat.user.role === 'ADMIN' ? 'Admin' : 'Team Member'} · Last login:{' '}
                    {formatDateTime(memberStat.user.lastLoginAt)}
                  </p>
                  <p className="text-[11px] text-amber-800">
                    Last task/app activity: {formatDateTime(memberStat.user.lastActiveAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={onExportPdf} className="btn-secondary !py-2 text-xs">
                  <Download className="h-3.5 w-3.5" />
                  Export PDF
                </button>
                <button
                  onClick={onClose}
                  className="rounded-xl p-2 text-[#6d5f80] hover:bg-violet-100/75 hover:text-[#241b35]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="space-y-5 overflow-y-auto p-5">
              {/* Metrics Row */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  { label: 'Assigned', val: memberStat.assigned, cls: 'text-[#241b35]' },
                  { label: 'Completed', val: memberStat.completed, cls: 'text-emerald-700' },
                  { label: 'Pending', val: memberStat.pending, cls: 'text-amber-700' },
                  { label: 'Overdue', val: memberStat.overdue, cls: 'text-rose-700' },
                  { label: 'Completion', val: `${memberStat.completionRate}%`, cls: 'text-violet-700' },
                ].map((m) => (
                  <div key={m.label} className="glass-subtle p-3 text-center">
                    <p className="text-[10px] uppercase tracking-wider text-[#6d5f80]">{m.label}</p>
                    <p className={`mt-1 font-display text-xl font-bold ${m.cls}`}>{m.val}</p>
                  </div>
                ))}
              </div>

              {/* Tasks */}
              <div>
                <h3 className="mb-2.5 text-sm font-semibold text-[#241b35]">
                  Assigned Tasks ({tasks.length})
                </h3>
                <div className="space-y-2">
                  {tasks.length === 0 ? (
                    <p className="glass-subtle p-4 text-center text-xs text-[#6d5f80]">
                      No tasks assigned yet.
                    </p>
                  ) : (
                    tasks.map((t) => (
                      <div
                        key={t.taskId}
                        className="glass-subtle flex flex-wrap items-center justify-between gap-2 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#241b35]">{t.title}</p>
                          <p className="text-xs text-[#6d5f80]">
                            {t.category} · Due {formatShortDate(t.dueDate)}
                          </p>
                        </div>
                        <StatusBadge status={t.status} isOverdue={isTaskOverdue(t)} />
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Recent Reflections */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-[#241b35]">
                  <BookOpen className="h-4 w-4 text-violet-400" />
                  Daily Reflections ({reflections.length})
                </h3>
                {reflections.length === 0 ? (
                  <p className="glass-subtle p-4 text-center text-xs text-[#6d5f80]">
                    No reflections submitted yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {reflections.slice(0, 3).map((r) => (
                      <div key={r.reflectionId} className="glass-subtle p-3.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-violet-700">
                            {formatShortDate(r.reflectionDate)} · {r.title}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              r.status === 'Verified'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                : r.status === 'Changes Requested'
                                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                                  : 'border-amber-300 bg-amber-50 text-amber-800'
                            }`}
                          >
                            {r.status}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-xs text-[#3f3354]">{r.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Activity */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-[#241b35]">
                  <Activity className="h-4 w-4 text-violet-600" />
                  Recent Activity
                </h3>
                <div className="space-y-1.5">
                  {activities.slice(0, 6).map((a) => (
                    <div
                      key={a.activityId}
                      className="glass-subtle flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="text-[#3f3354]">{a.details}</span>
                      <span className="shrink-0 text-[#6d5f80]">
                        {formatDateTime(a.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
