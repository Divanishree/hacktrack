import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { TaskPriority, TaskStatus, UserProfile, UserRole } from '../types';
import { PREDEFINED_ACCOUNTS } from '../utils/constants';

export const PriorityBadge: React.FC<{ priority: TaskPriority }> = ({ priority }) => {
  const styles: Record<TaskPriority, string> = {
    High: 'border-rose-300 bg-rose-50 text-rose-700',
    Medium: 'border-amber-300 bg-amber-50 text-amber-800',
    Low: 'border-violet-200 bg-violet-50 text-violet-700',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles[priority]}`}>
      {priority}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: TaskStatus; isOverdue?: boolean }> = ({
  status,
  isOverdue = false,
}) => {
  if (isOverdue && status !== 'Completed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
        <AlertTriangle className="h-3 w-3" />
        Overdue
      </span>
    );
  }
  if (status === 'Completed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        Completed
      </span>
    );
  }
  if (status === 'In Progress') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
        <Clock className="h-3 w-3" />
        In Progress
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-stone-300 bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-700">
      To Do
    </span>
  );
};

export const RoleBadge: React.FC<{ role: UserRole }> = ({ role }) =>
  role === 'ADMIN' ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
      <ShieldCheck className="h-3 w-3" />
      Admin
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-800">
      Team Member
    </span>
  );

export const UserAvatar: React.FC<{
  user?: Pick<UserProfile, 'username' | 'displayName' | 'initials' | 'avatarColor'> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}> = ({ user, size = 'md' }) => {
  const slot = PREDEFINED_ACCOUNTS.find(
    (a) => a.username.toLowerCase() === (user?.username || '').toLowerCase()
  );
  const initials =
    user?.initials ||
    slot?.initials ||
    (user?.displayName || 'HT').slice(0, 2).toUpperCase();

  const sizeCls =
    size === 'xs'
      ? 'h-6 w-6 text-[10px]'
      : size === 'sm'
        ? 'h-8 w-8 text-xs'
        : size === 'lg'
          ? 'h-12 w-12 text-base'
          : 'h-10 w-10 text-sm';

  const bgStyle = slot
    ? { backgroundImage: `linear-gradient(135deg, ${slot.accentFrom}, ${slot.accentTo})` }
    : { backgroundImage: 'linear-gradient(135deg, #7c3aed, #ea580c)' };

  return (
    <div
      style={bgStyle}
      className={`${sizeCls} flex shrink-0 items-center justify-center rounded-xl font-bold text-white shadow-md ring-2 ring-white/80`}
      title={user?.displayName || 'Team Member'}
    >
      {initials}
    </div>
  );
};
