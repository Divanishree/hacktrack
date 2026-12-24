import React, { useState } from 'react';
import { Calendar, Download, FileText, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { generateHacktrackReportPDF } from '../services/pdfService';
import { isTaskOverdue } from '../utils/dateUtils';
import { subDays } from 'date-fns';

export const ReportsPage: React.FC = () => {
  const { currentUser, users, tasks, reflections, activities, logReportExport } = useApp();
  const { showToast } = useToast();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [reportType, setReportType] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [targetScope, setTargetScope] = useState<string>(isAdmin ? 'TEAM' : currentUser?.uid || '');

  const filterByRange = <T,>(items: T[], getDate: (item: T) => string): T[] => {
    const now = new Date();
    const days = reportType === 'daily' ? 1 : reportType === 'weekly' ? 7 : 30;
    const cutoff = subDays(now, days).toISOString().slice(0, 10);
    if (reportType === 'daily') return items; // Include all active/overdue/today snapshot in daily report
    return items.filter((item) => getDate(item).slice(0, 10) >= cutoff);
  };

  const handleGenerate = () => {
    if (!currentUser) return;
    const selectedUser = targetScope === 'TEAM' ? null : users.find((u) => u.uid === targetScope);

    const scopedTasks = filterByRange(
      selectedUser ? tasks.filter((t) => t.assignedTo === selectedUser.uid) : tasks,
      (t) => t.dueDate
    );
    const scopedRefl = filterByRange(
      selectedUser ? reflections.filter((r) => r.userId === selectedUser.uid) : reflections,
      (r) => r.reflectionDate
    );
    const scopedAct = filterByRange(
      selectedUser ? activities.filter((a) => a.userId === selectedUser.uid) : activities,
      (a) => a.timestamp
    );

    const scopeLabel = selectedUser ? selectedUser.displayName : 'Complete Team';

    generateHacktrackReportPDF({
      reportType,
      scopeLabel,
      targetUser: selectedUser,
      users,
      tasks: scopedTasks,
      reflections: scopedRefl,
      activities: scopedAct,
      generatedBy: currentUser,
    });
    logReportExport(`${reportType.toUpperCase()} - ${scopeLabel}`);
    showToast('PDF report downloaded', 'success', `${reportType} report for ${scopeLabel}`);
  };

  const previewTasks =
    targetScope === 'TEAM' ? tasks : tasks.filter((t) => t.assignedTo === targetScope);
  const doneCount = previewTasks.filter((t) => t.status === 'Completed').length;
  const overdueCount = previewTasks.filter((t) => isTaskOverdue(t)).length;
  const pct = previewTasks.length ? Math.round((doneCount / previewTasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">
          Daily Reports & PDF Export
        </h1>
        <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
          Export branded HACKTRACK PDF reports populated with live task, reflection, and activity data.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Builder Card */}
        <div className="gradient-border-card space-y-5 p-6 lg:col-span-7">
          <div className="flex items-center gap-3 border-b border-amber-200/65 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/20 text-violet-700">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#241b35]">Configure PDF Report</h2>
              <p className="text-xs text-[#6d5f80]">
                Includes logo, metrics summary, task table, daily reflections & activity log.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#4a3f5e]">
              <Calendar className="h-3.5 w-3.5 text-violet-600" />
              Report Period
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'daily', label: 'Daily Report', desc: 'Current full snapshot' },
                  { id: 'weekly', label: 'Weekly Summary', desc: 'Last 7 days' },
                  { id: 'monthly', label: 'Monthly Summary', desc: 'Last 30 days' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setReportType(opt.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    reportType === opt.id
                      ? 'border-sky-400/60 bg-amber-400/20 text-[#241b35]'
                      : 'border-amber-200/65 bg-white/60 text-[#4a3f5e] hover:bg-violet-50/85'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="mt-0.5 text-[10px] text-[#6d5f80]">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#4a3f5e]">
              <Users className="h-3.5 w-3.5 text-violet-400" />
              Report Scope
            </label>
            <select
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value)}
              disabled={!isAdmin}
              className="glass-select w-full disabled:opacity-70"
            >
              {isAdmin && (
                <option value="TEAM" className="bg-white">
                  Complete Team Report (All 4 Members)
                </option>
              )}
              {users
                .filter((u) => isAdmin || u.uid === currentUser?.uid)
                .map((u) => (
                  <option key={u.uid} value={u.uid} className="bg-white">
                    Individual Member: {u.displayName}
                  </option>
                ))}
            </select>
          </div>

          <button onClick={handleGenerate} className="btn-primary w-full py-3">
            <Download className="h-4 w-4" />
            Generate & Download PDF Report
          </button>
        </div>

        {/* Snapshot Preview */}
        <div className="glass-panel space-y-4 p-6 lg:col-span-5">
          <h2 className="text-sm font-bold text-[#241b35]">Report Snapshot Preview</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="glass-subtle p-3.5">
              <p className="text-[11px] text-[#6d5f80]">Tasks Included</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#241b35]">{previewTasks.length}</p>
            </div>
            <div className="glass-subtle p-3.5">
              <p className="text-[11px] text-[#6d5f80]">Completed</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700">{doneCount}</p>
            </div>
            <div className="glass-subtle p-3.5">
              <p className="text-[11px] text-[#6d5f80]">Overdue</p>
              <p className="mt-1 font-display text-2xl font-bold text-rose-700">{overdueCount}</p>
            </div>
            <div className="glass-subtle p-3.5">
              <p className="text-[11px] text-[#6d5f80]">Completion %</p>
              <p className="mt-1 font-display text-2xl font-bold text-violet-700">{pct}%</p>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[#6d5f80]">
            Generated PDFs use jsPDF + AutoTable directly in the browser with the official HACKTRACK header, timestamp, task breakdown table, reflection log, and audit summary.
          </p>
        </div>
      </div>
    </div>
  );
};
