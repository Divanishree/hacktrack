import {
  format,
  isBefore,
  isSameDay,
  isToday,
  isYesterday,
  isWithinInterval,
  parseISO,
  startOfDay,
  endOfDay,
  subDays,
  startOfWeek,
  endOfWeek,
  differenceInCalendarDays,
} from 'date-fns';
import { TaskItem, UserProfile, MemberStats, DailyReflection, TaskAttachmentMeta } from '../types';

export function todayKey(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function safeParseDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  try {
    const d = parseISO(dateStr);
    return isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

export function formatShortDate(dateStr: string | null | undefined): string {
  const d = safeParseDate(dateStr);
  return d ? format(d, 'MMM d, yyyy') : '—';
}

export function formatDayMonth(dateStr: string | null | undefined): string {
  const d = safeParseDate(dateStr);
  return d ? format(d, 'MMM d') : '—';
}

export function formatDateTime(isoStr: string | null | undefined): string {
  const d = safeParseDate(isoStr);
  return d ? format(d, 'MMM d, yyyy · h:mm a') : 'Never';
}

export function formatTimeOnly(isoStr: string | null | undefined): string {
  const d = safeParseDate(isoStr);
  return d ? format(d, 'h:mm a') : '—';
}

/**
 * Automatic Overdue Task Detection.
 * A task is overdue if its dueDate is strictly earlier than today (start of local day)
 * and its status is not Completed. Never duplicates tasks!
 */
export function isTaskOverdue(task: TaskItem, now: Date = new Date()): boolean {
  if (task.status === 'Completed') return false;
  const due = safeParseDate(task.dueDate);
  if (!due) return false;
  return isBefore(startOfDay(due), startOfDay(now));
}

export function getOverdueDays(task: TaskItem, now: Date = new Date()): number {
  if (!isTaskOverdue(task, now)) return 0;
  const due = safeParseDate(task.dueDate);
  if (!due) return 0;
  return Math.max(0, differenceInCalendarDays(startOfDay(now), startOfDay(due)));
}

export function isDueToday(task: TaskItem): boolean {
  const due = safeParseDate(task.dueDate);
  return due ? isToday(due) : false;
}

export function isDueYesterday(task: TaskItem): boolean {
  const due = safeParseDate(task.dueDate);
  return due ? isYesterday(due) : false;
}

export function isDueThisWeek(task: TaskItem, now: Date = new Date()): boolean {
  const due = safeParseDate(task.dueDate);
  if (!due) return false;
  return isWithinInterval(due, {
    start: startOfWeek(now, { weekStartsOn: 1 }),
    end: endOfWeek(now, { weekStartsOn: 1 }),
  });
}

export function isDueSoon(task: TaskItem, now: Date = new Date()): boolean {
  if (task.status === 'Completed') return false;
  const due = safeParseDate(task.dueDate);
  if (!due) return false;
  const diff = differenceInCalendarDays(startOfDay(due), startOfDay(now));
  return diff >= 0 && diff <= 2;
}

export function isTaskCompletedOnTime(task: TaskItem): boolean {
  if (task.status !== 'Completed' || !task.completedAt) return false;
  const completed = safeParseDate(task.completedAt);
  const due = safeParseDate(task.dueDate);
  if (!completed || !due) return true;
  return !isBefore(endOfDay(due), completed);
}

export function getGreeting(name: string, now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return `Good Morning, ${name}!`;
  if (hour < 17) return `Good Afternoon, ${name}!`;
  return `Good Evening, ${name}!`;
}

export function getProgressMessage(percentage: number, overdueCount: number): string {
  if (overdueCount > 0) {
    return `${overdueCount} earlier task${overdueCount > 1 ? 's' : ''} need attention — tackle those first for a clear sprint.`;
  }
  if (percentage === 100) return 'All assigned tasks completed. Great consistency with the team plan.';
  if (percentage >= 75) return 'Strong momentum today. Only a few items remain on your checklist.';
  if (percentage >= 40) return 'Steady progress. Keep updating statuses as you hit each milestone.';
  if (percentage > 0) return 'Good start. Keep checking off tasks as you finish them.';
  return 'Start by creating or receiving a task — your progress increases as you check items off.';
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function computeMemberStats(
  users: UserProfile[],
  tasks: TaskItem[],
  reflections: DailyReflection[],
  attachments: TaskAttachmentMeta[],
  weeklyOnly = false
): MemberStats[] {
  const now = new Date();
  const weekAgo = subDays(startOfDay(now), 6);

  return users.map((user) => {
    const relevantTasks = tasks.filter((t) => {
      if (t.assignedTo !== user.uid) return false;
      if (!weeklyOnly) return true;
      const d = safeParseDate(t.dueDate) || safeParseDate(t.createdAt);
      return d ? isWithinInterval(d, { start: weekAgo, end: endOfDay(now) }) : false;
    });

    const assigned = relevantTasks.length;
    const completedTasks = relevantTasks.filter((t) => t.status === 'Completed');
    const completed = completedTasks.length;
    const inProgress = relevantTasks.filter((t) => t.status === 'In Progress').length;
    const pending = assigned - completed;
    const overdue = relevantTasks.filter((t) => isTaskOverdue(t, now)).length;
    const completionRate = assigned > 0 ? Math.round((completed / assigned) * 100) : 0;

    const onTimeCompleted = completedTasks.filter((t) => isTaskCompletedOnTime(t)).length;
    const onTimeRate = completed > 0 ? Math.round((onTimeCompleted / completed) * 100) : 0;

    const tasksCompletedThisWeek = tasks.filter((t) => {
      if (t.assignedTo !== user.uid || t.status !== 'Completed' || !t.completedAt) return false;
      const c = safeParseDate(t.completedAt);
      return c ? isWithinInterval(c, { start: weekAgo, end: endOfDay(now) }) : false;
    }).length;

    const reflectionsCount = reflections.filter((r) => r.userId === user.uid).length;
    const uploadsCount = attachments.filter((a) => a.uploadedBy === user.uid).length;

    // Balanced composite score (avoids ranking solely by raw task count)
    // Weights: 45% completion rate, 35% on-time rate, 12% reflection consistency, 8% collaboration/uploads
    const reflectionBonus = Math.min(100, reflectionsCount * 20);
    const uploadBonus = Math.min(100, uploadsCount * 25);
    const score =
      assigned === 0
        ? 0
        : Math.round(
            completionRate * 0.45 + onTimeRate * 0.35 + reflectionBonus * 0.12 + uploadBonus * 0.08
          );

    return {
      user,
      assigned,
      completed,
      pending,
      inProgress,
      overdue,
      completionRate,
      onTimeRate,
      reflectionsCount,
      uploadsCount,
      tasksCompletedThisWeek,
      score,
    };
  });
}

export function isSameCalendarDay(a: string, b: Date): boolean {
  const da = safeParseDate(a);
  return da ? isSameDay(da, b) : false;
}
