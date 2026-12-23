import React, { useMemo, useState } from 'react';
import { Activity, ChevronLeft, ChevronRight, Lock, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateTime } from '../utils/dateUtils';
import { UserAvatar } from '../components/Badges';

const PAGE_SIZE = 10;

export const ActivityHistoryPage: React.FC = () => {
  const { currentUser, users, activities } = useApp();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [memberFilter, setMemberFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const userMap = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);

  const filtered = useMemo(() => {
    const base = isAdmin
      ? activities
      : activities.filter((a) => a.userId === currentUser?.uid);

    return base
      .filter((a) => (memberFilter === 'ALL' ? true : a.userId === memberFilter))
      .filter((a) => (dateFilter ? a.timestamp.slice(0, 10) === dateFilter : true))
      .filter((a) => (actionFilter === 'ALL' ? true : a.action === actionFilter))
      .filter((a) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          a.details.toLowerCase().includes(q) ||
          a.displayName.toLowerCase().includes(q) ||
          (a.taskTitle || '').toLowerCase().includes(q)
        );
      });
  }, [activities, isAdmin, currentUser, memberFilter, dateFilter, actionFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const badgeTone = (action: string) => {
    if (action.includes('COMPLETED')) return 'border-emerald-400/30 bg-emerald-500/15 text-emerald-800';
    if (action.includes('DELETED')) return 'border-rose-400/30 bg-rose-500/15 text-rose-700';
    if (action.includes('LOGIN') || action.includes('LOGOUT')) return 'border-violet-400/30 bg-violet-500/15 text-violet-800';
    if (action.includes('REFLECTION')) return 'border-amber-400/30 bg-amber-500/15 text-violet-700';
    return 'border-amber-200/35 bg-amber-400/20 text-amber-900';
  };

  const uniqueActions = Array.from(new Set(activities.map((a) => a.action)));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">Activity History</h1>
          <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
            Complete audit trail distinguishing logins, task updates, reflections, and uploads.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-medium text-emerald-800">
          <Lock className="h-3.5 w-3.5" />
          Protected append-only logs
        </span>
      </div>

      {/* Filters */}
      <div className="glass-panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6d5f80]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search events..."
            className="glass-input !py-2 pl-9 text-xs"
          />
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => {
            setDateFilter(e.target.value);
            setPage(1);
          }}
          className="glass-input !py-2 text-xs"
        />
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="glass-select text-xs"
        >
          <option value="ALL" className="bg-white">All Action Types</option>
          {uniqueActions.map((act) => (
            <option key={act} value={act} className="bg-white">
              {act.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        {isAdmin && (
          <select
            value={memberFilter}
            onChange={(e) => {
              setMemberFilter(e.target.value);
              setPage(1);
            }}
            className="glass-select text-xs"
          >
            <option value="ALL" className="bg-white">All Members</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid} className="bg-white">
                {u.displayName}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Table / Feed */}
      <div className="glass-panel overflow-hidden">
        {paged.length === 0 ? (
          <div className="py-12 text-center">
            <Activity className="mx-auto h-9 w-9 text-[#7c6d91]" />
            <p className="mt-2 text-sm text-[#4a3f5e]">No activity records match your filters.</p>
          </div>
        ) : (
          <div className="divide-y divide-amber-200/50">
            {paged.map((entry) => (
              <div
                key={entry.activityId}
                className="flex flex-col gap-2 px-4 py-3.5 transition hover:bg-white/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <UserAvatar user={userMap.get(entry.userId)} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#241b35]">{entry.displayName}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeTone(entry.action)}`}>
                        {entry.action.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#4a3f5e]">{entry.details}</p>
                    {entry.taskTitle && (
                      <p className="mt-0.5 text-[11px] text-amber-800">Task: {entry.taskTitle}</p>
                    )}
                  </div>
                </div>
                <span className="shrink-0 text-[11px] text-[#6d5f80]">
                  {formatDateTime(entry.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-amber-200/65 px-4 py-3 text-xs text-[#6d5f80] sm:px-5">
          <span>
            Showing {paged.length} of {filtered.length} entries
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="rounded-lg border border-amber-200/65 bg-white/5 p-1.5 text-[#3f3354] hover:bg-violet-100/75 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-medium text-[#241b35]">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="rounded-lg border border-amber-200/65 bg-white/5 p-1.5 text-[#3f3354] hover:bg-violet-100/75 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
