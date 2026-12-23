import React from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Calendar,
  Check,
  Edit3,
  Paperclip,
  Trash2,
} from 'lucide-react';
import { TaskItem, UserProfile } from '../types';
import { formatShortDate, getOverdueDays, isTaskOverdue } from '../utils/dateUtils';
import { PriorityBadge, StatusBadge, UserAvatar } from './Badges';

interface TaskCardProps {
  task: TaskItem;
  assignee?: UserProfile;
  attachmentCount?: number;
  canEdit: boolean;
  canDelete: boolean;
  showAssignee?: boolean;
  onToggleComplete: (task: TaskItem) => void;
  onEdit: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  assignee,
  attachmentCount = 0,
  canEdit,
  canDelete,
  showAssignee = true,
  onToggleComplete,
  onEdit,
  onDelete,
}) => {
  const overdue = isTaskOverdue(task);
  const overdueDays = getOverdueDays(task);
  const completed = task.status === 'Completed';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2 }}
      className={`group relative rounded-2xl border p-4 backdrop-blur-xl transition-all duration-200 ${
        overdue
          ? 'border-rose-300 bg-rose-50/90 shadow-[0_10px_24px_-12px_rgba(225,29,72,0.28)] hover:border-rose-400'
          : completed
            ? 'border-emerald-200 bg-emerald-50/85 hover:border-emerald-300'
            : 'border-amber-200/75 bg-[#fffdf9]/90 hover:border-violet-300 hover:shadow-[0_12px_28px_-12px_rgba(124,58,237,0.22)]'
      }`}
    >
      <div className="flex items-start gap-3.5">
        {/* Interactive Checklist Checkbox */}
        <button
          type="button"
          onClick={() => canEdit && onToggleComplete(task)}
          disabled={!canEdit}
          aria-label={completed ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" complete`}
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-all duration-200 ${
            completed
              ? 'border-emerald-400 bg-emerald-600 text-white shadow-[0_0_12px_rgba(16,185,129,0.5)]'
              : overdue
                ? 'border-rose-400/70 bg-rose-500/10 hover:bg-rose-500/25'
                : 'border-amber-200/55 bg-violet-50/85 hover:border-amber-200 hover:bg-amber-400/20'
          } disabled:cursor-not-allowed disabled:opacity-40`}
        >
          {completed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
        </button>

        {/* Main Content */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3
              onClick={() => canEdit && onEdit(task)}
              className={`text-sm font-semibold leading-snug transition ${
                completed ? 'text-[#6d5f80] line-through' : 'text-[#241b35]'
              } ${canEdit ? 'cursor-pointer hover:text-amber-900' : ''}`}
            >
              {task.title}
            </h3>
            <div className="flex shrink-0 items-center gap-1.5">
              <PriorityBadge priority={task.priority} />
              <StatusBadge status={task.status} isOverdue={overdue} />
            </div>
          </div>

          {task.description && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#6d5f80]">
              {task.description}
            </p>
          )}

          {/* Meta Footer */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-amber-200/55 pt-2.5">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-[#6d5f80]">
              <span className="rounded-md border border-amber-200/65 bg-white/70 px-2 py-0.5 text-[#4a3f5e]">
                {task.category}
              </span>
              <span className={`inline-flex items-center gap-1 ${overdue ? 'font-semibold text-rose-700' : ''}`}>
                <Calendar className="h-3.5 w-3.5" />
                Due {formatShortDate(task.dueDate)}
              </span>
              {overdue && (
                <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {overdueDays}d overdue
                </span>
              )}
              {attachmentCount > 0 && (
                <span className="inline-flex items-center gap-1 text-violet-700">
                  <Paperclip className="h-3.5 w-3.5" />
                  {attachmentCount}
                </span>
              )}
              {showAssignee && assignee && (
                <span className="inline-flex items-center gap-1.5 text-[#4a3f5e]">
                  <UserAvatar user={assignee} size="xs" />
                  {assignee.displayName}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 opacity-100 sm:opacity-75 sm:group-hover:opacity-100">
              {canEdit && (
                <button
                  onClick={() => onEdit(task)}
                  className="rounded-lg p-1.5 text-[#6d5f80] transition hover:bg-amber-400/20 hover:text-amber-900"
                  title="Edit task"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
              )}
              {canDelete && (
                <button
                  onClick={() => onDelete(task)}
                  className="rounded-lg p-1.5 text-[#6d5f80] transition hover:bg-rose-500/15 hover:text-rose-700"
                  title="Delete task"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
