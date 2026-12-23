import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Plus, UserPlus, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { computeMemberStats, formatDateTime } from '../utils/dateUtils';
import { RoleBadge, UserAvatar } from '../components/Badges';
import { MemberDetailModal } from '../components/MemberDetailModal';
import { generateHacktrackReportPDF } from '../services/pdfService';
import { MemberStats } from '../types';

export const TeamMembersPage: React.FC = () => {
  const {
    currentUser,
    users,
    tasks,
    reflections,
    activities,
    attachments,
    createTeamMember,
    logReportExport,
  } = useApp();
  const { showToast } = useToast();

  const [selected, setSelected] = useState<MemberStats | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [title, setTitle] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const memberStats = useMemo(
    () => computeMemberStats(users, tasks, reflections, attachments),
    [users, tasks, reflections, attachments]
  );

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || password.length < 8) {
      showToast('Invalid input', 'error', 'Username and an 8+ character password are required.');
      return;
    }
    setSubmitting(true);
    try {
      await createTeamMember({
        username: username.trim(),
        displayName: displayName.trim() || username.trim(),
        title: title.trim() || 'Team Member',
        password,
      });
      setUsername('');
      setDisplayName('');
      setTitle('');
      setPassword('');
      setShowAddForm(false);
    } catch (err) {
      showToast('Failed to create member', 'error', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">
            Team Members & Overview
          </h1>
          <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
            Inspect login vs task activity timestamps, progress rates, and manage team accounts.
          </p>
        </div>
        {currentUser?.role === 'ADMIN' && (
          <button
            onClick={() => setShowAddForm((s) => !s)}
            className="btn-primary"
          >
            {showAddForm ? <X className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            {showAddForm ? 'Close Form' : 'Add Team Member'}
          </button>
        )}
      </div>

      {showAddForm && (
        <form onSubmit={handleAddMember} className="gradient-border-card space-y-4 p-5">
          <h2 className="text-sm font-bold text-[#241b35]">Provision Additional Team Account</h2>
          <p className="text-xs text-[#6d5f80]">
            Creates an authenticated TEAM_MEMBER account securely via the{' '}
            <code className="rounded bg-violet-100/70 px-1 font-mono">createTeamMember</code> Cloud Function.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              placeholder="Username (e.g., Rahul)"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="glass-input"
              required
            />
            <input
              type="text"
              placeholder="Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="glass-input"
            />
            <input
              type="text"
              placeholder="Role / Focus Area"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="glass-input"
            />
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                placeholder="Temp Password (8+ chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="glass-input pr-9"
                required
              />
              <button
                type="button"
                onClick={() => setShowPw((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6d5f80] hover:text-[#241b35]"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={submitting} className="btn-primary">
              <Plus className="h-4 w-4" />
              {submitting ? 'Creating...' : 'Create Member Account'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {memberStats.map((ms) => (
          <div
            key={ms.user.uid}
            onClick={() => setSelected(ms)}
            className="glass-panel-hover cursor-pointer p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <UserAvatar user={ms.user} size="lg" />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-base font-bold text-[#241b35]">
                      {ms.user.displayName}
                    </h2>
                    <RoleBadge role={ms.user.role} />
                  </div>
                  <p className="text-xs text-[#3f3354]">
                    {ms.user.role === 'ADMIN' ? 'Admin' : 'Team Member'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6d5f80]">@{ms.user.username}</p>
                </div>
              </div>
              <span className="font-display text-2xl font-bold text-violet-700">
                {ms.completionRate}%
              </span>
            </div>

            <div className="mt-4 h-2 overflow-hidden rounded-full bg-violet-100/70">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-violet-500"
                style={{ width: `${ms.completionRate}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
              <div className="glass-subtle py-2">
                <p className="font-bold text-[#241b35]">{ms.assigned}</p>
                <p className="text-[10px] text-[#6d5f80]">Assigned</p>
              </div>
              <div className="glass-subtle py-2">
                <p className="font-bold text-emerald-700">{ms.completed}</p>
                <p className="text-[10px] text-[#6d5f80]">Done</p>
              </div>
              <div className="glass-subtle py-2">
                <p className="font-bold text-amber-700">{ms.pending}</p>
                <p className="text-[10px] text-[#6d5f80]">Pending</p>
              </div>
              <div className="glass-subtle py-2">
                <p className="font-bold text-rose-700">{ms.overdue}</p>
                <p className="text-[10px] text-[#6d5f80]">Overdue</p>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap justify-between gap-2 border-t border-amber-200/60 pt-3 text-[11px] text-[#6d5f80]">
              <span>Last login: <strong className="text-[#3f3354]">{formatDateTime(ms.user.lastLoginAt)}</strong></span>
              <span>Last activity: <strong className="text-violet-700">{formatDateTime(ms.user.lastActiveAt)}</strong></span>
            </div>
          </div>
        ))}
      </div>

      <MemberDetailModal
        memberStat={selected}
        tasks={selected ? tasks.filter((t) => t.assignedTo === selected.user.uid) : []}
        reflections={selected ? reflections.filter((r) => r.userId === selected.user.uid) : []}
        activities={selected ? activities.filter((a) => a.userId === selected.user.uid) : []}
        onClose={() => setSelected(null)}
        onExportPdf={() => {
          if (!selected || !currentUser) return;
          generateHacktrackReportPDF({
            reportType: 'daily',
            scopeLabel: selected.user.displayName,
            targetUser: selected.user,
            users,
            tasks: tasks.filter((t) => t.assignedTo === selected.user.uid),
            reflections: reflections.filter((r) => r.userId === selected.user.uid),
            activities: activities.filter((a) => a.userId === selected.user.uid),
            generatedBy: currentUser,
          });
          logReportExport(`${selected.user.displayName} Report`);
        }}
      />
    </div>
  );
};
