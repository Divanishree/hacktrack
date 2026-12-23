import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { format, subDays, subMonths, startOfWeek, endOfWeek, isWithinInterval } from 'date-fns';
import { useApp } from '../context/AppContext';
import { computeMemberStats, isTaskOverdue, safeParseDate } from '../utils/dateUtils';

const tooltipStyle = {
  backgroundColor: '#fffdf9',
  border: '1px solid rgba(167,139,250,0.45)',
  borderRadius: 12,
  fontSize: 12,
  color: '#241b35',
};

export const AnalyticsPage: React.FC = () => {
  const { currentUser, users, tasks, reflections, attachments } = useApp();
  const isAdmin = currentUser?.role === 'ADMIN';
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(7);

  const scopedTasks = useMemo(() => {
    if (!currentUser) return [];
    return isAdmin ? tasks : tasks.filter((t) => t.assignedTo === currentUser.uid);
  }, [tasks, isAdmin, currentUser]);

  // 1. Daily Task Completion Chart
  const dailyData = useMemo(() => {
    return Array.from({ length: rangeDays }, (_, i) => {
      const d = subDays(new Date(), rangeDays - 1 - i);
      const key = format(d, 'yyyy-MM-dd');
      const completed = scopedTasks.filter((t) => {
        if (!t.completedAt) return false;
        const cd = safeParseDate(t.completedAt);
        return cd ? format(cd, 'yyyy-MM-dd') === key : false;
      }).length;
      const due = scopedTasks.filter((t) => t.dueDate === key).length;
      return { date: format(d, 'MMM d'), Completed: completed, Due: due };
    });
  }, [scopedTasks, rangeDays]);

  // 2. Weekly Productivity Chart (last 4 weeks)
  const weeklyData = useMemo(() => {
    return Array.from({ length: 4 }, (_, i) => {
      const ref = subDays(new Date(), (3 - i) * 7);
      const start = startOfWeek(ref, { weekStartsOn: 1 });
      const end = endOfWeek(ref, { weekStartsOn: 1 });
      const bucket = scopedTasks.filter((t) => {
        const dd = safeParseDate(t.dueDate);
        return dd ? isWithinInterval(dd, { start, end }) : false;
      });
      const done = bucket.filter((t) => t.status === 'Completed').length;
      return {
        week: `Wk ${format(start, 'MMM d')}`,
        Completed: done,
        Pending: bucket.length - done,
      };
    });
  }, [scopedTasks]);

  // 3. Monthly Progress Chart (last 4 months)
  const monthlyData = useMemo(() => {
    return Array.from({ length: 4 }, (_, i) => {
      const m = subMonths(new Date(), 3 - i);
      const mKey = format(m, 'yyyy-MM');
      const bucket = scopedTasks.filter((t) => t.dueDate.startsWith(mKey));
      const done = bucket.filter((t) => t.status === 'Completed').length;
      const pct = bucket.length > 0 ? Math.round((done / bucket.length) * 100) : 0;
      return { month: format(m, 'MMM'), Progress: pct, Total: bucket.length };
    });
  }, [scopedTasks]);

  // 4. Completed vs Pending vs Overdue Pie Chart
  const pieData = useMemo(() => {
    const completed = scopedTasks.filter((t) => t.status === 'Completed').length;
    const overdue = scopedTasks.filter((t) => isTaskOverdue(t)).length;
    const pending = Math.max(0, scopedTasks.length - completed - overdue);
    return [
      { name: 'Completed', value: completed, color: '#10b981' },
      { name: 'On Track Pending', value: pending, color: '#38bdf8' },
      { name: 'Overdue', value: overdue, color: '#f43f5e' },
    ];
  }, [scopedTasks]);

  // 5. Member-wise performance
  const memberChartData = useMemo(() => {
    const stats = computeMemberStats(users, tasks, reflections, attachments);
    return stats.map((s) => ({
      name: s.user.displayName,
      Completed: s.completed,
      Pending: s.pending,
      Overdue: s.overdue,
      Rate: s.completionRate,
    }));
  }, [users, tasks, reflections, attachments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">
            {isAdmin ? 'Team Analytics & Insights' : 'My Progress & Analytics'}
          </h1>
          <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
            Every visualization is computed directly from live task and reflection records.
          </p>
        </div>

        <div className="flex rounded-xl border border-violet-200/80 bg-violet-100/75 p-1">
          {([7, 14, 30] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRangeDays(r)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                rangeDays === r
                  ? 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 text-white'
                  : 'text-[#4a3f5e] hover:text-[#241b35]'
              }`}
            >
              Last {r}d
            </button>
          ))}
        </div>
      </div>

      {/* 6 Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Daily Task Completion */}
        <div className="glass-panel p-5">
          <h2 className="mb-1 text-sm font-bold text-[#241b35]">Daily Task Completion</h2>
          <p className="mb-4 text-xs text-[#6d5f80]">Tasks completed vs due across last {rangeDays} days</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData} margin={{ top: 6, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(124,58,237,0.12)" />
                <XAxis dataKey="date" stroke="#6d5f80" fontSize={10} />
                <YAxis stroke="#6d5f80" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Completed" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Due" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Weekly Productivity */}
        <div className="glass-panel p-5">
          <h2 className="mb-1 text-sm font-bold text-[#241b35]">Weekly Productivity</h2>
          <p className="mb-4 text-xs text-[#6d5f80]">Completed vs pending workload by week</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} margin={{ top: 6, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(124,58,237,0.12)" />
                <XAxis dataKey="week" stroke="#6d5f80" fontSize={11} />
                <YAxis stroke="#6d5f80" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Completed" stackId="a" fill="#10b981" radius={[0, 0, 4, 4]} />
                <Bar dataKey="Pending" stackId="a" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Completed vs Pending Breakdown */}
        <div className="glass-panel p-5">
          <h2 className="mb-1 text-sm font-bold text-[#241b35]">Task Status Distribution</h2>
          <p className="mb-4 text-xs text-[#4a3f5e]">Completed vs on-track pending vs overdue</p>
          <div className="flex h-64 w-full items-center justify-center">
            {scopedTasks.length === 0 ? (
              <div className="text-center">
                <p className="text-sm font-semibold text-[#241b35]">No task data yet (0%)</p>
                <p className="mt-1 text-xs text-[#54466b]">
                  Create and complete tasks to visualize your status breakdown live.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={4}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* 4. Monthly Progress */}
        <div className="glass-panel p-5">
          <h2 className="mb-1 text-sm font-bold text-[#241b35]">Monthly Progress (%)</h2>
          <p className="mb-4 text-xs text-[#6d5f80]">Completion percentage across recent months</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyData} margin={{ top: 6, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(124,58,237,0.12)" />
                <XAxis dataKey="month" stroke="#6d5f80" fontSize={11} />
                <YAxis stroke="#6d5f80" fontSize={11} domain={[0, 100]} unit="%" />
                <Tooltip contentStyle={tooltipStyle} />
                <Line
                  type="monotone"
                  dataKey="Progress"
                  stroke="#a78bfa"
                  strokeWidth={3}
                  dot={{ r: 5, fill: '#38bdf8' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Team Productivity Trend */}
        <div className="glass-panel p-5">
          <h2 className="mb-1 text-sm font-bold text-[#241b35]">Cumulative Productivity Trend</h2>
          <p className="mb-4 text-xs text-[#6d5f80]">Smooth completion momentum over the selected range</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData} margin={{ top: 6, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(124,58,237,0.12)" />
                <XAxis dataKey="date" stroke="#6d5f80" fontSize={10} />
                <YAxis stroke="#6d5f80" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="Completed" stroke="#38bdf8" strokeWidth={2.5} fill="url(#trendFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Member-wise Performance Chart */}
        <div className="glass-panel p-5">
          <h2 className="mb-1 text-sm font-bold text-[#241b35]">Member-wise Performance</h2>
          <p className="mb-4 text-xs text-[#6d5f80]">Completed, pending, and overdue counts per member</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={memberChartData} margin={{ top: 6, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(124,58,237,0.12)" />
                <XAxis dataKey="name" stroke="#6d5f80" fontSize={11} />
                <YAxis stroke="#6d5f80" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Pending" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Overdue" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
