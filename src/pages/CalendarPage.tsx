import React, { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  PlusCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isTaskOverdue } from '../utils/dateUtils';
import { StatusBadge } from '../components/Badges';
import { TaskItem } from '../types';

interface CalendarPageProps {
  onEditTask: (task: TaskItem) => void;
  onCreateTaskForDate: (dateStr: string) => void;
}

export const CalendarPage: React.FC<CalendarPageProps> = ({
  onEditTask,
  onCreateTaskForDate,
}) => {
  const { currentUser, tasks, reflections } = useApp();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [month, setMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [scope, setScope] = useState<'team' | 'personal'>(isAdmin ? 'team' : 'personal');

  const scopedTasks = useMemo(() => {
    if (!currentUser) return [];
    if (scope === 'team' && isAdmin) return tasks;
    return tasks.filter((t) => t.assignedTo === currentUser.uid);
  }, [tasks, scope, isAdmin, currentUser]);

  const scopedReflections = useMemo(() => {
    if (!currentUser) return [];
    if (scope === 'team' && isAdmin) return reflections;
    return reflections.filter((r) => r.userId === currentUser.uid);
  }, [reflections, scope, isAdmin, currentUser]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [month]);

  const selectedTasks = scopedTasks.filter((t) => t.dueDate === selectedDay);
  const selectedReflections = scopedReflections.filter((r) => r.reflectionDate === selectedDay);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">Productivity Calendar</h1>
          <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
            Inspect daily milestones, completed deliverables, overdue flags, and submitted reflections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <div className="flex rounded-xl border border-amber-200/65 bg-violet-100/75 p-1">
              {(['team', 'personal'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setScope(s)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    scope === s ? 'bg-violet-600/85 text-[#241b35]' : 'text-[#6d5f80] hover:text-[#241b35]'
                  }`}
                >
                  {s === 'team' ? 'Team View' : 'My Tasks'}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-1 rounded-xl border border-amber-200/65 bg-white/70 p-1">
            <button
              onClick={() => setMonth((m) => subMonths(m, 1))}
              className="rounded-lg p-1.5 text-[#4a3f5e] hover:bg-violet-100/75 hover:text-[#241b35]"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[126px] text-center text-xs font-semibold text-[#241b35]">
              {format(month, 'MMMM yyyy')}
            </span>
            <button
              onClick={() => setMonth((m) => addMonths(m, 1))}
              className="rounded-lg p-1.5 text-[#4a3f5e] hover:bg-violet-100/75 hover:text-[#241b35]"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#4a3f5e]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Pending / In Progress
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Overdue
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-400" /> Reflection Logged
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Monthly Grid */}
        <div className="glass-panel overflow-hidden p-3 sm:p-4 xl:col-span-8">
          <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wider text-[#6d5f80]">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-1.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {days.map((day) => {
              const key = format(day, 'yyyy-MM-dd');
              const inMonth = isSameMonth(day, month);
              const selected = key === selectedDay;
              const today = isToday(day);

              const dayTasks = scopedTasks.filter((t) => t.dueDate === key);
              const hasDone = dayTasks.some((t) => t.status === 'Completed');
              const hasPending = dayTasks.some((t) => t.status !== 'Completed' && !isTaskOverdue(t));
              const hasOverdue = dayTasks.some((t) => isTaskOverdue(t));
              const hasRefl = scopedReflections.some((r) => r.reflectionDate === key);

              return (
                <button
                  key={key}
                  onClick={() => setSelectedDay(key)}
                  className={`flex min-h-[60px] flex-col items-start justify-between rounded-xl border p-2 text-left transition sm:min-h-[76px] ${
                    selected
                      ? 'border-sky-400 bg-sky-500/20 shadow-[0_0_20px_-6px_rgba(56,189,248,0.5)]'
                      : today
                        ? 'border-violet-400/50 bg-violet-500/10'
                        : inMonth
                          ? 'border-amber-200/55 bg-white/55 hover:border-violet-200/80 hover:bg-violet-50/85'
                          : 'border-transparent bg-transparent opacity-35'
                  }`}
                >
                  <span
                    className={`text-xs font-semibold ${
                      selected ? 'text-[#241b35]' : today ? 'text-violet-800' : 'text-[#3f3354]'
                    }`}
                  >
                    {format(day, 'd')}
                  </span>

                  <div className="flex flex-wrap items-center gap-1">
                    {hasDone && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
                    {hasPending && <span className="h-2 w-2 rounded-full bg-sky-400" />}
                    {hasOverdue && <span className="h-2 w-2 rounded-full bg-rose-400" />}
                    {hasRefl && <span className="h-2 w-2 rounded-full bg-violet-400" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Details */}
        <div className="glass-panel flex flex-col gap-4 p-5 xl:col-span-4">
          <div className="flex items-center justify-between border-b border-amber-200/65 pb-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-700">
                Selected Date
              </p>
              <h2 className="font-display text-base font-bold text-[#241b35]">
                {format(new Date(`${selectedDay}T00:00:00`), 'EEEE, MMM d, yyyy')}
              </h2>
            </div>
            <button
              onClick={() => onCreateTaskForDate(selectedDay)}
              className="rounded-xl border border-amber-200/40 bg-amber-400/20 p-2 text-amber-900 hover:bg-sky-500/25"
              title="Add task for this date"
            >
              <PlusCircle className="h-4 w-4" />
            </button>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-[#4a3f5e]">
              Tasks ({selectedTasks.length})
            </p>
            {selectedTasks.length === 0 ? (
              <p className="glass-subtle p-4 text-center text-xs text-[#6d5f80]">
                No tasks scheduled for this date.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedTasks.map((t) => (
                  <button
                    key={t.taskId}
                    onClick={() => onEditTask(t)}
                    className="glass-subtle block w-full p-3 text-left transition hover:border-amber-200/40"
                  >
                    <p className="truncate text-xs font-semibold text-[#241b35]">{t.title}</p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-[11px] text-[#6d5f80]">{t.category}</span>
                      <StatusBadge status={t.status} isOverdue={isTaskOverdue(t)} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#4a3f5e]">
              <BookOpen className="h-3.5 w-3.5 text-violet-400" />
              Reflections ({selectedReflections.length})
            </p>
            {selectedReflections.length === 0 ? (
              <p className="glass-subtle p-3.5 text-center text-xs text-[#6d5f80]">
                No reflection logged on this date.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedReflections.map((r) => (
                  <div key={r.reflectionId} className="glass-subtle p-3 text-xs">
                    <p className="font-semibold text-violet-800">
                      {r.displayName} · {r.status}
                    </p>
                    <p className="mt-1 text-[#4a3f5e]">{r.title}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
